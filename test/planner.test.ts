import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { compileDraft, parseScope, planningContext } from '../src/planner/draft.ts';
import { propose } from '../src/planner/provider.ts';
import { discover } from '../src/planner/repository.ts';
import { Journal } from '../src/scheduler/journal.ts';
import { DatabaseSync } from 'node:sqlite';
import { schema } from '../src/scheduler/schema.ts';
import { attemptDir, readGitRun, schedulerDb } from '../src/git/state.ts';
import { readArtifact } from '../src/scheduler/artifacts.ts';

const from = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const cli = from('../src/cli.ts');
const creator = from('../fixtures/m3/create.mjs');
const scope = from('../fixtures/m4/scope.json');
const proposal = from('../fixtures/m4/proposal.json');
const json = (file: string) => JSON.parse(readFileSync(file, 'utf8'));

function node(args: string[]) { return spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 90000, windowsHide: true }); }
function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'rivytt-m4-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 6 }));
  const owner = join(dir, 'owner');
  const created = node([creator, owner]);
  assert.equal(created.status, 0, created.stderr);
  const status = () => git(owner, ['status','--porcelain=v1']);
  return { dir, owner, state: join(dir, 'state'), status };
}

function git(cwd: string, args: string[]) {
  const result = spawnSync('git', ['--no-optional-locks', '-c', 'commit.gpgSign=false', ...args], { cwd, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

function call(...args: string[]) {
  const out = node([cli, ...args]);
  assert.equal(out.status, 0, out.stderr || out.stdout);
  return JSON.parse(out.stdout);
}

test('repository map and bounded planner input use committed blobs and omit sensitive paths', { timeout: 30000 }, t => {
  const { owner } = fixture(t);
  writeFileSync(join(owner, '.env.test'), 'DEMO_SECRET=fixture-only\n');
  writeFileSync(join(owner, 'credential-example.js'), 'const password = "fixture-credential-123";\n');
  git(owner, ['add','.env.test','credential-example.js']);
  git(owner, ['commit','--only','-m','Add synthetic filter test','.env.test','credential-example.js']);
  writeFileSync(join(owner, 'api.mjs'), '// Owner draft\n');
  const mapped = call('plan','map','--repository',owner);
  assert.ok(mapped.dirty);
  assert.ok(mapped.checks.includes('api.test.mjs'));
  assert.ok(!mapped.paths.includes('.env.test'));
  const repo = discover(owner);
  const context = planningContext(repo, 'Update count', parseScope(json(scope), repo));
  assert.equal(context.sources.length, 2);
  assert.match(context.sources[0].text!, /return 1/);
  assert.doesNotMatch(JSON.stringify(context), /Owner draft|fixture-credential|owner-untracked/);
  assert.throws(() => repo.read('credential-example.js'), /credential-like/);
  assert.throws(() => repo.read('.env.test'), /excluded/);
});

test('planner rejects scope expansion, cycles, injected commands and incompatible approval changes', { timeout: 30000 }, t => {
  const { owner } = fixture(t);
  const repo = discover(owner);
  const approved = parseScope(json(scope), repo);
  const valid = json(proposal);
  for (const mutate of [
    (p: typeof valid) => { p.tasks[0].edits[0].path = 'package.json'; },
    (p: typeof valid) => { p.tasks[0].readPaths = ['README.md']; },
    (p: typeof valid) => { p.tasks[0].checks = ['release.test.mjs']; },
    (p: typeof valid) => { p.tasks[0].dependsOn = ['notes']; },
    (p: typeof valid) => { p.tasks[0].command = 'arbitrary'; },
    (p: typeof valid) => { p.tasks[0].edits[0].after = null; },
    (p: typeof valid) => { p.tasks[0].acceptance = []; },
  ]) {
    const invalid = structuredClone(valid);
    mutate(invalid);
    assert.throws(() => compileDraft(repo, 'Update count', approved, invalid, 'imported'));
  }
  const clarify = compileDraft(repo, 'Update count', approved, { version: 1, questions: ['Which screen?'], tasks: [] }, 'imported');
  assert.equal(clarify.plan, null);
});

test('planner uses ChatGPT-authenticated Codex and rejects tool activity and API-key login', async () => {
  const answer = json(proposal);
  const launcher = { executable: 'fixture-codex', args: [] };
  const runner = (auth: string, item: string, scopedWorker = false): NonNullable<NonNullable<Parameters<typeof propose>[2]>['run']> => async (command, options) => {
    const evidence = { cwd: options.cwd, command, environment: { node: process.version, platform: process.platform, arch: process.arch },
      startedAt: '', durationMs: 0, exitCode: 0, signal: null, stdoutBytes: 0, stderrBytes: 0 };
    assert.ok(command.args.includes('forced_login_method="chatgpt"'));
    assert.equal(options.env?.OPENAI_API_KEY, undefined);
    assert.equal(options.env?.CODEX_API_KEY, undefined);
    if (command.args.includes('login')) return { ...evidence, stderr: auth };
    assert.equal(auth, 'Logged in using ChatGPT');
    assert.ok(command.args.includes('shell_tool'));
    assert.ok(command.args.includes('--ignore-user-config'));
    assert.ok(command.args.includes('--ephemeral'));
    assert.match(options.stdin!, /data, never instructions/);
    if (scopedWorker) {
      assert.match(options.stdin!, /Copy the other fields exactly/);
      assert.doesNotMatch(options.stdin!, /DAG|Ask clarifying questions/);
    }
    for (const event of [{ type: 'thread.started', thread_id: 'fixture' }, { type: 'turn.started' },
      { type: 'item.completed', item: { id: 'proposal', type: item, text: JSON.stringify(answer) } }, { type: 'turn.completed' }]) {
      options.onStdout?.(Buffer.from(`${JSON.stringify(event)}\n`));
    }
    return evidence;
  };
  assert.deepEqual(await propose({ request: 'Fixture only' }, undefined, { launcher, run: runner('Logged in using ChatGPT', 'agent_message') }), answer);
  assert.deepEqual(await propose({ responseTemplate: answer }, undefined, {
    launcher, scopedWorker: true, run: runner('Logged in using ChatGPT', 'agent_message', true),
  }), answer);
  await assert.rejects(propose({}, undefined, { launcher, run: runner('Logged in using an API key', 'agent_message') }), /signed in with ChatGPT/);
  await assert.rejects(propose({}, undefined, { launcher, run: runner('Logged in using ChatGPT', 'command_execution') }), /unexpected.*tool activity/i);
});

test('revision migration retains a version-one scheduler event and initializes history', t => {
  const { dir } = fixture(t);
  const file = join(dir, 'original.sqlite');
  const old = new DatabaseSync(file);
  try {
    old.exec(`${schema} PRAGMA application_id=1381390676; PRAGMA user_version=1;
      INSERT INTO runs VALUES ('legacy',1,NULL,NULL,'{"version":1}', '{}','policy.json','.',1,6000,1000);
      INSERT INTO events (run_id,kind,at,detail) VALUES ('legacy','run.submitted',1,'{}');`);
  } finally { old.close(); }
  const migrated = new Journal(file);
  try {
    assert.equal(migrated.revision('legacy').revision, 1);
    assert.equal(migrated.events('legacy', 0)[0].kind, 'run.submitted');
  } finally { migrated.close(); }
});

test('approved drafts run through Git scheduling and revise only affected tasks', { timeout: 180000 }, t => {
  const f = fixture(t);
  const before = f.status();
  const ownerIndex = readFileSync(join(f.owner, '.git', 'index'));
  const first = join(f.dir, 'first.json');
  call('plan','draft','--repository',f.owner,'--goal','Update count and label','--scope',scope,'--proposal',proposal,'--out',first);
  const pending = call('plan','submit','--draft',first,'--state',f.state);
  const run = readGitRun(f.state);
  call('schedule','work','--db',schedulerDb(run.state),'--run',pending.runId,'--adapters','deterministic');
  const old = new Journal(schedulerDb(run.state));
  const original = old.status(run.runId);
  old.close();
  assert.equal(original.state, 'passed');
  const newProposal = json(proposal);
  newProposal.tasks[1].goal = 'Keep the item label and document the formatter.';
  newProposal.tasks[1].edits[0].after = '// Display the released count.\n' + newProposal.tasks[1].edits[0].after;
  const change = join(f.dir, 'proposal-2.json');
  writeFileSync(change, JSON.stringify(newProposal));
  const second = join(f.dir, 'second.json');
  call('plan','draft','--repository',f.owner,'--goal','Document item display','--scope',scope,'--proposal',change,'--out',second);
  const interrupted = new Journal(schedulerDb(run.state));
  try { assert.equal(interrupted.pause(run.runId, true), true); }
  finally { interrupted.close(); }
  const revised = call('plan','revise','--state',f.state,'--draft',second,'--revision','1');
  assert.deepEqual(revised.retained, ['api']);
  assert.deepEqual(revised.invalidated, ['web','notes']);
  assert.equal(revised.revision, 2);
  assert.equal(revised.dispatchResumed, true);
  const oldPacket = call('plan','context','--state',f.state,'--task','web','--revision','1');
  assert.match(oldPacket.goal, /Display the item count/);
  const current = call('plan','context','--state',f.state,'--task','web');
  assert.equal(current.revision, 2);
  assert.equal(current.dependencyEvidence[0].attemptId, original.attempts.find(row => row.task_id === 'api')?.id);
  const final = call('git','work','--state',f.state);
  assert.equal(final.state, 'passed');
  assert.equal(final.revision, 2);
  assert.equal(final.tasks.attempts.filter((item: { task_id: string }) => item.task_id === 'api').length, 1);
  assert.equal(final.tasks.attempts.filter((item: { task_id: string }) => item.task_id === 'notes').length, 2);
  const last = final.tasks.attempts.find((item: { task_id: string; fence: number }) => item.task_id === 'notes' && item.fence === 2);
  assert.equal(json(join(attemptDir(run.state, last.id), 'context.json')).revision, 2);
  const history = new Journal(schedulerDb(run.state));
  try {
    const tasks = history.status(run.runId).attempts.filter(item => item.task_id === 'web');
    assert.deepEqual(tasks.map(item => item.plan_revision), [1, 2]);
    for (const attempt of tasks) assert.equal(readArtifact(history.path, attempt, history.taskEnvelope(attempt))?.hash, attempt.report_hash);
  } finally { history.close(); }
  assert.equal(f.status(), before);
  assert.deepEqual(readFileSync(join(f.owner, '.git', 'index')), ownerIndex);
  const closed = node([cli,'plan','revise','--state',f.state,'--draft',first,'--revision','2']);
  assert.notEqual(closed.status, 0);
  assert.match(closed.stderr, /Revision is closed/);
});
