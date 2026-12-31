import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const plan = JSON.parse(readFileSync(new URL('./plan.json', import.meta.url)));
const writes = plan.tasks.filter(task => task.path);
const gate = plan.tasks.find(task => task.id === 'verify');
const gitEnv = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_COUNT: '0' };
for (const key of ['GIT_CONFIG_PARAMETERS', 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR']) {
  delete gitEnv[key];
}

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, env: gitEnv, encoding: 'utf8', timeout: 15000, stdio: 'pipe' }).trim();
}

function openState(root) {
  const db = new DatabaseSync(join(root, 'run.sqlite'));
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;
    CREATE TABLE IF NOT EXISTS candidates (id TEXT PRIMARY KEY, commit_id TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS integration (id TEXT PRIMARY KEY, before_head TEXT NOT NULL, candidate TEXT NOT NULL, merged TEXT);
    CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY, kind TEXT NOT NULL, detail TEXT NOT NULL);`);
  return db;
}

function event(db, kind, detail) {
  db.prepare('INSERT INTO events(kind, detail) VALUES (?, ?)').run(kind, detail);
}

function check(cwd, root, name) {
  const commit = git(cwd, 'rev-parse', 'HEAD');
  const started = Date.now();
  const args = ['--test', 'acceptance.test.mjs'];
  let exitCode = 0;
  let output;
  try {
    output = execFileSync(process.execPath, args, { cwd, encoding: 'utf8', timeout: 15000 });
  } catch (error) {
    assert.equal(typeof error.status, 'number', 'Verifier must exit with a numeric status');
    exitCode = error.status;
    output = error.stdout + error.stderr;
  }
  const evidence = { cwd, commit, command: [process.execPath, ...args], node: process.version,
    git: git(cwd, '--version'), started: new Date(started).toISOString(), durationMs: Date.now() - started,
    exitCode, output };
  writeFileSync(join(root, `${name}.json`), JSON.stringify(evidence, null, 2));
  return evidence;
}

function child(args, options = {}, onSpawn) {
  return new Promise((resolveChild, reject) => {
    const processHandle = spawn(process.execPath, args, { stdio: 'inherit', timeout: 30000, ...options });
    processHandle.once('spawn', () => onSpawn?.());
    processHandle.once('error', reject);
    processHandle.once('close', (code, signal) => resolveChild({ code, signal }));
  });
}

function verifyAllowedDiff(task, path) {
  assert.equal(git(path, 'diff', '--cached', '--name-only'), task.path);
  assert.equal(git(path, 'diff', '--cached', '--name-status'), `M\t${task.path}`);
}

async function buildCandidates(root, db) {
  await Promise.all(writes.map(async task => {
    const path = join(root, task.id);
    const worker = new URL('./fake-worker.mjs', import.meta.url);
    const outcome = await child([fileURLToPath(worker), path, task.path, task.before, task.after], {},
      () => event(db, 'started', task.id));
    assert.equal(outcome.code, 0);
    git(path, 'add', '-A');
    verifyAllowedDiff(task, path);
    git(path, 'commit', '-m', `Implement ${task.id}`);
    const commit = git(path, 'rev-parse', 'HEAD');
    db.prepare('INSERT INTO candidates VALUES (?, ?)').run(task.id, commit);
    event(db, 'candidate', task.id);
  }));
}

function integrate(root, db, crash) {
  const cwd = join(root, 'integration');
  for (const task of writes) {
    const head = git(cwd, 'rev-parse', 'HEAD');
    const { commit_id: candidate } = db.prepare('SELECT commit_id FROM candidates WHERE id = ?').get(task.id);
    db.prepare('INSERT OR IGNORE INTO integration VALUES (?, ?, ?, NULL)').run(task.id, head, candidate);
    const intent = db.prepare('SELECT * FROM integration WHERE id = ?').get(task.id);
    assert.equal(intent.candidate, candidate);
    if (intent.merged) continue;
    if (head === intent.before_head) {
      git(cwd, 'merge', '--no-ff', '--no-edit', intent.candidate);
      if (crash) {
        event(db, 'fault', task.id);
        process.kill(process.pid, 'SIGKILL');
      }
    } else {
      event(db, 'reconciled', task.id);
    }
    assert.equal(git(cwd, 'log', '-1', '--format=%P'), `${intent.before_head} ${intent.candidate}`);
    db.prepare('UPDATE integration SET merged = ? WHERE id = ?').run(git(cwd, 'rev-parse', 'HEAD'), task.id);
    event(db, 'integrated', task.id);
  }
  for (const id of gate.dependsOn) assert.ok(db.prepare('SELECT merged FROM integration WHERE id = ?').get(id).merged);
  event(db, 'started', gate.id);
  assert.equal(check(cwd, root, 'verified').exitCode, 0);
  event(db, 'verified', git(cwd, 'rev-parse', 'HEAD'));
}

function exerciseConflicts(root, base) {
  const repository = join(root, 'owner');
  const integration = join(root, 'integration');
  const conflict = join(root, 'conflict');
  git(repository, 'worktree', 'add', '-b', 'text-conflict', conflict, base);
  const api = join(conflict, 'api.mjs');
  writeFileSync(api, readFileSync(api, 'utf8').replace("'Home'", "'Landing'"));
  git(conflict, 'commit', '-am', 'Change same API line');
  const verified = git(integration, 'rev-parse', 'HEAD');
  assert.throws(() => git(integration, 'merge', '--no-ff', '--no-edit', 'text-conflict'));
  assert.equal(git(integration, 'diff', '--name-only', '--diff-filter=U'), 'api.mjs');
  git(integration, 'merge', '--abort');
  assert.equal(git(integration, 'rev-parse', 'HEAD'), verified);

  const semantic = join(root, 'semantic');
  git(repository, 'worktree', 'add', '-b', 'semantic-conflict', semantic, base);
  const contract = join(semantic, 'contract.mjs');
  writeFileSync(contract, readFileSync(contract, 'utf8').replace('{ id, label };', '{ id, label: label.length };'));
  git(semantic, 'commit', '-am', 'Change API label type');
  git(integration, 'switch', '-c', 'semantic-check');
  git(integration, 'merge', '--no-ff', '--no-edit', 'semantic-conflict');
  const rejected = check(integration, root, 'semantic-rejection');
  assert.equal(rejected.exitCode, 1);
  assert.match(rejected.output, /Feature API contract violated/);
  git(integration, 'switch', 'integration');
  assert.equal(git(integration, 'rev-parse', 'HEAD'), verified);
}

async function run() {
  const data = resolve(import.meta.dirname, '..', '..', '.m0');
  mkdirSync(data, { recursive: true });
  const root = mkdtempSync(join(data, 'workflow-'));
  gitEnv.GIT_CONFIG_GLOBAL = join(root, 'empty-git-config');
  writeFileSync(gitEnv.GIT_CONFIG_GLOBAL, '');
  const repository = join(root, 'owner');
  cpSync(new URL('./fixture/', import.meta.url), repository, { recursive: true });
  git(repository, 'init', '-b', 'main');
  git(repository, 'config', 'user.name', 'Rivytt M0 Fixture');
  git(repository, 'config', 'user.email', 'fixture@example.invalid');
  git(repository, 'add', '.');
  git(repository, 'commit', '-m', 'Record fixture baseline and frozen acceptance test');
  const base = git(repository, 'rev-parse', 'HEAD');
  const originalEdit = '// Owner fixture edit\n';
  const ownerFile = join(repository, 'web.mjs');
  const original = readFileSync(ownerFile, 'utf8') + originalEdit;
  writeFileSync(ownerFile, original);

  for (const id of [...writes.map(task => task.id), 'integration']) {
    git(repository, 'worktree', 'add', '-b', id, join(root, id), base);
  }
  const baseline = check(join(root, 'integration'), root, 'baseline');
  assert.equal(baseline.exitCode, 1);
  assert.match(baseline.output, /HOME \| Reports/);
  const crashed = await child([import.meta.filename, 'crash', root]);
  assert.ok(crashed.signal === 'SIGKILL' || (process.platform === 'win32' && crashed.code > 0), JSON.stringify(crashed));
  const db = openState(root);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM candidates').get().n, 2);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM integration WHERE merged IS NULL').get().n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM events WHERE kind = 'fault'").get().n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM events WHERE detail = 'verify'").get().n, 0);
  assert.equal((await child([import.meta.filename, 'resume', root])).code, 0);
  const events = db.prepare('SELECT kind, detail FROM events ORDER BY seq').all().map(({ kind, detail }) => `${kind}:${detail}`);
  assert.deepEqual(events.slice(0, 2).sort(), ['started:api', 'started:web']);
  assert.equal(events.filter(item => item === 'reconciled:api').length, 1);
  assert.equal(events.filter(item => item === 'started:verify').length, 1);
  assert.ok(events.indexOf('started:verify') > events.indexOf('integrated:web'));
  const integration = join(root, 'integration');
  assert.equal(git(integration, 'rev-list', '--count', '--first-parent', `${base}..HEAD`), '2');
  assert.equal(git(integration, 'diff', '--name-only', base, 'HEAD'), 'api.mjs\nweb.mjs');
  exerciseConflicts(root, base);
  assert.equal(git(repository, 'rev-parse', 'HEAD'), base);
  assert.equal(readFileSync(ownerFile, 'utf8'), original);
  assert.equal(git(repository, 'status', '--porcelain'), 'M web.mjs');
  const report = { root, base, integrated: git(integration, 'rev-parse', 'HEAD'), events,
    textConflictDetectedAndAborted: true, semanticConflictRejected: true, ownerEditPreserved: true };
  db.close();
  writeFileSync(join(root, 'summary.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

const [mode, root] = process.argv.slice(2);
if (mode === 'crash' || mode === 'resume') {
  gitEnv.GIT_CONFIG_GLOBAL = join(root, 'empty-git-config');
  const db = openState(root);
  if (mode === 'crash') await buildCandidates(root, db);
  integrate(root, db, mode === 'crash');
  db.close();
} else {
  await run();
}
