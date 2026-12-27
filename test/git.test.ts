import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Git } from '../src/git/repository.ts';
import { readGitRun, attemptDir, IntegrationJournal, schedulerDb } from '../src/git/state.ts';
import { parseGitPlan } from '../src/git/plan.ts';
import { Journal } from '../src/scheduler/journal.ts';

const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const fixture = fileURLToPath(new URL('../fixtures/m3/create.mjs', import.meta.url));
const fault = fileURLToPath(new URL('./git-integration-fixture.ts', import.meta.url));
const planFile = fileURLToPath(new URL('../fixtures/m3/plan.json', import.meta.url));
const plan = () => JSON.parse(readFileSync(planFile, 'utf8')) as {
  version: number; maxParallel: number; finalChecks: string[];
  tasks: { id: string; dependsOn?: string[]; writePaths: string[]; checks: string[]; edits: { path: string; before: string; after: string }[] }[];
};

function node(args: string[], timeout = 60000) {
  return spawnSync(process.execPath, args, { encoding: 'utf8', timeout, windowsHide: true, maxBuffer: 4 * 1024 * 1024 });
}

function fixtureGit(cwd: string, ...args: string[]) {
  const out = spawnSync('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=NUL',
    '-c', 'commit.gpgSign=false', ...args], { cwd, encoding: 'utf8', timeout: 15000, windowsHide: true });
  assert.equal(out.status, 0, out.stderr);
  return out.stdout;
}

function fixtureRepo(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'rivytt-m3-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 6 }));
  const owner = join(root, 'owner');
  const state = join(root, 'run');
  const input = join(root, 'plan.json');
  const created = node([fixture, owner]);
  assert.equal(created.status, 0, created.stderr);
  const submit = (data: unknown, destination = state) => {
    writeFileSync(input, JSON.stringify(data));
    return node([cli, 'git', 'submit', '--repository', owner, '--state', destination, '--plan', input]);
  };
  return { root, owner, state, input, submit, work: () => node([cli, 'git', 'work', '--state', state]) };
}

function ownerSnapshot(owner: string) {
  const hashes: Record<string, string> = {};
  function scan(dir: string, prefix: string) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const relative = `${prefix}${entry.name}`;
      const path = join(dir, entry.name);
      if (entry.isDirectory() && relative !== '.git') scan(path, `${relative}/`);
      else if (entry.isFile()) hashes[relative] = createHash('sha256').update(readFileSync(path)).digest('hex');
    }
  }
  scan(owner, '');
  return { hashes, index: readFileSync(join(owner, '.git', 'index')).toString('hex'),
    config: readFileSync(join(owner, '.git', 'config'), 'utf8'),
    head: fixtureGit(owner, 'rev-parse', 'HEAD'), ref: fixtureGit(owner, 'symbolic-ref', 'HEAD'),
    refs: fixtureGit(owner, 'show-ref'), status: fixtureGit(owner, 'status', '--porcelain=v1', '--untracked-files=all') };
}

function taskPhase(state: string) {
  const run = readGitRun(state);
  const result = node([cli, 'schedule', 'work', '--db', schedulerDb(state), '--run', run.runId, '--adapters', 'deterministic']);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return run;
}

test('private worktrees merge a verified change and preserve raw owner files, index, HEAD and refs', { timeout: 45_000 }, t => {
  const f = fixtureRepo(t);
  const before = ownerSnapshot(f.owner);
  assert.match(before.status, /AM owner-notes.txt/);
  assert.match(before.status, /\?\? owner-untracked.txt/);
  const submitted = f.submit(plan());
  assert.equal(submitted.status, 0, submitted.stderr);
  assert.equal(JSON.parse(submitted.stdout).baseline, 'failed');
  const baseline = JSON.parse(readFileSync(join(f.state, 'baseline.json'), 'utf8'));
  assert.equal(baseline.tests, 2);
  assert.equal(baseline.failed, 1);
  const result = f.work();
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const view = JSON.parse(result.stdout);
  const evidence = JSON.parse(readFileSync(view.evidence, 'utf8'));
  assert.equal(evidence.commit, view.commit);
  assert.equal(evidence.passed, 2);
  assert.equal(evidence.environment.testIsolation, 'process');
  assert.equal(evidence.cases.filter((item: { status: string }) => item.status === 'passed').length, 2);
  assert.equal(view.steps.length, 2);
  assert.equal(view.branchHead, view.commit);
  assert.equal(view.promotion.done, 1);
  const checked = view.tasks.attempts.map((attempt: { id: string }) => join(attemptDir(f.state, attempt.id), 'tree'));
  assert.equal(new Set(checked).size, 2);
  assert.ok(checked.every((path: string) => existsSync(join(path, '.git'))));
  assert.deepEqual(ownerSnapshot(f.owner), before);
});

test('a dependent task starts from a verified snapshot and can add or remove tracked files', { timeout: 45_000 }, t => {
  const f = fixtureRepo(t);
  const input = plan();
  input.tasks[1].dependsOn = ['api'];
  input.tasks[1].writePaths.push('new/added.txt', 'spare.txt');
  writeFileSync(join(f.owner, 'spare.txt'), 'committed\n');
  fixtureGit(f.owner, 'add', 'spare.txt');
  fixtureGit(f.owner, 'commit', '--only', '-m', 'Owner adds spare fixture', 'spare.txt');
  const before = ownerSnapshot(f.owner);
  const copy = structuredClone(input) as unknown as { tasks: { edits: unknown[] }[] };
  copy.tasks[1].edits.push({ path: 'new/added.txt', before: null, after: 'new file\n' },
    { path: 'spare.txt', before: 'committed\n', after: null });
  const submitted = f.submit(copy);
  assert.equal(submitted.status, 0, submitted.stderr);
  const result = f.work();
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const view = JSON.parse(result.stdout);
  const run = readGitRun(f.state);
  const git = new Git(f.state, run.git, run.stamp);
  const candidate = JSON.parse(readFileSync(join(attemptDir(f.state, view.tasks.attempts[1].id), 'candidate.json'), 'utf8'));
  assert.equal(git.git(['merge-base', '--is-ancestor', view.steps[0].candidate, candidate.base], { allow: [0, 1] }).code, 0);
  // The child must consume the verified API bytes, not the original checkout.
  assert.equal(git.text(['show', `${candidate.base}:api.mjs`]), input.tasks[0].edits[0].after.trim());
  assert.equal(git.text(['show', `${view.commit}:api.mjs`]), input.tasks[0].edits[0].after.trim());
  assert.equal(git.text(['show', `${view.commit}:new/added.txt`]), 'new file');
  assert.equal(git.files(view.commit).has('spare.txt'), false);
  assert.deepEqual(ownerSnapshot(f.owner), before);
});

test('two edits to the same path serialize and preserve both candidates on a textual conflict', { timeout: 45_000 }, t => {
  const f = fixtureRepo(t);
  const before = ownerSnapshot(f.owner);
  const input = plan();
  input.finalChecks = ['integration.test.mjs'];
  const competing = structuredClone(input.tasks[0]);
  competing.id = 'competing';
  competing.edits[0].after = competing.edits[0].after.replace('2', '3');
  input.tasks = [input.tasks[0], competing];
  const submitted = f.submit(input);
  assert.equal(submitted.status, 0, submitted.stderr);
  const result = f.work();
  assert.equal(result.status, 3, result.stderr || result.stdout);
  const view = JSON.parse(result.stdout);
  assert.equal(view.state, 'merge_conflict');
  assert.equal(view.branchHead, null);
  assert.equal(view.steps.length, 2);
  assert.match(view.step.conflict, /api\.mjs/);
  const run = readGitRun(f.state);
  const git = new Git(f.state, run.git, run.stamp);
  for (const attempt of view.tasks.attempts) assert.ok(git.readRef(`refs/rivytt/candidates/${attempt.id}`));
  const scheduler = new Journal(schedulerDb(f.state));
  try {
    const events = scheduler.events(run.runId, 0);
    const first = events.find(row => row.task_id === 'api' && row.kind === 'task.passed')!;
    const second = events.find(row => row.task_id === 'competing' && row.kind === 'attempt.leased')!;
    assert.ok(first.sequence < second.sequence);
  } finally { scheduler.close(); }
  assert.deepEqual(ownerSnapshot(f.owner), before);
});

test('a clean Git merge with an incompatible API never updates the integration ref', { timeout: 45_000 }, t => {
  const f = fixtureRepo(t);
  const before = ownerSnapshot(f.owner);
  const input = plan();
  input.finalChecks = ['integration.test.mjs'];
  input.tasks[1].edits[0].after = 'export function format(count) {\n  return count === 1 ? `Items ${count}` : "incompatible";\n}\n';
  const submitted = f.submit(input);
  assert.equal(submitted.status, 0, submitted.stderr);
  assert.equal(JSON.parse(submitted.stdout).baseline, 'passed');
  const result = f.work();
  assert.equal(result.status, 1, result.stderr || result.stdout);
  const view = JSON.parse(result.stdout);
  assert.equal(view.state, 'regression_failed');
  assert.ok(view.steps.every((step: { merged: string }) => step.merged));
  assert.ok(view.tasks.tasks.every((task: { state: string }) => task.state === 'passed'));
  assert.equal(view.branchHead, null);
  assert.equal(view.promotion, undefined);
  assert.match(readFileSync(view.evidence, 'utf8'), /incompatible/);
  assert.deepEqual(ownerSnapshot(f.owner), before);
});

test('write scopes reject traversal, case aliases, metadata, lockfiles and frozen checks', t => {
  const f = fixtureRepo(t);
  for (const path of ['../owner-notes.txt', 'C:/owner-notes.txt', 'a/../owner-notes.txt', '.Git/config',
    'api.mjs:stream', 'pkg/CON.txt', 'api.mjs.', 'package-lock.json', '.env.local', 'release.test.mjs']) {
    const input = plan();
    input.tasks[0].edits[0].path = path;
    input.tasks[0].writePaths = [path];
    assert.throws(() => parseGitPlan(input));
  }
  const alias = plan();
  alias.tasks[1].writePaths = ['API.mjs'];
  alias.tasks[1].edits[0].path = 'API.mjs';
  assert.throws(() => parseGitPlan(alias), /Aliased/);
  const undeclared = plan();
  undeclared.tasks[0].edits[0].path = 'web.mjs';
  assert.throws(() => parseGitPlan(undeclared), /outside task/);
  const before = ownerSnapshot(f.owner);
  const result = f.submit(plan(), join(f.owner, 'unsafe-state'));
  assert.equal(result.status, 2, result.stderr);
  assert.equal(existsSync(join(f.owner, 'unsafe-state')), false);
  assert.deepEqual(ownerSnapshot(f.owner), before);
});

test('a committed symlink is rejected before checkout without opening its target', { timeout: 30_000 }, t => {
  const f = fixtureRepo(t);
  const target = join(f.root, 'outside.txt');
  writeFileSync(target, 'outside sentinel\n');
  const probe = spawnSync('git', ['hash-object', '-w', '--stdin'], { cwd: f.owner, encoding: 'utf8', input: target });
  assert.equal(probe.status, 0, probe.stderr);
  fixtureGit(f.owner, 'update-index', '--add', '--cacheinfo', `120000,${probe.stdout.trim()},escape`);
  fixtureGit(f.owner, 'commit', '-m', 'Record fixture symlink object');
  const before = ownerSnapshot(f.owner);
  const result = f.submit(plan());
  assert.equal(result.status, 2, result.stderr);
  assert.match(result.stderr, /symlink, gitlink/);
  assert.equal(existsSync(join(f.state, 'baseline-tree')), false);
  assert.equal(readFileSync(target, 'utf8'), 'outside sentinel\n');
  assert.deepEqual(ownerSnapshot(f.owner), before);
});

test('candidate admission rejects a real out-of-scope diff and verifier file IO is restricted', { timeout: 40_000 }, t => {
  const f = fixtureRepo(t);
  const outside = join(f.root, 'sentinel.txt');
  writeFileSync(outside, 'original');
  writeFileSync(join(f.owner, 'permissions.test.mjs'), `import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
test('file permissions', () => {
  assert.throws(() => readFileSync(${JSON.stringify(outside)}), { code: 'ERR_ACCESS_DENIED' });
  assert.throws(() => writeFileSync('./verification-write.txt', 'changed'), { code: 'ERR_ACCESS_DENIED' });
});\n`);
  fixtureGit(f.owner, 'add', 'permissions.test.mjs');
  fixtureGit(f.owner, 'commit', '--only', '-m', 'Freeze restricted verifier probe', 'permissions.test.mjs');
  const before = ownerSnapshot(f.owner);
  const input = plan();
  input.finalChecks.push('permissions.test.mjs');
  const submitted = f.submit(input);
  assert.equal(submitted.status, 0, submitted.stderr);
  const run = readGitRun(f.state);
  const git = new Git(f.state, run.git, run.stamp);
  const other = git.edit(run.base, run.plan.tasks[1], run.plan.protectedPaths, join(f.state, 'test-forged.index'));
  assert.throws(() => git.checkCandidate(run.base, other, run.plan.tasks[0], run.plan.protectedPaths), /outside task/);
  const result = f.work();
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const view = JSON.parse(result.stdout);
  assert.equal(JSON.parse(readFileSync(view.evidence, 'utf8')).passed, 3);
  assert.equal(readFileSync(outside, 'utf8'), 'original');
  assert.deepEqual(ownerSnapshot(f.owner), before);
});

function workChild(state: string) {
  return new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn(process.execPath, [cli, 'git', 'work', '--state', state], { windowsHide: true });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', data => stdout += data);
    child.stderr.setEncoding('utf8').on('data', data => stderr += data);
    const timer = setTimeout(() => child.kill('SIGKILL'), 30_000);
    child.once('error', reject);
    child.once('close', code => { clearTimeout(timer); resolve({ code, stdout, stderr }); });
  });
}

test('restart reconciles a branch update made before SQLite commit even with competing coordinators', { timeout: 50_000 }, async t => {
  const f = fixtureRepo(t);
  const before = ownerSnapshot(f.owner);
  const submitted = f.submit(plan());
  assert.equal(submitted.status, 0, submitted.stderr);
  const run = taskPhase(f.state);
  const killed = node([fault, f.state]);
  assert.notEqual(killed.status, 0);
  const git = new Git(f.state, run.git, run.stamp);
  const journal = new IntegrationJournal(f.state);
  let commit: string;
  try {
    const intent = journal.promotion();
    assert.ok(intent, killed.stderr);
    assert.equal(intent.done, 0);
    assert.equal(git.readRef(run.branch), intent.new_oid);
    commit = intent.new_oid;
  } finally { journal.close(); }
  const results = await Promise.all([workChild(f.state), workChild(f.state)]);
  for (const result of results) {
    assert.equal(result.code, 0, result.stderr || result.stdout);
    const view = JSON.parse(result.stdout);
    assert.equal(view.commit, commit);
    assert.equal(view.promotion.done, 1);
    assert.equal(view.steps.length, 2);
  }
  assert.equal(git.text(['rev-list', '--first-parent', '--count', `${run.base}..${commit}`]), '2');
  git.git(['update-ref', run.branch, run.base, commit]);
  const unexpected = f.work();
  assert.equal(unexpected.status, 5, unexpected.stderr || unexpected.stdout);
  assert.match(unexpected.stderr, /does not match the journal/);
  assert.equal(git.readRef(run.branch), run.base);
  assert.deepEqual(ownerSnapshot(f.owner), before);
});

test('stale owner HEAD and durable Git cancellation each prevent publication', { timeout: 65_000 }, t => {
  const stale = fixtureRepo(t);
  const submitted = stale.submit(plan());
  assert.equal(submitted.status, 0, submitted.stderr);
  taskPhase(stale.state);
  fixtureGit(stale.owner, 'commit', '--only', '--allow-empty', '-m', 'Owner advances the branch');
  const before = ownerSnapshot(stale.owner);
  const changed = stale.work();
  assert.equal(changed.status, 3, changed.stderr || changed.stdout);
  const staleView = JSON.parse(changed.stdout);
  assert.equal(staleView.state, 'stale_base');
  assert.equal(staleView.branchHead, null);
  assert.deepEqual(ownerSnapshot(stale.owner), before);

  const cancelled = fixtureRepo(t);
  const other = cancelled.submit(plan());
  assert.equal(other.status, 0, other.stderr);
  taskPhase(cancelled.state);
  const cancel = node([cli, 'git', 'cancel', '--state', cancelled.state]);
  assert.equal(cancel.status, 0, cancel.stderr);
  assert.equal(JSON.parse(cancel.stdout).cancelled, true);
  const result = cancelled.work();
  assert.equal(result.status, 130, result.stderr || result.stdout);
  assert.equal(JSON.parse(result.stdout).branchHead, null);
});
