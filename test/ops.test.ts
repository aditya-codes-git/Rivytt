import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parsePolicy, parseTask, readJson } from '../src/contract.ts';
import { Journal } from '../src/scheduler/journal.ts';
import { parsePlan } from '../src/scheduler/plan.ts';

const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const policy = fileURLToPath(new URL('../fixtures/m1/policy.json', import.meta.url));
const planFile = fileURLToPath(new URL('../fixtures/m1/schedule.json', import.meta.url));

function directory(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'rivytt-m7-'));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 6 }));
  return root;
}

function call(args: string[], expected = 0, env?: NodeJS.ProcessEnv) {
  const result = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', timeout: 90_000, windowsHide: true, env });
  assert.equal(result.status, expected, result.stderr || result.stdout || String(result.error));
  return result;
}

const json = (args: string[], code = 0) => JSON.parse(call(args, code).stdout);

test('read-only local policy blocks undeclared access, network, writes and child processes and drops credential env', t => {
  const root = directory(t);
  const policyFile = join(root, 'policy.json');
  const taskFile = join(root, 'task.json');
  const approved = join(root, 'approved.txt');
  const secret = join(root, '.env');
  writeFileSync(approved, 'allowed');
  writeFileSync(secret, 'private fixture');
  const source = [
    "const assert = require('node:assert/strict');",
    "const { readFileSync, writeFileSync } = require('node:fs');",
    "assert.equal(readFileSync('./approved.txt', 'utf8'), 'allowed');",
    "assert.throws(() => readFileSync('./.env'), { code: 'ERR_ACCESS_DENIED' });",
    "assert.throws(() => writeFileSync('./approved.txt', 'replaced'), { code: 'ERR_ACCESS_DENIED' });",
    "assert.throws(() => require('node:child_process').spawnSync(process.execPath), { code: 'ERR_ACCESS_DENIED' });",
    "assert.equal(process.permission.has('net'), false);",
    "assert.equal(process.env.OPENAI_API_KEY, undefined);",
    "assert.equal(process.env.RIVYTT_M7_PRIVATE, undefined);",
    "console.log(['ghp', 'abcdefghijklmnopqrstuvwx'].join('_'));",
  ].join('\n');
  const policyData = { version: 1, workspace: '.', sandbox: 'node-read-only', maxTimeoutMs: 10000, maxOutputBytes: 8192,
    commands: { run: { executable: 'node', args: ['-e', source] } },
    checks: { verify: { command: { executable: 'node', args: ['-e', 'console.log("ok")'] }, stdoutEquals: 'ok' } } };
  const task = { version: 1, id: 'proof', goal: 'Check the approved fixture', readPaths: ['approved.txt'], writePaths: [],
    requiredCapabilities: ['command'], timeoutMs: 10000, checks: ['verify'], input: { adapter: 'deterministic', command: 'run' } };
  writeFileSync(policyFile, JSON.stringify(policyData));
  writeFileSync(taskFile, JSON.stringify(task));
  const args = ['run', '--policy', policyFile, '--task', taskFile];
  const outcome = call(args, 0, { ...process.env, OPENAI_API_KEY: 'fixture', RIVYTT_M7_PRIVATE: 'fixture' });
  const report = JSON.parse(outcome.stdout);
  assert.equal(report.worker.process.stdout.trim(), '[redacted]');
  assert.equal(report.status, 'passed');
  assert.equal(readFileSync(approved, 'utf8'), 'allowed');
  writeFileSync(taskFile, JSON.stringify({ ...task, readPaths: ['.env'] }));
  assert.match(call(args, 2).stderr, /Sensitive read path/);
  writeFileSync(taskFile, JSON.stringify({ ...task, input: { adapter: 'deterministic', command: 'unapproved' } }));
  assert.match(call(args, 2).stderr, /Command is not in policy/);
  writeFileSync(taskFile, JSON.stringify(task));
  policyData.commands.run.args.unshift('--allow-net');
  writeFileSync(policyFile, JSON.stringify(policyData));
  assert.match(call(args, 2).stderr, /requires a script or eval/);
});

test('tool requests in Codex output are rejected while the launcher keeps its ChatGPT-only boundary', t => {
  const root = directory(t);
  const launcher = join(root, 'codex.mjs');
  const policyFile = join(root, 'policy.json');
  const taskFile = join(root, 'task.json');
  writeFileSync(launcher, [
    "import assert from 'node:assert/strict';",
    "const args = process.argv.slice(2);",
    'assert.ok(args.includes(\'forced_login_method="chatgpt"\'));',
    'assert.equal(process.env.OPENAI_API_KEY, undefined);',
    "if (args.includes('login')) { console.log('Logged in using ChatGPT'); process.exit(0); }",
    "assert.ok(args.includes('shell_tool'));",
    "for (const e of [{type:'thread.started'}, {type:'turn.started'}, {type:'item.started',item:{id:'x',type:'command_execution'}}]) console.log(JSON.stringify(e));",
    "setInterval(() => {}, 1000);",
  ].join('\n'));
  writeFileSync(policyFile, JSON.stringify({ version: 1, workspace: '.', maxTimeoutMs: 10000, maxOutputBytes: 8192,
    commands: {}, checks: { verify: { command: { executable: 'node', args: ['-e', 'process.exit(0)'] } } }, codex: { nodeEntry: launcher } }));
  writeFileSync(taskFile, JSON.stringify({ version: 1, id: 'proof', goal: 'Return the expected synthetic value', readPaths: [], writePaths: [],
    requiredCapabilities: ['reasoning'], timeoutMs: 10000, checks: ['verify'], input: { adapter: 'codex', expectedValue: 'ok' } }));
  // A provider tool request must fail closed whether the host confirms tree termination or quarantines it.
  const result = spawnSync(process.execPath, [cli, 'run', '--policy', policyFile, '--task', taskFile], {
    encoding: 'utf8', timeout: 20000, windowsHide: true, env: { ...process.env, OPENAI_API_KEY: 'fixture' },
  });
  assert.ok(result.status === 1 || result.status === 5, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.worker.process.stopReason, 'protocol_error');
  assert.equal(report.checks[0].status, 'not_run');
  assert.equal(report.worker.process.stdout, undefined);
});

test('scheduler restore verifies SQLite and artifacts, replays the cursor, and fences log cleanup to exact ownership', { timeout: 90000 }, t => {
  const root = directory(t);
  const db = join(root, 'jobs.sqlite');
  const archive = join(root, 'archive');
  const { runId } = json(['schedule', 'submit', '--db', db, '--policy', policy, '--plan', planFile]);
  const common = ['--db', db, '--run', runId];
  const done = json(['schedule', 'work', ...common]);
  assert.equal(done.state, 'passed');
  const before = json(['ops', 'inspect', ...common]);
  assert.equal(before.queueDepth, 0);
  assert.equal(before.summary.firstPassVerificationRate, 1);
  assert.ok(before.attempts.every((row: { evidence: { verified: boolean } }) => row.evidence.verified));
  const attempt = done.attempts[0].id as string;
  const report = done.attempts[0].artifact as string;
  const cleanup = ['--attempt', attempt, ...common];
  const log = json(['ops', 'log-info', ...cleanup]);
  assert.match(call(['ops', 'cleanup-log', ...cleanup], 2).stderr, /approve-hash/);
  assert.match(call(['ops', 'cleanup-log', ...cleanup, '--approve-hash', '0'.repeat(64)], 2).stderr, /match the current/);
  assert.match(call(['ops', 'cleanup-log', ...common, '--attempt', root, '--approve-hash', log.hash], 2).stderr, /terminal owned attempt/);
  assert.equal(json(['ops', 'cleanup-log', ...cleanup, '--approve-hash', log.hash]).removed, true);
  assert.equal(json(['ops', 'cleanup-log', ...cleanup, '--approve-hash', log.hash]).absent, true);
  assert.ok(existsSync(report));
  const audit = json(['schedule', 'events', ...common, '--after', String(before.cursor)]).events;
  assert.deepEqual(audit.map((event: { kind: string }) => event.kind), ['log.cleanup_approved', 'log.cleanup_removed']);
  json(['ops', 'backup', '--db', db, '--to', archive]);
  json(['ops', 'verify-backup', '--from', archive]);
  assert.match(call(['ops', 'restore', '--from', archive, '--to', db], 2).stderr, /unoccupied/);
  const backupReport = join(archive, 'files', 'artifacts', attempt + '.json');
  const bytes = readFileSync(backupReport);
  renameSync(db, join(root, 'retained.sqlite'));
  renameSync(db + '.artifacts', join(root, 'retained.artifacts'));
  writeFileSync(backupReport, 'damaged backup');
  assert.match(call(['ops', 'restore', '--from', archive, '--to', db], 2).stderr, /hash mismatch/);
  assert.equal(existsSync(db), false);
  writeFileSync(backupReport, bytes);
  writeFileSync(db + '.restoring', 'fixture simulates interruption before publication');
  assert.throws(() => new Journal(db), /restoration is incomplete/);
  unlinkSync(db + '.restoring');
  json(['ops', 'restore', '--from', archive, '--to', db]);
  assert.equal(json(['schedule', 'work', ...common]).attempts.length, done.attempts.length);
  assert.deepEqual(json(['schedule', 'events', ...common, '--after', String(before.cursor)]).events, audit);
  assert.deepEqual(readFileSync(report), bytes);
});

test('private Git snapshot rejects a tracked credential path before importing objects', t => {
  const root = directory(t);
  const owner = join(root, 'owner');
  const state = join(root, 'run');
  const create = fileURLToPath(new URL('../fixtures/m3/create.mjs', import.meta.url));
  const gitPlan = fileURLToPath(new URL('../fixtures/m3/plan.json', import.meta.url));
  const created = spawnSync(process.execPath, [create, owner], { encoding: 'utf8', timeout: 20000 });
  assert.equal(created.status, 0, created.stderr);
  writeFileSync(join(owner, '.env'), 'FIXTURE_MARKER=value\n');
  const git = (...args: string[]) => {
    const result = spawnSync('git', ['-c', 'core.hooksPath=NUL', '-c', 'commit.gpgSign=false', ...args],
      { cwd: owner, encoding: 'utf8', timeout: 15000, windowsHide: true });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  git('add', '.env');
  git('commit', '--only', '-m', 'Track synthetic credential-path fixture', '.env');
  const head = git('rev-parse', 'HEAD');
  const rejected = call(['git', 'submit', '--state', state, '--repository', owner, '--plan', gitPlan], 2);
  assert.match(rejected.stderr, /exclude tracked credential paths/);
  assert.equal(existsSync(join(state, 'objects.git')), false);
  assert.equal(git('rev-parse', 'HEAD'), head);
  assert.equal(readFileSync(join(owner, '.env'), 'utf8'), 'FIXTURE_MARKER=value\n');
});

test('emergency stop fences active work, backup refuses live or quarantined attempts, and a named resource stays held', t => {
  const root = directory(t);
  const db = join(root, 'jobs.sqlite');
  const rawPolicy = readJson(policy);
  const parsed = parsePolicy(rawPolicy, policy);
  const rawPlan = readJson(planFile) as { tasks: { resources?: string[]; task: unknown }[] };
  rawPlan.tasks[0].resources = ['fixture-port'];
  const planned = parsePlan(rawPlan, parsed);
  let now = Date.now();
  const journal = new Journal(db, () => now);
  try {
    const run = journal.submit(planned, rawPolicy, policy, parsed.workspace);
    const lease = journal.claim(run, ['deterministic'])!;
    assert.ok(journal.attach(lease, process.pid));
    const backup = ['ops', 'backup', '--db', db, '--to', join(root, 'archive')];
    assert.match(call(backup, 2).stderr, /active or quarantined/);
    const stopped = json(['ops', 'stop', '--db', db, '--wait-ms', '0'], 3);
    assert.deepEqual(stopped.cancelled, [run]);
    assert.equal(journal.heartbeat(lease), 'cancel');
    now += 1000000;
    journal.expire();
    assert.equal(journal.status(run).state, 'unresolved');
    const next = journal.submit(planned, rawPolicy, policy, parsed.workspace);
    assert.equal(journal.claim(next, ['deterministic']), undefined);
    const metrics = json(['ops', 'inspect', '--db', db, '--run', run]);
    assert.equal(metrics.reservations[0].resource, 'fixture-port');
    assert.equal(metrics.reservations[0].phase, 'quarantined');
    assert.match(call(backup, 2).stderr, /active or quarantined/);
    assert.throws(() => parseTask({ ...rawPlan.tasks[0].task as object, input: { adapter: 'deterministic', command: 'push' } }, parsed));
  } finally { journal.close(); }
});
