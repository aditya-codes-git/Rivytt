import { spawnSync } from 'node:child_process';
import { existsSync, realpathSync, lstatSync, readFileSync, mkdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { resolve, join, relative } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { findGit, inside } from '../src/git/repository.ts';
import { gitPath } from '../src/git/plan.ts';
import { operatorEnvironment, redact, sensitivePath, safeText } from '../src/security.ts';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const scrub = value => redact(value.replace(/(https?:\/\/)[^/@\s]+@/gi, '$1[credentials]@'));
export function branchName(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,119}$/.test(value)
    || value.includes('..') || value.includes('//') || value.endsWith('/') || value.endsWith('.') || value.endsWith('.lock')) throw new Error('Enter a valid branch name');
  return value;
}
export class ManualGit {
  constructor(path) {
    this.root = realpathSync(path); this.executable = findGit();
    const result = spawnSync(this.executable, ['config', '--name-only', '--get-regexp', '^filter\\..*\\.(clean|smudge|process|required)$'],
      { cwd: this.root, env: operatorEnvironment(true), shell: false, windowsHide: true, timeout: 10000, maxBuffer: 1024 * 1024 });
    if (result.error) throw result.error;
    this.filterKeys = (result.stdout ?? Buffer.alloc(0)).toString('utf8').split(/\r?\n/).filter(key => /^filter\.[^\r\n]+\.(clean|smudge|process|required)$/.test(key));
  }
  run(args, { allow = [0], input, network = false } = {}) {
    const env = { ...operatorEnvironment(true), GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never', GIT_OPTIONAL_LOCKS: '0', GIT_NO_REPLACE_OBJECTS: '1' };
    if (process.env.SSH_AUTH_SOCK) env.SSH_AUTH_SOCK = process.env.SSH_AUTH_SOCK;
    const result = spawnSync(this.executable, ['--no-optional-locks', '--literal-pathspecs', '-c', 'core.hooksPath=NUL', '-c', 'core.fsmonitor=false',
      '-c', 'commit.gpgSign=false', '-c', 'protocol.ext.allow=never', '-c', 'protocol.allow=never',
      '-c', 'protocol.file.allow=always', '-c', 'protocol.https.allow=always', '-c', 'protocol.http.allow=always', '-c', 'protocol.ssh.allow=always',
      ...this.filterKeys.flatMap(key => ['-c', key + '=' + (key.endsWith('.required') ? 'false' : '')]), ...args],
    { cwd: this.root, env, input, shell: false, windowsHide: true, timeout: network ? 90000 : 30000, maxBuffer: 8 * 1024 * 1024 });
    if (result.error) throw new Error('Git operation failed: ' + result.error.message);
    if (!allow.includes(result.status)) throw new Error(scrub(result.stderr.toString('utf8').trim()).slice(0, 1800) || 'Git operation failed');
    return { code: result.status, bytes: result.stdout, text: result.stdout.toString('utf8').trim() };
  }
}
export function gitLocation(path) {
  const root = realpathSync(path);
  let git;
  try { git = new ManualGit(root); } catch { return { root, git: false, unborn: false }; }
  const result = git.run(['rev-parse', '--show-toplevel'], { allow: [0, 128] });
  if (result.code !== 0) {
    if (git.run(['rev-parse', '--is-bare-repository'], { allow: [0,128] }).text === 'true') throw new Error('Choose a project working folder, not a bare Git repository');
    return { root, git: false, unborn: false };
  }
  const actual = realpathSync(result.text);
  if (relative(actual, root) !== '') return { root, git: false, unborn: false, parentRepository: true };
  const repo = new ManualGit(actual);
  return { root: actual, git: true, unborn: repo.run(['rev-parse', '--verify', 'HEAD^{commit}'], { allow: [0, 128] }).code !== 0 };
}
function regularPath(root, path, missing = false) {
  gitPath(path);
  let current = root;
  for (const segment of path.split('/')) {
    current = join(current, segment);
    let stat;
    try { stat = lstatSync(current); } catch (error) { if (error.code === 'ENOENT' && missing) continue; throw error; }
    if (stat.isSymbolicLink() || !inside(root, realpathSync(current))) throw new Error('Linked paths require external Git');
  }
  return current;
}
const publicUrl = scrub;
export function sourceStatus(path) {
  const location = gitLocation(path);
  if (!location.git) return { ...location, available: (() => { try { findGit(); return true; } catch { return false; } })(), files: [], branches: [], remotes: [], token: hash(location.root) };
  const git = new ManualGit(location.root);
  const raw = git.run(['status', '--porcelain=v1', '-z', '--untracked-files=all', '--ignore-submodules=all', '--no-renames']).bytes;
  const rows = raw.toString('utf8').split('\0').filter(Boolean);
  if (rows.length > 3000) throw new Error('Source Control exceeds 3000 changed paths. Use external Git to reduce the working set.');
  const files = rows.map(row => ({ path: row.slice(3), index: row[0], worktree: row[1], untracked: row.startsWith('??'), conflict: /U|AA|DD/.test(row.slice(0, 2)) }));
  const head = git.run(['rev-parse', '--verify', 'HEAD^{commit}'], { allow: [0, 128] }).text;
  const branch = git.run(['symbolic-ref', '--quiet', '--short', 'HEAD'], { allow: [0, 1] }).text || null;
  const branches = git.run(['for-each-ref', '--format=%(refname:short)', 'refs/heads/']).text.split('\n').filter(Boolean);
  const names = git.run(['remote']).text.split('\n').filter(Boolean);
  const remoteValues = names.map(name => ({ name, fetch: git.run(['remote', 'get-url', name]).text, push: git.run(['remote', 'get-url', '--push', name]).text }));
  const upstream = git.run(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}'], { allow: [0, 128] }).text || null;
  const indexPath = resolve(git.root, git.run(['rev-parse', '--git-path', 'index']).text);
  const fingerprints = files.map(file => {
    try { const full = regularPath(git.root, file.path, true), stat = lstatSync(full);
      return [file.path, stat.size <= 8 * 1024 * 1024 && stat.isFile() ? hash(readFileSync(full)) : `${stat.size}:${stat.mtimeMs}`];
    } catch { return [file.path, 'missing-or-linked']; }
  });
  const token = hash(JSON.stringify([head, branch, raw.toString('base64'), fingerprints, existsSync(indexPath) ? hash(readFileSync(indexPath)) : '', branches, remoteValues]));
  return { ...location, available: true, head: location.unborn ? null : head, branch, branches, upstream, remotes: remoteValues.map(remote => ({ name: remote.name, fetch: publicUrl(remote.fetch), push: publicUrl(remote.push) })), files, token };
}
function networkRemote(git, name, push = false) {
  if (typeof name !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(name)) throw new Error('Choose a configured remote');
  const url = git.run(['remote', 'get-url', ...(push ? ['--push'] : []), name]).text;
  if (/::|[\x00-\x1f]/.test(url) || (!/^(?:https?:\/\/|ssh:\/\/|file:\/\/|[A-Za-z]:[\\/]|\/|[\w.-]+@[\w.-]+:)/.test(url))) throw new Error('Unsupported remote transport. Use HTTPS, SSH, or a local file remote.');
  return name;
}
function noActiveFilters(git, paths, target) {
  if (!git.filterKeys.length) return;
  if (paths.length) {
    const attrs = git.run(['check-attr', '-z', '--stdin', 'filter'], { input: paths.join('\0') + '\0' }).bytes.toString('utf8').split('\0');
    if (attrs.some((value, index) => index % 3 === 2 && !['unspecified','unset'].includes(value))) throw new Error('Files using Git filters require external Git');
  }
  if (target) {
    const attributes = git.run(['ls-tree', '-r', '--name-only', target]).text.split('\n').filter(path => /(^|\/)\.gitattributes$/.test(path));
    if (attributes.some(path => /\bfilter\s*=/.test(git.run(['show', `${target}:${path}`]).text))) throw new Error('Target branch uses Git filters; use external Git');
  }
}
export function sourceControl(path, input, backups) {
  const before = sourceStatus(path);
  const command = input.command;
  if (command === 'status') return before;
  if (!['init','diff','stage','unstage','commit','create-branch','switch-branch','fetch','pull','push','discard','add-remote'].includes(command)) throw new Error('Unknown Source Control command');
  if (input.token !== before.token) throw new Error('Project changed. Refresh Source Control before retrying.');
  const git = new ManualGit(before.root);
  if (command === 'init') {
    if (before.git) throw new Error('This folder already belongs to a repository');
    git.run(['init', '--initial-branch=main']); return sourceStatus(path);
  }
  if (!before.git) throw new Error('Initialize a repository to use Git controls');
  const selected = before.files.find(file => file.path === input.path);
  if (['diff','stage','unstage','discard'].includes(command)) {
    if (!selected) throw new Error('Select a changed file from the current status');
    gitPath(selected.path);
    if (sensitivePath(selected.path)) throw new Error('Credential paths are excluded from in-app staging and previews');
    regularPath(git.root, selected.path, true);
  }
  if (command === 'diff') {
    let diff;
    if (selected.untracked) {
      const full = regularPath(git.root, selected.path);
      if (!lstatSync(full).isFile() || lstatSync(full).size > 1024 * 1024) throw new Error('Preview supports regular files up to 1 MiB');
      diff = readFileSync(full, 'utf8');
    } else diff = git.run(['diff', '--no-ext-diff', '--no-textconv', ...(input.staged ? ['--cached'] : []), '--', selected.path]).text;
    return { path: selected.path, diff: diff.includes('\0') ? 'Binary file preview unavailable.' : scrub(diff).slice(0, 256 * 1024), truncated: diff.length > 256 * 1024 };
  }
  if (['stage','commit','discard','create-branch','switch-branch','pull'].includes(command)) {
    const paths = ['stage','discard'].includes(command) ? [selected.path] : git.run(['ls-files', '-z']).bytes.toString('utf8').split('\0').filter(Boolean);
    noActiveFilters(git, paths, command === 'switch-branch' ? branchName(input.branch) : undefined);
  }
  if (command === 'stage') git.run(['add', '--', selected.path]);
  if (command === 'unstage') {
    if (before.unborn) git.run(['rm', '--cached', '--force', '--ignore-unmatch', '--', selected.path]);
    else git.run(['restore', '--staged', '--', selected.path]);
  }
  if (command === 'commit') {
    if (!before.files.some(file => ![' ','?'].includes(file.index))) throw new Error('Stage changes before committing');
    if (before.files.some(file => file.conflict)) throw new Error('Resolve conflicts before committing');
    if (typeof input.message !== 'string' || !input.message.trim() || input.message.length > 4096 || !safeText(input.message)) throw new Error('Enter a commit message up to 4096 characters without credentials');
    git.run(['commit', '--file=-'], { input: input.message.trim() + '\n' });
  }
  if (['create-branch','switch-branch'].includes(command)) {
    const branch = branchName(input.branch);
    git.run(['check-ref-format', '--branch', branch]);
    if (command === 'switch-branch' && (before.files.length || before.unborn)) throw new Error('Commit or move working changes before switching branches');
    if (command === 'switch-branch' && !before.branches.includes(branch)) throw new Error('Choose an existing local branch');
    git.run(command === 'create-branch' ? ['switch', '-c', branch] : ['switch', '--no-guess', branch]);
  }
  if (command === 'add-remote') {
    const name = input.remote;
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(name ?? '') || typeof input.url !== 'string' || input.url.length > 2048
      || /::|[\x00-\x20]/.test(input.url) || !/^(https?:\/\/|ssh:\/\/|file:\/\/|[A-Za-z]:[\\/]|\/|[\w.-]+@[\w.-]+:)/.test(input.url)
      || /https?:\/\/[^/@]+@/i.test(input.url)) throw new Error('Enter a remote name and URL without embedded credentials');
    git.run(['remote', 'add', name, input.url]);
  }
  if (['fetch','pull','push'].includes(command)) {
    const remote = networkRemote(git, input.remote, command === 'push');
    if(input.github){
      const urls=git.run(['remote','get-url','--push','--all',remote]).text;
      if(command!=='push'||urls!=='https://github.com/'+input.github+'.git'||before.head!==input.expectedHead||
        remote!=='origin'||input.branch!==before.branch)throw Error('GitHub origin or commit changed.');
    }
    const options = ['-c', `remote.${remote}.uploadpack=git-upload-pack`, '-c', `remote.${remote}.receivepack=git-receive-pack`, '-c', 'core.sshCommand=ssh'];
    if (command === 'push') {
      if (!before.branch || before.unborn) throw new Error('Commit on a named branch before pushing');
      branchName(before.branch);
      const target = branchName(input.branch || before.branch);
      git.run([...options, 'push', '--porcelain', '--set-upstream', remote, input.github?`${before.head}:refs/heads/${target}`:`refs/heads/${before.branch}:refs/heads/${target}`], { network: true });
    } else {
      if (command === 'pull' && (!before.branch || before.files.length || !before.upstream?.startsWith(remote + '/'))) throw new Error('Pull requires a clean branch with an upstream on the selected remote');
      git.run([...options, 'fetch', '--no-recurse-submodules', remote], { network: true });
      if (command === 'pull') {
        if (sourceStatus(path).token !== before.token) throw new Error('Working tree changed during fetch; pull stopped');
        const target = branchName(before.upstream.slice(remote.length + 1));
        noActiveFilters(git, [], `refs/remotes/${remote}/${target}`);
        git.run(['merge', '--ff-only', '--no-edit', `refs/remotes/${remote}/${target}`]);
      }
    }
  }
  let backup;
  if (command === 'discard') {
    if (selected.conflict) throw new Error('Resolve conflicts with a merge tool');
    const full = regularPath(git.root, selected.path, true);
    const exists = existsSync(full);
    if (exists && (!lstatSync(full).isFile() || lstatSync(full).size > 8 * 1024 * 1024)) throw new Error('Discard backup supports regular files up to 8 MiB');
    backup = join(backups, randomUUID()); mkdirSync(backup, { recursive: true });
    if (exists) writeFileSync(join(backup, 'content'), readFileSync(full), { flag: 'wx', mode: 0o600 });
    writeFileSync(join(backup, 'manifest.json'), JSON.stringify({ root: git.root, path: selected.path, existed: exists }), { flag: 'wx', mode: 0o600 });
    if (sourceStatus(path).token !== before.token) throw new Error('Project changed before discard; backup retained');
    if (selected.untracked) { if (exists) unlinkSync(full); }
    else git.run(['restore', '--worktree', '--', selected.path]);
  }
  return { ...sourceStatus(path), ...(backup && { backup }) };
}
