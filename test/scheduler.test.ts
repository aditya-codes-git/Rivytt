import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import type { TestContext } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { runAttempt } from '../src/attempt.ts';
import { parsePolicy } from '../src/contract.ts';
import { artifactPath, writeArtifact } from '../src/scheduler/artifacts.ts';
import { Journal } from '../src/scheduler/journal.ts';
import type { Lease } from '../src/scheduler/journal.ts';
import { parsePlan } from '../src/scheduler/plan.ts';
import { recover } from '../src/scheduler/work.ts';

const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const helper = fileURLToPath(new URL('./scheduler-fixture.ts', import.meta.url));
const verifier = 'setTimeout(()=>process.stdout.write("independent"), 450)';
const cleanups = new WeakMap<TestContext, (() => void | Promise<void>)[]>();

function cleanup(t: TestContext, action: () => void | Promise<void>) {
  let stack = cleanups.get(t);
  if (!stack) {
    stack = [];
    const actions = stack;
    cleanups.set(t, stack);
    t.after(async () => { for (const close of actions.reverse()) await close(); });
  }
  stack.push(action);
}

function fixture(t: TestContext, extras: Record<string, unknown> = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'rivytt-m2-test-'));
  cleanup(t, () => rmSync(directory, { recursive: true, force: true, maxRetries: 5 }));
  const database = join(directory, 'scheduler.sqlite');
  const policyFile = join(directory, 'policy.json');
  const rawPolicy = { version: 1, workspace: '.', maxTimeoutMs: 12_000, maxOutputBytes: 32768, commands: {},
    checks: { verify: { command: { executable: 'node', args: ['-e', verifier] }, stdoutEquals: 'independent' },
      fails: { command: { executable: 'node', args: ['-e', 'process.exitCode = 9'] } } }, ...extras };
  writeFileSync(policyFile, JSON.stringify(rawPolicy));
  return { directory, database, policyFile, rawPolicy, policy: parsePolicy(rawPolicy, policyFile) };
}

function entry(id: string, dependsOn: string[] = [], resources: string[] = [], scenario = 'success', maxRetries = 0) {
  return { dependsOn, resources, maxRetries, task: {
    version: 1, id, goal: `Execute fixture ${id}`, readPaths: [], writePaths: [], requiredCapabilities: ['fixture'],
    timeoutMs: 9000, checks: ['verify'], input: { adapter: 'fake', scenario },
  } };
}

function graph(tasks: unknown[], options: Record<string, unknown> = {}) {
  return { version: 1, maxParallel: 2, leaseMs: 5000, retryBaseMs: 60, tasks, ...options };
}

function store(t: TestContext, fixtureInfo: ReturnType<typeof fixture>, clock?: () => number) {
  const journal = new Journal(fixtureInfo.database, clock);
  cleanup(t, () => journal.close());
  const submit = (data: unknown) => journal.submit(parsePlan(data, fixtureInfo.policy), fixtureInfo.rawPolicy,
    fixtureInfo.policyFile, fixtureInfo.policy.workspace);
  return { journal, submit };
}

function child(t: TestContext, path: string, args: string[]) {
  const processHandle = spawn(process.execPath, [path, ...args], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  processHandle.stdout.setEncoding('utf8').on('data', chunk => stdout += chunk);
  processHandle.stderr.setEncoding('utf8').on('data', chunk => stderr += chunk);
  const done = new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve, reject) => {
    processHandle.once('error', reject);
    processHandle.once('close', code => resolve({ code, stdout, stderr }));
  });
  cleanup(t, async () => {
    if (processHandle.exitCode === null && processHandle.signalCode === null) processHandle.kill('SIGKILL');
    await done;
  });
  return { processHandle, done, stdout: () => stdout };
}

function worker(t: TestContext, database: string, runId: string, adapters = 'fake') {
  return child(t, cli, ['schedule', 'work', '--db', database, '--run', runId, '--adapters', adapters]);
}

async function waitFor<T>(read: () => T | undefined | false, label: string) {
  for (let index = 0; index < 300; index++) {
    const value = read();
    if (value) return value;
    await delay(30);
  }
  assert.fail(`Timed out waiting for ${label}`);
}

test('plan validation rejects cycles, missing edges and duplicate nodes before creating a run', t => {
  const f = fixture(t);
  for (const tasks of [[entry('a', ['b']), entry('b', ['a'])], [entry('a', ['missing'])], [entry('a'), entry('a')]]) {
    const plan = join(f.directory, 'plan.json');
    writeFileSync(plan, JSON.stringify(graph(tasks)));
    const result = spawnSync(process.execPath, [cli, 'schedule', 'submit', '--db', f.database,
      '--policy', f.policyFile, '--plan', plan], { encoding: 'utf8', timeout: 5000 });
    assert.equal(result.status, 2, result.stderr);
    assert.equal(existsSync(f.database), false);
  }
});

test('scheduler leaves an unrelated SQLite database untouched', t => {
  const f = fixture(t);
  const foreign = new DatabaseSync(f.database);
  try {
    foreign.exec("CREATE TABLE unrelated (text TEXT); INSERT INTO unrelated VALUES ('keep')");
    assert.throws(() => new Journal(f.database), /does not belong to Rivytt/);
    assert.equal(foreign.prepare('SELECT text FROM unrelated').get()?.text, 'keep');
    assert.equal(foreign.prepare('PRAGMA user_version').get()?.user_version, 0);
    assert.equal(foreign.prepare('PRAGMA journal_mode').get()?.journal_mode, 'delete');
  } finally { foreign.close(); }
});

test('launch grace survives restart and does not extend the running-worker lease', t => {
  const f = fixture(t);
  let now = 100_000;
  const { journal, submit } = store(t, f, () => now);
  assert.throws(() => submit(graph([entry('task')], { launchLeaseMs: 60_001 })), /launchLeaseMs/);
  const run = submit(graph([entry('task')], { leaseMs: 1000, launchLeaseMs: 8000 }));
  const lease = journal.claim(run, ['fake'])!;
  assert.equal(journal.status(run).attempts[0].expires_at, now + 8000);
  now += 3000;
  const restarted = new Journal(f.database, () => now);
  try {
    restarted.expire();
    assert.equal(restarted.attach(lease, process.pid)?.leaseMs, 1000);
    assert.equal(restarted.status(run).attempts[0].expires_at, now + 1000);
    now += 1001;
    restarted.expire();
    assert.equal(restarted.status(run).attempts[0].phase, 'quarantined');
    assert.equal(restarted.heartbeat(lease), 'stale');
  } finally { restarted.close(); }
});

test('concurrent scheduler processes take one transactional lease for an eligible slot', { timeout: 20_000 }, async t => {
  const f = fixture(t);
  const { journal, submit } = store(t, f);
  const runId = submit(graph([entry('first'), entry('second')], { maxParallel: 1 }));
  const results = await Promise.all(Array.from({ length: 4 }, () => child(t, helper, ['claim', f.database, runId]).done));
  for (const result of results) assert.equal(result.code, 0, result.stderr);
  assert.equal(results.map(result => JSON.parse(result.stdout)).filter(Boolean).length, 1);
  assert.equal(journal.status(runId).attempts.length, 1);
  assert.equal(journal.events(runId, 0).filter(event => event.kind === 'attempt.leased').length, 1);
  journal.cancel(runId);
});

test('independent work overlaps, verified dependencies gate fan-in, and events replay from a cursor', { timeout: 25_000 }, async t => {
  const f = fixture(t);
  const { journal, submit } = store(t, f);
  const id = submit(graph([entry('a'), entry('b'), entry('join', ['a', 'b'])]));
  const results = await Promise.all([worker(t, f.database, id).done, worker(t, f.database, id).done]);
  for (const result of results) assert.equal(result.code, 0, result.stderr || result.stdout);
  const status = journal.status(id);
  assert.equal(status.state, 'passed');
  assert.equal(status.attempts.length, 3);
  const events = journal.events(id, 0);
  const sequences = (kind: string, ids: string[]) => events.filter(event => event.kind === kind && ids.includes(event.task_id!)).map(event => event.sequence);
  assert.equal(sequences('attempt.started', ['a', 'b']).length, 2);
  assert.ok(Math.max(...sequences('attempt.started', ['a', 'b'])) < Math.min(...sequences('task.passed', ['a', 'b'])));
  assert.ok(sequences('attempt.started', ['join'])[0] > Math.max(...sequences('task.passed', ['a', 'b'])));
  const cursor = events[4].sequence;
  assert.deepEqual(journal.events(id, cursor), events.slice(5));
});

test('coordinator loss during an active attempt preserves its evidence and avoids duplicate work', { timeout: 30_000 }, async t => {
  const f = fixture(t, { checks: { verify: { command: { executable: 'node', args: ['-e',
    'setTimeout(()=>process.stdout.write("independent"), 1600)'] }, stdoutEquals: 'independent' } } });
  const { journal, submit } = store(t, f);
  const id = submit(graph([entry('left'), entry('dependent', ['left'])], { maxParallel: 1 }));
  const coordinator = worker(t, f.database, id);
  const started = await waitFor(() => journal.status(id).attempts.find(attempt => attempt.phase === 'running'), 'running executor');
  assert.equal(coordinator.processHandle.kill('SIGKILL'), true);
  assert.notEqual((await coordinator.done).code, 0);
  assert.equal(journal.status(id).attempts[0].id, started.id);
  const restart = await worker(t, f.database, id).done;
  assert.equal(restart.code, 0, restart.stderr || restart.stdout);
  const view = journal.status(id);
  assert.deepEqual(view.attempts.map(attempt => [attempt.task_id, attempt.fence]), [['left', 1], ['dependent', 1]]);
  assert.equal(view.attempts[0].id, started.id);
  assert.ok(existsSync(artifactPath(f.database, started.id)));
  assert.equal(journal.events(id, 0).filter(event => event.kind === 'task.passed').length, 2);
});

test('killing a launcher before execution allows a bounded retry with a newer fence', { timeout: 25_000 }, async t => {
  const f = fixture(t);
  const { journal, submit } = store(t, f);
  const id = submit(graph([entry('first', [], [], 'success', 1)], { leaseMs: 1800 }));
  const launcher = child(t, helper, ['lease-only', f.database, id]);
  const first = JSON.parse(await waitFor(() => launcher.stdout().includes('\n') && launcher.stdout(), 'claimed launch')) as Lease;
  assert.equal(launcher.processHandle.kill('SIGKILL'), true);
  await launcher.done;
  const result = await worker(t, f.database, id).done;
  assert.equal(result.code, 0, result.stderr || result.stdout);
  const attempts = journal.status(id).attempts;
  assert.equal(attempts[0].id, first.id);
  assert.deepEqual(attempts.map(attempt => [attempt.fence, attempt.phase]), [[1, 'expired'], [2, 'finished']]);
  assert.equal(journal.attach(first, 123), undefined);
  assert.equal(journal.heartbeat(first), 'stale');
});

test('an executor killed after publishing its artifact is reconciled once from disk', { timeout: 25_000 }, async t => {
  const f = fixture(t);
  const { journal, submit } = store(t, f);
  const id = submit(graph([entry('a')], { leaseMs: 15_000 }));
  const executor = child(t, helper, ['artifact-only', f.database, id]);
  const claim = JSON.parse(await waitFor(() => executor.stdout().includes('\n') && executor.stdout(), 'published artifact')) as Lease;
  assert.equal(journal.status(id).attempts[0].phase, 'running');
  assert.equal(executor.processHandle.kill('SIGKILL'), true);
  await executor.done;
  for (let restart = 0; restart < 2; restart++) {
    const result = await worker(t, f.database, id).done;
    assert.equal(result.code, 0, result.stderr || result.stdout);
  }
  const view = journal.status(id);
  assert.equal(view.attempts.length, 1);
  assert.equal(view.attempts[0].id, claim.id);
  assert.ok(view.attempts[0].report_hash);
  const events = journal.events(id, 0);
  assert.equal(events.filter(event => event.kind === 'attempt.reported').length, 1);
  assert.equal(events.filter(event => event.kind === 'task.passed').length, 1);
});

test('SQLite rolls back a killed uncommitted state and event together', { timeout: 20_000 }, async t => {
  const f = fixture(t);
  const { journal, submit } = store(t, f);
  const id = submit(graph([entry('txn')]));
  const broken = child(t, helper, ['uncommitted', f.database, id]);
  await waitFor(() => broken.stdout().includes('uncommitted'), 'uncommitted write');
  assert.equal(journal.status(id).tasks[0].state, 'pending');
  assert.equal(broken.processHandle.kill('SIGKILL'), true);
  await broken.done;
  assert.equal(journal.status(id).tasks[0].state, 'pending');
  assert.deepEqual(journal.events(id, 0).map(event => event.kind), ['run.submitted']);
  const result = await worker(t, f.database, id).done;
  assert.equal(result.code, 0, result.stderr || result.stdout);
});

test('a sealed report survives lease time and duplicate delivery without changing the accepted result', async t => {
  const f = fixture(t);
  let now = 24000;
  const { journal, submit } = store(t, f, () => now);
  const id = submit(graph([entry('a')]));
  const lease = journal.claim(id, ['fake'])!;
  const { task } = journal.attach(lease, process.pid)!;
  const report = await runAttempt(task, f.policy, new AbortController().signal, undefined, lease.id);
  const receipt = writeArtifact(f.database, lease, task, report);
  assert.throws(() => writeArtifact(f.database, lease, task, report), /already published/);
  assert.equal(journal.seal(lease, receipt), 'sealed');
  assert.equal(journal.seal(lease, receipt), 'duplicate');
  assert.equal(journal.seal(lease, { ...receipt, hash: 'a'.repeat(64) }), 'stale');
  now += 60_000;
  recover(journal);
  assert.equal(journal.status(id).state, 'passed');
  assert.equal(journal.seal(lease, receipt), 'duplicate');
  assert.equal(journal.finalize(lease, receipt.hash), false);
  assert.equal(journal.events(id, 0).filter(event => event.kind === 'task.passed').length, 1);
});

test('an expired worker result is fenced and its shared resource stays quarantined', async t => {
  const f = fixture(t);
  let now = 24000;
  const { journal, submit } = store(t, f, () => now);
  const first = submit(graph([entry('first', [], ['db-test'], 'success', 2)]));
  const second = submit(graph([entry('shared', [], ['db-test']), entry('independent', [], ['separate'])]));
  const lease = journal.claim(first, ['fake'])!;
  const { task } = journal.attach(lease, process.pid)!;
  const other = journal.claim(second, ['fake'])!;
  assert.equal(journal.status(second).attempts[0].task_id, 'independent');
  assert.equal(journal.claim(second, ['fake']), undefined);
  now += 4000;
  assert.equal(journal.heartbeat(lease), 'active');
  now += 1500;
  assert.equal(journal.heartbeat(lease), 'active');
  now += 5000;
  const lateReport = await runAttempt(task, f.policy, new AbortController().signal, undefined, lease.id);
  const receipt = writeArtifact(f.database, lease, task, lateReport);
  assert.equal(journal.seal(lease, receipt), 'stale');
  recover(journal);
  assert.equal(journal.status(first).tasks[0].reason, 'worker_lost_unconfirmed');
  assert.equal(journal.status(first).attempts[0].phase, 'quarantined');
  assert.equal(journal.claim(first, ['fake']), undefined);
  assert.ok(existsSync(artifactPath(f.database, lease.id)));
  assert.equal(journal.status(second).attempts[0].id, other.id);
  assert.equal(journal.claim(second, ['fake']), undefined);
  assert.deepEqual(journal.readyTasks(second, 'any').map(task => task.id), ['shared']);
  assert.equal(journal.readyTasks(second, 'available').length, 0);
  assert.equal(journal.readyTasks(second, 'recoverable').length, 0);
});

test('another run waits for a confirmed completion to release a named resource', { timeout: 15_000 }, async t => {
  const f = fixture(t);
  const { journal, submit } = store(t, f);
  const first = submit(graph([entry('one', [], ['port-9301'])]));
  const second = submit(graph([entry('two', [], ['port-9301'])]));
  const lease = journal.claim(first, ['fake'])!;
  const { task } = journal.attach(lease, process.pid)!;
  assert.equal(journal.claim(second, ['fake']), undefined);
  const waiting = worker(t, f.database, second);
  const report = await runAttempt(task, f.policy, new AbortController().signal, undefined, lease.id);
  assert.equal(journal.status(second).attempts.length, 0);
  assert.equal(waiting.processHandle.exitCode, null);
  const receipt = writeArtifact(f.database, lease, task, report);
  assert.ok(['sealed', 'duplicate'].includes(journal.seal(lease, receipt)));
  recover(journal);
  assert.equal(journal.status(first).state, 'passed');
  const result = await waiting.done;
  assert.equal(result.code, 0, result.stderr || result.stdout);
  assert.equal(journal.status(second).state, 'passed');
});

test('a report changed after sealing cannot satisfy a dependency', async t => {
  const f = fixture(t);
  const { journal, submit } = store(t, f);
  const id = submit(graph([entry('a'), entry('b', ['a'])]));
  const lease = journal.claim(id, ['fake'])!;
  const { task } = journal.attach(lease, process.pid)!;
  const report = await runAttempt(task, f.policy, new AbortController().signal, undefined, lease.id);
  const receipt = writeArtifact(f.database, lease, task, report);
  assert.equal(journal.seal(lease, receipt), 'sealed');
  const path = artifactPath(f.database, lease.id);
  writeFileSync(path, `${readFileSync(path, 'utf8')} `);
  recover(journal);
  recover(journal);
  assert.equal(journal.status(id).attempts.length, 1);
  assert.equal(journal.status(id).tasks[0].reason, 'artifact_integrity_failed');
  assert.equal(journal.status(id).tasks[1].state, 'pending');
  assert.equal(journal.claim(id, ['fake']), undefined);
});

test('bounded retries back off, skip dependent failures and preserve independent success', { timeout: 25_000 }, async t => {
  const f = fixture(t);
  const { journal, submit } = store(t, f);
  const id = submit(graph([entry('bad', [], [], 'malformed', 2), entry('child', ['bad']), entry('independent')]));
  const result = await worker(t, f.database, id).done;
  assert.equal(result.code, 1, result.stderr || result.stdout);
  const status = journal.status(id);
  assert.deepEqual(status.tasks.map(task => [task.id, task.state]), [['bad','failed'], ['child','skipped'], ['independent','passed']]);
  const attempts = status.attempts.filter(attempt => attempt.task_id === 'bad');
  assert.deepEqual(attempts.map(attempt => attempt.fence), [1, 2, 3]);
  assert.ok(attempts.every(attempt => attempt.report_hash && attempt.reason === 'invalid_worker_result'));
  const events = journal.events(id, 0).filter(event => event.kind === 'task.retry_wait');
  assert.deepEqual(events.map(event => (event.detail as { dueAt: number }).dueAt - event.at), [60, 120]);
});

test('durable pause and zero eligible workers preserve the plan until it can run', { timeout: 20_000 }, async t => {
  const f = fixture(t);
  const { journal, submit } = store(t, f);
  const id = submit(graph([entry('a'), entry('b', ['a'])], { maxParallel: 1 }));
  assert.equal(journal.pause(id), true);
  const paused = await worker(t, f.database, id).done;
  assert.equal(paused.code, 3);
  assert.equal(JSON.parse(paused.stdout).state, 'paused');
  assert.equal(journal.status(id).attempts.length, 0);
  assert.equal(journal.resume(id), 0);
  const noWorkers = await worker(t, f.database, id, 'none').done;
  assert.equal(noWorkers.code, 3);
  assert.equal(JSON.parse(noWorkers.stdout).dispatchBlocked, 'no_eligible_worker');
  assert.equal(journal.status(id).attempts.length, 0);
  const resumed = await worker(t, f.database, id).done;
  assert.equal(resumed.code, 0, resumed.stderr || resumed.stdout);
  assert.equal(journal.status(id).attempts.length, 2);
});

test('durable cancellation fences a claim before spawn and retains accepted work', async t => {
  const f = fixture(t);
  const { journal, submit } = store(t, f);
  const id = submit(graph([entry('a'), entry('b', ['a']), entry('c', ['b'])]));
  const first = journal.claim(id, ['fake'])!;
  const { task } = journal.attach(first, process.pid)!;
  const report = await runAttempt(task, f.policy, new AbortController().signal, undefined, first.id);
  const receipt = writeArtifact(f.database, first, task, report);
  journal.seal(first, receipt);
  recover(journal);
  const second = journal.claim(id, ['fake'])!;
  assert.equal(journal.cancel(id), true);
  assert.equal(journal.cancel(id), false);
  assert.equal(journal.attach(second, process.pid), undefined);
  assert.equal(journal.seal(second, receipt), 'stale');
  assert.equal(journal.status(id).state, 'cancelled');
  assert.deepEqual(journal.status(id).tasks.map(task => task.state), ['passed', 'cancelled', 'cancelled']);
  assert.ok(existsSync(artifactPath(f.database, first.id)));
});

test('a success delivered after cancellation cannot satisfy a task or dependency', async t => {
  const f = fixture(t);
  const { journal, submit } = store(t, f);
  const id = submit(graph([entry('a'), entry('b', ['a'])]));
  const lease = journal.claim(id, ['fake'])!;
  const { task } = journal.attach(lease, process.pid)!;
  const report = await runAttempt(task, f.policy, new AbortController().signal, undefined, lease.id);
  assert.equal(report.status, 'passed');
  assert.equal(journal.cancel(id), true);
  assert.equal(journal.heartbeat(lease), 'cancel');
  assert.equal(journal.seal(lease, writeArtifact(f.database, lease, task, report)), 'sealed');
  recover(journal);
  assert.deepEqual(journal.status(id).tasks.map(task => task.state), ['cancelled','cancelled']);
  assert.equal(journal.status(id).attempts[0].reason, 'cancelled_before_report');
  assert.equal(journal.events(id, 0).filter(event => event.kind === 'task.passed').length, 0);
});

test('resumed execution uses the persisted policy and supplies stable command identifiers', { timeout: 20_000 }, async t => {
  const f = fixture(t, { checks: { verify: { command: { executable: 'node', args: ['-e',
    `const assert = require('node:assert/strict');
assert.equal(process.env.RIVYTT_SCHEDULE_TASK_ID, 'a');
assert.equal(process.env.RIVYTT_SCHEDULE_FENCE, '1');
assert.match(process.env.RIVYTT_SCHEDULE_ATTEMPT_ID, /^[0-9a-f-]{36}$/);
process.stdout.write(process.env.RIVYTT_SCHEDULE_RUN_ID);`] } } } });
  const { journal, submit } = store(t, f);
  const id = submit(graph([entry('a')]));
  writeFileSync(f.policyFile, '{}');
  const result = await worker(t, f.database, id).done;
  const attempt = journal.status(id).attempts[0];
  assert.ok(attempt, result.stderr || result.stdout);
  const artifact = JSON.parse(readFileSync(artifactPath(f.database, attempt.id), 'utf8'));
  assert.equal(result.code, 0, artifact.report.checks[0].process?.stderr || result.stderr || result.stdout);
  assert.equal(artifact.report.checks[0].process.stdout, id);
});

test('provider capacity blocks only affected work and resumes explicitly from durable state', { timeout: 25_000 }, async t => {
  const f = fixture(t, { codex: { nodeEntry: './provider.mjs' } });
  writeFileSync(join(f.directory, 'provider.mjs'), `import { existsSync } from 'node:fs';
if (process.argv.includes('login')) {
  console.error('Logged in using ChatGPT');
  process.exit(0);
}
const event = (type, detail = {}) => console.log(JSON.stringify({ type, ...detail }));
if (!existsSync(new URL('./available.txt', import.meta.url))) {
  event('turn.failed', { error: { message: 'You have hit your usage limit.' } });
  process.exitCode = 1;
} else {
  event('thread.started', { thread_id: 'fixture' });
  event('turn.started');
  event('item.completed', { item: { id: 'fixture', type: 'agent_message', text: JSON.stringify({ version: 1, value: 'ok' }) } });
  event('turn.completed');
}`);
  const { journal, submit } = store(t, f);
  const cloud = entry('remote');
  const id = submit(graph([{ ...cloud, task: { ...cloud.task, requiredCapabilities: ['reasoning'],
    input: { adapter: 'codex', expectedValue: 'ok' } } }, entry('local'), entry('join', ['remote', 'local'])]));
  const blocked = await worker(t, f.database, id, 'fake,codex').done;
  assert.equal(blocked.code, 3, blocked.stderr || blocked.stdout);
  assert.deepEqual(journal.status(id).tasks.map(task => [task.state, task.reason]),
    [['blocked', 'blocked_capacity'], ['passed', null], ['pending', null]]);
  writeFileSync(join(f.directory, 'available.txt'), 'available');
  assert.equal(journal.resume(id), 1);
  const resumed = await worker(t, f.database, id, 'fake,codex').done;
  assert.equal(resumed.code, 0, resumed.stderr || resumed.stdout);
  const status = journal.status(id);
  assert.deepEqual(status.tasks.map(task => task.fence), [2, 1, 1]);
  assert.equal(status.tasks[0].failures, 0);
});

test('authorized Windows scheduler cancels the worker tree and retains cancellation evidence',
  { timeout: 25_000, skip: process.platform !== 'win32' || process.env.RIVYTT_M2_HOST !== '1' }, async t => {
    const f = fixture(t);
    const { journal, submit } = store(t, f);
    const id = submit(graph([entry('cancel-me', [], [], 'hanging'), entry('dependent', ['cancel-me'])]));
    const coordinator = worker(t, f.database, id);
    await waitFor(() => journal.status(id).attempts.find(attempt => attempt.phase === 'running'), 'worker start');
    await delay(1600);
    assert.equal(journal.cancel(id), true);
    const result = await coordinator.done;
    assert.equal(result.code, 130, result.stderr || result.stdout);
    const status = journal.status(id);
    const artifact = readFileSync(artifactPath(f.database, status.attempts[0].id), 'utf8');
    const verified = JSON.parse(artifact).report.worker.process;
    assert.equal(verified.terminationConfirmed, true);
    const pids = JSON.parse(verified.stdout);
    for (const pid of [pids.parent, pids.descendant]) assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
    assert.deepEqual(status.tasks.map(task => task.state), ['cancelled', 'cancelled']);
    const evidence = fileURLToPath(new URL('../.m2/', import.meta.url));
    mkdirSync(evidence, { recursive: true });
    const run = mkdtempSync(join(evidence, 'host-cancel-'));
    writeFileSync(join(run, 'artifact.json'), artifact);
    writeFileSync(join(run, 'events.json'), JSON.stringify(journal.events(id, 0), null, 2));
    t.diagnostic(`Windows cancellation evidence: ${run}`);
  });
