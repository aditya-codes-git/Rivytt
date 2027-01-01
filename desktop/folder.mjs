import { existsSync, realpathSync, readdirSync, lstatSync, readFileSync, mkdirSync, rmdirSync, writeFileSync, renameSync, unlinkSync, openSync, fsyncSync, closeSync, chmodSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { discover } from '../src/planner/repository.ts';
import { sensitivePath, safeText } from '../src/security.ts';
import { gitPath } from '../src/git/plan.ts';
import { Git, findGit, inside } from '../src/git/repository.ts';
import { readGitRun, IntegrationJournal } from '../src/git/state.ts';
import { readEvidence } from '../src/git/quality.ts';
import { gitLocation } from './source-control.mjs';
import { starterSeeds as offline, appSeeds, starterCheck } from './bootstrap.mjs';
import {templates,originalServer} from './templates.mjs';
import {webSeeds} from './node-web.mjs';
const starterSeeds={...offline,...templates.vite.seeds,...templates.http.seeds};

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const omittedDirectories = new Set(['.git','node_modules','dist','build','.desktop','.cache','.next','coverage','vendor','__pycache__','.venv']);
export function folderPath(root, path) {
  gitPath(path);
  if (sensitivePath(path)) throw new Error('Credential paths are excluded');
  let current = root;
  for (const segment of path.split('/')) {
    current = join(current, segment);
    let stat;
    try { stat = lstatSync(current); } catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    if (stat.isSymbolicLink() || !inside(root, realpathSync(current))) throw new Error('Folder path traverses a link');
  }
  return current;
}
export function discoverFolder(path) {
  const root = realpathSync(resolve(path)), files = new Map();
  let omitted = 0, bytes = 0, visited = 0;
  const walk = prefix => {
    for (const entry of readdirSync(join(root, prefix), { withFileTypes: true })) {
      if (++visited > 20000) throw new Error('Folder inventory exceeds 20000 entries; choose a smaller project');
      const path = prefix ? prefix + '/' + entry.name : entry.name;
      if (sensitivePath(path) || entry.name.startsWith('.rivytt-') || entry.isSymbolicLink() || omittedDirectories.has(entry.name)) { omitted++; continue; }
      try { gitPath(path); } catch { omitted++; continue; }
      const full = folderPath(root, path);
      if (entry.isDirectory()) { walk(path); continue; }
      const stat = lstatSync(full);
      if (!stat.isFile() || stat.size > 8 * 1024 * 1024) { omitted++; continue; }
      let data, text;
      try { data = readFileSync(full); text = new TextDecoder('utf8', { fatal: true, ignoreBOM: true }).decode(data); }
      catch { omitted++; continue; }
      if (!safeText(text)) { omitted++; continue; }
      bytes += data.length;
      if (files.size >= 5000 || bytes > 64 * 1024 * 1024) throw Object.assign(new Error('Folder snapshot exceeds 5000 files or 64 MiB; choose a smaller project'),{code:'FOLDER_SNAPSHOT_LIMIT'});
      files.set(path, { path, oid: hash(data), mode: stat.mode & 0o777, bytes: data.length });
    }
  };
  walk('');
  const read = (path, limit = 8192) => {
    const file = files.get(path);
    if (!file || file.bytes > limit) throw new Error('Source is excluded or exceeds ' + limit + ' bytes: ' + path);
    const data = readFileSync(folderPath(root, path));
    if (hash(data) !== file.oid) throw new Error('Folder changed during discovery; retry');
    const text = new TextDecoder('utf8', { fatal: true, ignoreBOM: true }).decode(data);
    if (!safeText(text)) throw new Error('Source contains sensitive data');
    return { path, oid: file.oid, text, lines: text.split('\n').length };
  };
  const base = hash(JSON.stringify([...files.values()].map(file => [file.path, file.oid]).sort()));
  return { root, files, read, base, branch: null, dirty: false, kind: 'folder', overview: { paths: [...files.keys()].slice(0, 160), count: files.size, omitted } };
}
export function projectRepository(path) {
  const location = gitLocation(path);
  if (location.git && !location.unborn) return { ...discover(location.root), kind: 'git', git: true, unborn: false };
  return { ...discoverFolder(location.root), git: location.git, unborn: location.unborn };
}
function save(file, value) {
  const temporary = file + '.tmp';
  const fd = openSync(temporary, 'w', 0o600);
  try { writeFileSync(fd, JSON.stringify(value)); fsyncSync(fd); } finally { closeSync(fd); }
  renameSync(temporary, file);
}
export function snapshotFolder(project, directory, seeds = {}) {
  const source = discoverFolder(project), snapshot = join(directory, 'folder-snapshot');
  mkdirSync(snapshot, { recursive: true });
  for (const file of source.files.values()) {
    const data = readFileSync(folderPath(source.root, file.path));
    if (hash(data) !== file.oid) throw new Error('Folder changed while taking its snapshot');
    const target = join(snapshot, file.path); mkdirSync(dirname(target), { recursive: true }); writeFileSync(target, data, { flag: 'wx', mode: file.mode });
  }
  const git = new Git(join(directory, 'snapshot-git'), findGit(), new Date().toISOString());
  git.git(['init', '--initial-branch=main', snapshot], { cwd: directory });
  git.git(['read-tree', '--empty'], { cwd: snapshot });
  const entries = [];
  for (const file of source.files.values()) {
    const oid = git.text(['hash-object', '-w', '--stdin'], { cwd: snapshot, input: readFileSync(join(snapshot, file.path)) });
    entries.push(`${file.mode & 0o111 ? '100755' : '100644'} ${oid}\t${file.path}\0`);
  }
  for (const [path, text] of Object.entries(seeds)) {
    const target = folderPath(snapshot, path);
    mkdirSync(dirname(target), { recursive: true }); writeFileSync(target, text, { flag: 'wx', mode: 0o600 });
    const oid = git.text(['hash-object', '-w', '--stdin'], { cwd: snapshot, input: text });
    entries.push(`100644 ${oid}\t${path}\0`);
  }
  if (entries.length) git.git(['update-index', '-z', '--index-info'], { cwd: snapshot, input: entries.join('') });
  git.git(['commit', '--allow-empty', '-m', 'Folder snapshot'], { cwd: snapshot });
  const manifest = { version: 1, project: source.root, snapshot, base: git.sourceHead(snapshot), files: [...source.files.values()], seeds: Object.keys(seeds) };
  save(join(directory, 'folder.json'), manifest);
  validateFolderSnapshot(directory, project);
  return snapshot;
}
export function validateFolderSnapshot(directory, project) {
  const manifest = JSON.parse(readFileSync(join(directory, 'folder.json'), 'utf8'));
  if (manifest.version !== 1 || manifest.project !== realpathSync(project) || manifest.snapshot !== join(directory, 'folder-snapshot')) throw new Error('Folder snapshot does not belong to this project');
  const current = discoverFolder(project);
  if (current.files.size !== manifest.files.length || manifest.files.some(file => current.files.get(file.path)?.oid !== file.oid))
    throw Object.assign(new Error('Folder changed since planning. Prepare a fresh plan.'),{code:'FOLDER_CHANGED'});
  return manifest;
}
function fileHash(root, path) {
  const full = folderPath(root, path);
  if (!existsSync(full)) return null;
  if (!lstatSync(full).isFile() || lstatSync(full).size > 8 * 1024 * 1024) throw new Error('Apply target is not an eligible regular file');
  return hash(readFileSync(full));
}
function replace(root, path, bytes, mode) {
  const full = folderPath(root, path);
  if (bytes === null) { if (existsSync(full)) unlinkSync(full); return; }
  mkdirSync(dirname(full), { recursive: true });
  folderPath(root, path);
  const temporary = join(dirname(full), '.rivytt-' + randomUUID() + '.tmp');
  const fd = openSync(temporary, 'wx', 0o600);
  try { writeFileSync(fd, bytes); fsyncSync(fd); } finally { closeSync(fd); }
  chmodSync(temporary, mode || 0o644);
  renameSync(temporary, full);
}
export function applyFolder(directory, state, project, commit, restore = false, hooks = {}) {
  const manifest = JSON.parse(readFileSync(join(directory, 'folder.json'), 'utf8'));
  if (manifest.project !== realpathSync(project) || manifest.snapshot !== join(directory, 'folder-snapshot')) throw new Error('Folder project mismatch');
  const run = readGitRun(state), journal = new IntegrationJournal(state), git = new Git(state, run.git, run.stamp);
  try {
    const promotion = journal.promotion(), gate = journal.gate();
    if (run.repository !== manifest.snapshot || run.base !== manifest.base || !promotion?.done || promotion.new_oid !== commit
      || !gate || gate.verdict !== 'passed' || gate.commit !== commit || git.readRef(run.branch) !== commit) throw new Error('Publish an exact verified private result before applying it');
    readEvidence(state, JSON.parse(gate.evidence));
    const recordFile = join(directory, 'folder-apply.json');
    let record;
    const saved = existsSync(recordFile) ? JSON.parse(readFileSync(recordFile, 'utf8')) : undefined;
    if (saved) {
      record = saved;
      if (record.project !== manifest.project || record.commit !== commit) throw new Error('Folder apply journal does not match this result');
    } else {
      if (restore) throw new Error('No folder backup exists');
      try{validateFolderSnapshot(directory, project);}
      catch(error){
        if(hooks.safeOnly&&error.code==='FOLDER_CHANGED')return {state:'conflict'};
        throw error;
      }
    }
    // Reconstruct trusted bytes even on resume. The local journal is only a progress marker.
    {
      const before = git.files(run.base), after = git.files(commit);
      const allowed = new Set(run.plan.tasks.flatMap(task => task.edits.map(edit => edit.path)));
      const seeds = new Set(manifest.seeds || []);
      for (const path of seeds) {
        const expected=path===starterCheck?appSeeds([...after.keys()].filter(p=>p.startsWith('src/')||p.startsWith('styles/')))[path]:starterSeeds[path];
        if ((!Object.hasOwn(starterSeeds,path)&&!Object.hasOwn(webSeeds,path)) || !before.has(path) || !after.has(path) || before.get(path).oid !== after.get(path).oid
          || ![expected,webSeeds[path],...(path==='server.cjs'?[originalServer]:[])].some(seed=>typeof seed==='string'&&
            hash(git.git(['cat-file', 'blob', after.get(path).oid]).stdout)===hash(Buffer.from(seed)))) throw new Error('Trusted starter check changed');
        allowed.add(path);
      }
      const changed = [...new Set([...before.keys(), ...after.keys()])].filter(path => seeds.has(path) || before.get(path)?.oid !== after.get(path)?.oid);
      if (changed.some(path => !allowed.has(path))) throw new Error('Verified result changed a file outside approved edits');
      if(hooks.safeOnly&&changed.some(path=>after.get(path)?.mode!=='100644'||before.has(path)&&before.get(path).mode!=='100644'))
        throw new Error('Automatic save cannot delete files or change executable files.');
      record = { version: 1, project: manifest.project, commit, state: 'prepared', rows: changed.map(path => {
        const prior = !seeds.has(path) && before.has(path) ? git.git(['cat-file', 'blob', before.get(path).oid]).stdout : null;
        const next = after.has(path) ? git.git(['cat-file', 'blob', after.get(path).oid]).stdout : null;
        return { path, before: prior?.toString('base64') ?? null, after: next?.toString('base64') ?? null, beforeHash: prior ? hash(prior) : null, afterHash: next ? hash(next) : null,
          beforeMode: manifest.files.find(file => file.path === path)?.mode, afterMode: after.get(path)?.mode === '100755' ? 0o755 : 0o644 };
      }) };
      if(saved){
        if(saved.version!==1 || JSON.stringify(saved.rows)!==JSON.stringify(record.rows))
          throw Error('Folder journal contents differ from verified Git evidence. Inspect before retrying.');
        record.createdDirectories=saved.createdDirectories;
      }else save(recordFile, record);
    }
    for (const row of record.rows) {
      const current = fileHash(project, row.path);
      if (current !== row.beforeHash && current !== row.afterHash) throw new Error('Folder conflict at ' + row.path + '. Your edits were preserved.');
    }
    if (!restore) {
      const current = discoverFolder(project), affected = new Set(record.rows.map(row => row.path));
      const unchanged = manifest.files.filter(file => !affected.has(file.path));
      if (unchanged.some(file => current.files.get(file.path)?.oid !== file.oid)
        || [...current.files.keys()].some(path => !affected.has(path) && !unchanged.some(file => file.path === path))) throw new Error('Other folder source changed; application stopped');
    }
    // Journal only directories we created. Never remove a pre-existing or replaced directory.
    const directoryId=stat=>[stat.dev,stat.ino,stat.birthtimeNs].join(':');
    if(!restore){
      for(const row of record.rows){
        if(row.after===null)continue;
        const parts=row.path.split('/');
        for(let i=1;i<parts.length;i++){
          const path=parts.slice(0,i).join('/'),full=folderPath(project,path);
          if(existsSync(full))continue;
          mkdirSync(full);
          const stat=lstatSync(full,{bigint:true});
          if(!stat.isDirectory())throw Error('Directory changed during application');
          (record.createdDirectories??=[]).push({path,id:directoryId(stat)});
          save(recordFile,record);
        }
      }
    }
    record.state = restore ? 'restoring' : 'applying'; save(recordFile, record);
    for (const row of record.rows) {
      const expected = restore ? row.beforeHash : row.afterHash;
      const current = fileHash(project, row.path);
      if (current !== row.beforeHash && current !== row.afterHash) throw new Error('Folder changed during application at ' + row.path);
      if (current === expected) continue;
      const bytes = row[restore ? 'before' : 'after'];
      replace(project, row.path, bytes === null ? null : Buffer.from(bytes, 'base64'), row[restore ? 'beforeMode' : 'afterMode']);
      hooks.afterWrite?.(row.path);
    }
    if(restore){
      for(const {path,id} of [...(record.createdDirectories||[])].reverse()){
        if(!record.rows.some(row=>row.path.startsWith(path+'/')))continue;
        const full=folderPath(project,path),stat=lstatSync(full,{bigint:true,throwIfNoEntry:false});
        if(!stat?.isDirectory()||directoryId(stat)!==id)continue;
        try{rmdirSync(full);}catch(error){if(!['ENOENT','ENOTEMPTY','EEXIST'].includes(error.code))throw error;}
      }
      record.createdDirectories=[];
    }
    record.state = restore ? 'restored' : 'complete'; save(recordFile, record);
    return { state: record.state, commit, files: record.rows.length, backup: recordFile };
  } finally { journal.close(); }
}
