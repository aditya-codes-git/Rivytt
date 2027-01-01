import { createHash } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync,
  readFileSync, readSync, readdirSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { InvalidInput } from '../contract.ts';
import { assertOwnedPath, canonicalDestination, inside, samePath } from '../git/repository.ts';
import { IntegrationJournal, readGitRun, writeNewJson } from '../git/state.ts';
import { artifactPath, readArtifact } from '../scheduler/artifacts.ts';
import { Journal } from '../scheduler/journal.ts';
import type { AttemptRow } from '../scheduler/journal.ts';

type Kind = 'scheduler' | 'git';
type Entry = { path: string; size: number; hash: string };
type Archive = { version: 1; kind: Kind; original: string; createdAt: string; files: Entry[] };
const schedulerApplication = 0x52565954;
const maxBytes = 2 * 1024 ** 3;
const maxFiles = 30_000;
const idPattern = '[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}';
const artifactName = new RegExp('^' + idPattern + '\\.(?:json|json\\.log)$');
const gitFiles = new Set(['run.json', 'baseline.json', 'frozen-quality.json', 'policy.json', 'empty-config', 'tasks.sqlite', 'integration.sqlite']);
const gitDirectories = new Set(['baseline-tree', 'objects.git', 'attempts', 'final']);

function own(root: string, rel: string) {
  const parts = rel.split('/');
  if (parts.some(part => !part || part.length > 255 || part.normalize('NFC') !== part || /[\\:*?"<>|\x00-\x1f]/.test(part) || /[. ]$/.test(part)
    || /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]|conin\$|conout\$)(?:\.|$)/i.test(part) || /~\d/.test(part))) {
    throw new InvalidInput('Unsafe backup path');
  }
  const path = join(root, ...parts);
  assertOwnedPath(root, path);
  return path;
}

function permitted(kind: Kind, rel: string) {
  const parts = rel.split('/');
  if (kind === 'scheduler') return rel === 'journal.sqlite' || (parts.length === 2 && parts[0] === 'artifacts' && artifactName.test(parts[1]));
  return gitFiles.has(rel) || (parts.length > 1 && gitDirectories.has(parts[0]))
    || (parts.length === 2 && parts[0] === 'tasks.sqlite.artifacts' && artifactName.test(parts[1]));
}

export function fingerprint(path: string, limit = maxBytes) {
  const entry = lstatSync(path);
  if (!entry.isFile() || entry.size > limit) throw new InvalidInput('Expected a regular file within the evidence size limit');
  const hash = createHash('sha256');
  const chunk = Buffer.allocUnsafe(128 * 1024);
  let size = 0;
  const fd = openSync(path, 'r');
  try {
    for (let n; (n = readSync(fd, chunk)) > 0;) {
      size += n;
      if (size > limit) throw new InvalidInput('File exceeded evidence size limit while reading');
      hash.update(chunk.subarray(0, n));
    }
  } finally { closeSync(fd); }
  if (size !== entry.size) throw new InvalidInput('File changed while reading evidence');
  return { size, hash: hash.digest('hex') };
}

function copy(from: string, to: string) {
  mkdirSync(dirname(to), { recursive: true });
  const source = openSync(from, 'r');
  try {
    const target = openSync(to, 'wx', 0o600 | (lstatSync(from).mode & 0o100));
    try {
      const chunk = Buffer.allocUnsafe(128 * 1024);
      for (let n; (n = readSync(source, chunk)) > 0;) writeFileSync(target, chunk.subarray(0, n));
      fsyncSync(target);
    } finally { closeSync(target); }
  } finally { closeSync(source); }
}

function sqliteCheck(db: DatabaseSync, integration = false) {
  if (integration) {
    if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='promotion' AND type='table'").get()) throw new InvalidInput('Invalid Git integration database');
  } else if (db.prepare('PRAGMA application_id').get()?.application_id !== schedulerApplication
    || db.prepare('PRAGMA user_version').get()?.user_version !== 2) throw new InvalidInput('Expected a Rivytt scheduler database');
  if (db.prepare('PRAGMA quick_check').get()?.quick_check !== 'ok' || db.prepare('PRAGMA foreign_key_check').get()) {
    throw new InvalidInput('Backup database integrity check failed');
  }
}

export function assertSchedulerDatabase(path: string) {
  const db = new DatabaseSync(path, { readOnly: true, timeout: 5000 });
  try { sqliteCheck(db); } finally { db.close(); }
}

function snapshot(from: string, to: string, integration = false) {
  const source = new DatabaseSync(from, { readOnly: true, timeout: 5000 });
  try { source.prepare('VACUUM INTO ?').run(to); }
  finally { source.close(); }
  const target = new DatabaseSync(to, { readOnly: true });
  try { sqliteCheck(target, integration); }
  finally { target.close(); }
  const fd = openSync(to, 'r+');
  try { fsyncSync(fd); } finally { closeSync(fd); }
}

function lock<T>(path: string, integration: boolean, action: (db: DatabaseSync) => T) {
  const db = new DatabaseSync(path, { timeout: 5000 });
  try {
    sqliteCheck(db, integration);
    db.exec('BEGIN IMMEDIATE');
    return action(db);
  } finally { db.close(); }
}

function collectTree(root: string, rel: string, add: (file: string) => void) {
  const dir = own(root, rel);
  if (!existsSync(dir)) return;
  if (!lstatSync(dir).isDirectory()) throw new InvalidInput('Expected a private run directory');
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const path = rel + '/' + item.name;
    if (item.isDirectory()) collectTree(root, path, add);
    else if (item.isFile()) add(path);
    else throw new InvalidInput('Backup excludes links and special files');
  }
}

export function createArchive(input: string, destination: string, kind: Kind) {
  const original = realpathSync(resolve(input));
  const target = canonicalDestination(destination);
  const dbPath = kind === 'git' ? own(original, 'tasks.sqlite') : original;
  if (!lstatSync(dbPath).isFile() || existsSync(target) || (kind === 'git' && inside(original, target))
    || inside(dbPath + '.artifacts', target)) throw new InvalidInput('Backup requires a new directory outside the source state');
  if (kind === 'scheduler' && basename(dbPath) === 'tasks.sqlite' && existsSync(join(dirname(dbPath), 'run.json'))) {
    throw new InvalidInput('Use --state to back up a Git run and its evidence together');
  }
  assertSchedulerDatabase(dbPath);
  let integrationPath: string | undefined;
  if (kind === 'git') {
    readGitRun(original);
    new IntegrationJournal(original).close();
    integrationPath = own(original, 'integration.sqlite');
  }
  const journal = new Journal(dbPath);
  try {
    const captureScheduler = () => lock(dbPath, false, db => {
      const active = db.prepare("SELECT 1 FROM attempts WHERE phase IN ('leased','running','reported','quarantined') LIMIT 1").get();
      if (active) throw new InvalidInput('Backup requires no active or quarantined attempts');
      mkdirSync(target, { mode: 0o700 });
      const contents = join(target, 'files');
      mkdirSync(contents, { mode: 0o700 });
      const files: Entry[] = [];
      let total = 0;
      const record = (rel: string) => {
        const entry = fingerprint(own(contents, rel));
        total += entry.size;
        if (files.length >= maxFiles || total > maxBytes) throw new InvalidInput('Backup exceeds size or file limit');
        files.push({ path: rel, ...entry });
      };
      const add = (rel: string, from = own(original, rel)) => {
        const stat = lstatSync(from);
        if (!stat.isFile() || !samePath(realpathSync(from), from)) throw new InvalidInput('Backup excludes links and special files');
        if (total + stat.size > maxBytes || files.length >= maxFiles) throw new InvalidInput('Backup exceeds size or file limit');
        copy(from, own(contents, rel));
        record(rel);
      };
      const database = kind === 'git' ? 'tasks.sqlite' : 'journal.sqlite';
      snapshot(dbPath, own(contents, database));
      record(database);
      if (integrationPath) {
        snapshot(integrationPath, own(contents, 'integration.sqlite'), true);
        record('integration.sqlite');
        for (const file of gitFiles) {
          if (!file.endsWith('.sqlite') && existsSync(own(original, file))) add(file);
        }
        for (const dir of gitDirectories) collectTree(original, dir, add);
      }
      const attempts = db.prepare('SELECT * FROM attempts ORDER BY id').all() as unknown as AttemptRow[];
      for (const row of attempts) {
        const artifact = artifactPath(dbPath, row.id);
        const folder = kind === 'git' ? 'tasks.sqlite.artifacts' : 'artifacts';
        for (const path of [artifact, artifact + '.log']) {
          if (existsSync(path)) {
            assertOwnedPath(dirname(dbPath), path);
            add(folder + '/' + basename(path), path);
          }
        }
        if (row.report_hash && (files.find(item => item.path === folder + '/' + basename(artifact))?.hash !== row.report_hash
          || readArtifact(dbPath, row, journal.taskEnvelope(row))?.hash !== row.report_hash)) {
          throw new InvalidInput('Recorded attempt artifact is missing or changed');
        }
      }
      const manifest: Archive = { version: 1, kind, original, createdAt: new Date().toISOString(), files };
      writeNewJson(join(target, 'manifest.json'), manifest);
      return { archive: target, kind, original, files: files.length, bytes: total };
    });
    if (!integrationPath) return captureScheduler();
    return lock(integrationPath, true, integration => {
      if (integration.prepare('SELECT 1 FROM integration_start').get() && !integration.prepare('SELECT 1 FROM gate').get()
        && !integration.prepare('SELECT 1 FROM steps WHERE conflict IS NOT NULL').get()) {
        throw new InvalidInput('Git integration must reach a gate or stop before backup');
      }
      return captureScheduler();
    });
  } finally { journal.close(); }
}

export function readArchive(input: string) {
  const archive = realpathSync(resolve(input));
  const manifestPath = own(archive, 'manifest.json');
  if (lstatSync(manifestPath).size > 8 * 1024 * 1024) throw new InvalidInput('Backup manifest exceeds size limit');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Archive;
  if (manifest?.version !== 1 || (manifest.kind !== 'scheduler' && manifest.kind !== 'git')
    || typeof manifest.original !== 'string' || !Array.isArray(manifest.files) || manifest.files.length > maxFiles) {
    throw new InvalidInput('Invalid backup manifest');
  }
  const contents = own(archive, 'files');
  const seen = new Set<string>();
  const indexed = new Map<string, Entry>();
  let bytes = 0;
  for (const entry of manifest.files) {
    if (!entry || typeof entry.path !== 'string' || !permitted(manifest.kind, entry.path) || seen.has(entry.path.toLowerCase())) {
      throw new InvalidInput('Invalid or duplicate backup entry');
    }
    seen.add(entry.path.toLowerCase());
    indexed.set(entry.path, entry);
    const actual = fingerprint(own(contents, entry.path));
    bytes += actual.size;
    if (bytes > maxBytes || actual.size !== entry.size || actual.hash !== entry.hash) throw new InvalidInput('Backup evidence hash mismatch');
  }
  const databases = manifest.kind === 'git' ? ['tasks.sqlite', 'integration.sqlite'] : ['journal.sqlite'];
  for (const file of databases) {
    if (!seen.has(file)) throw new InvalidInput('Backup is missing a database');
    const db = new DatabaseSync(own(contents, file), { readOnly: true });
    try {
      sqliteCheck(db, file === 'integration.sqlite');
      if (file !== 'integration.sqlite') {
        const folder = manifest.kind === 'git' ? 'tasks.sqlite.artifacts/' : 'artifacts/';
        for (const row of db.prepare('SELECT id,report_hash,report_bytes FROM attempts WHERE report_hash IS NOT NULL').iterate()) {
          const entry = indexed.get(folder + String(row.id) + '.json');
          if (!entry || entry.hash !== row.report_hash || entry.size !== row.report_bytes) {
            throw new InvalidInput('Backup does not contain the recorded attempt evidence');
          }
        }
      }
    } finally { db.close(); }
  }
  if (manifest.kind === 'git' && !seen.has('run.json')) throw new InvalidInput('Backup is missing Git run identity');
  return { archive, contents, manifest, bytes };
}

export function restoreArchive(input: string, destination: string, copyCompleted = false) {
  const { contents, manifest, bytes } = readArchive(input);
  const target = canonicalDestination(destination);
  const git = manifest.kind === 'git';
  if(copyCompleted){
    if(git||samePath(target,manifest.original))throw new InvalidInput('Choose a separate location for a completed scheduler backup');
    const db=new DatabaseSync(own(contents,'journal.sqlite'),{readOnly:true});
    try{
      if(!db.prepare('SELECT 1 FROM tasks LIMIT 1').get()||db.prepare("SELECT 1 FROM tasks WHERE state!='passed' LIMIT 1").get())
        throw new InvalidInput('Only fully passed scheduler archives can be copied to another location');
    }finally{db.close();}
  }
  if ((!copyCompleted&&!samePath(target, manifest.original)) || existsSync(target) || (!git && existsSync(target + '-wal'))
    || (!git && existsSync(target + '-shm'))) throw new InvalidInput('Restore requires the original, unoccupied state path');
  const entries = manifest.files.filter(entry => entry.path !== (git ? 'run.json' : 'journal.sqlite'));
  if (git) {
    mkdirSync(target, { mode: 0o700 });
    mkdirSync(own(target, 'empty-hooks'));
  }
  const marker = git ? own(target, 'tasks.sqlite.restoring') : target + '.restoring';
  if (!git && existsSync(target + '.artifacts')) throw new InvalidInput('Restore requires an unoccupied artifact directory');
  writeNewJson(marker, { archive: input, startedAt: new Date().toISOString() });
  if (!git && entries.length) mkdirSync(target + '.artifacts', { mode: 0o700 });
  for (const entry of entries) {
    const to = git ? own(target, entry.path) : own(target + '.artifacts', basename(entry.path));
    copy(own(contents, entry.path), to);
    if (fingerprint(to).hash !== entry.hash) throw new InvalidInput('Backup changed during restore');
  }
  if (git) {
    const integration = new IntegrationJournal(target);
    try { integration.requireFreshPublicationAfterRestore(); } finally { integration.close(); }
    const identity = manifest.files.find(item => item.path === 'run.json')!;
    copy(own(contents, 'run.json'), own(target, 'run.json'));
    if (fingerprint(own(target, 'run.json')).hash !== identity.hash) throw new InvalidInput('Git run identity changed during restore');
  } else {
    copy(own(contents, 'journal.sqlite'), target);
    if (fingerprint(target).hash !== manifest.files.find(item => item.path === 'journal.sqlite')!.hash) throw new InvalidInput('Journal changed during restore');
  }
  unlinkSync(marker);
  return { restored: target, kind: manifest.kind, files: manifest.files.length, bytes };
}
