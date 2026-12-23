import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { runAttempt } from '../src/attempt.ts';
import type { AttemptReport } from '../src/attempt.ts';
import { parsePolicy, parseTask, readJson } from '../src/contract.ts';
import type { Task } from '../src/contract.ts';
import { runProcess } from '../src/process.ts';

const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const fixture = fileURLToPath(new URL('../fixtures/m1/', import.meta.url));
const policyFile = join(fixture, 'policy.json');
const taskFile = join(fixture, 'task.json');
const policy = parsePolicy(readJson(policyFile), policyFile);
const parsed = parseTask(readJson(taskFile), policy);
const signal = () => new AbortController().signal;
const fake = (scenario: 'success' | 'nonzero' | 'malformed' | 'hanging'): Task => ({
  ...parsed, input: { adapter: 'fake', scenario }, requiredCapabilities: ['fixture'],
});
const invoke = (task: string, ...args: string[]) => spawnSync(process.execPath,
  [cli, 'run', '--policy', policyFile, '--task', task, ...args], { encoding: 'utf8', timeout: 15_000 });

test('CLI records exact commands, verification evidence, capabilities and scope changes', t => {
  const directory = mkdtempSync(join(tmpdir(), 'rivytt-m1-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const output = join(directory, 'attempt.json');
  const result = invoke(taskFile, '--report', output);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(output, 'utf8'), result.stdout);
  const report: AttemptReport = JSON.parse(result.stdout);
  assert.equal(report.status, 'passed');
  assert.equal(report.worker?.process.command.executable, process.execPath);
  assert.deepEqual(report.worker?.process.command.args, policy.commands.get('read_fixture')?.args);
  assert.equal(report.worker?.process.cwd, policy.workspace);
  assert.equal(report.worker?.process.environment.node, process.version);
  assert.equal(report.worker?.process.exitCode, 0);
  assert.equal(report.checks[0].process?.stdout?.trim(), 'M1_FIXTURE_OK');
  assert.equal(report.checks[0].status, 'passed');
  assert.ok((report.worker?.process.durationMs ?? -1) >= 0);

  const alternate = join(directory, 'task.json');
  writeFileSync(alternate, JSON.stringify({ ...parsed, readPaths: ['check.mjs'], requiredCapabilities: [] }));
  const changed = invoke(alternate);
  assert.equal(changed.status, 0, changed.stderr);
  const revision: AttemptReport = JSON.parse(changed.stdout);
  assert.notEqual(revision.attemptId, report.attemptId);
  assert.deepEqual(revision.task.readPaths, ['check.mjs']);
  assert.deepEqual(revision.task.requiredCapabilities, []);

  const duplicateReport = invoke(taskFile, '--report', output);
  assert.equal(duplicateReport.status, 2);
  assert.equal(readFileSync(output, 'utf8'), result.stdout);
});

test('CLI rejects malformed tasks and unsupported policy references before dispatch', t => {
  const directory = mkdtempSync(join(tmpdir(), 'rivytt-m1-invalid-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const task = join(directory, 'task.json');
  const output = join(directory, 'attempt.json');
  for (const fragment of [
    '{',
    JSON.stringify({ ...parsed, requiredCapabilities: ['reasoning'] }),
    JSON.stringify({ ...parsed, writePaths: ['value.txt'] }),
    JSON.stringify({ ...parsed, readPaths: ['../value.txt'] }),
    JSON.stringify({ ...parsed, checks: [] }),
    JSON.stringify({ ...parsed, input: { adapter: 'deterministic', command: 'unapproved' } }),
  ]) {
    writeFileSync(task, fragment);
    const result = invoke(task, '--report', output);
    assert.equal(result.status, 2, result.stderr);
    assert.equal(result.stdout, '');
    assert.throws(() => readFileSync(output), { code: 'ENOENT' });
  }
});

test('fake workers exercise independent verification, nonzero exit and malformed output', async () => {
  const success = await runAttempt(fake('success'), policy, signal());
  assert.equal(success.status, 'passed');
  assert.equal(success.worker?.result?.value, 'fixture passed');
  const nonzero = await runAttempt(fake('nonzero'), policy, signal());
  assert.equal(nonzero.reason, 'worker_exit_nonzero');
  assert.equal(nonzero.worker?.process.exitCode, 7);
  assert.equal(nonzero.checks[0].status, 'not_run');
  const malformed = await runAttempt(fake('malformed'), policy, signal());
  assert.equal(malformed.reason, 'invalid_worker_result');
  assert.equal(malformed.worker?.process.exitCode, 0);
  assert.equal(malformed.checks[0].status, 'not_run');
  const failed = invoke(join(fixture, 'failed-task.json'));
  assert.equal(failed.status, 1, failed.stderr);
  const report: AttemptReport = JSON.parse(failed.stdout);
  assert.equal(report.worker?.result?.value, 'fixture passed');
  assert.equal(report.reason, 'verification_failed:intentional_failure');
  assert.equal(report.checks[0].status, 'failed');
  assert.equal(report.checks[0].process?.exitCode, 0);
});

test('Codex provider failures reach distinct CLI statuses without exposing diagnostic text', t => {
  const directory = mkdtempSync(join(tmpdir(), 'rivytt-m1-provider-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const launcher = join(directory, 'provider.mjs');
  const localPolicy = join(directory, 'policy.json');
  const localTask = join(directory, 'task.json');
  writeFileSync(launcher, `import { readFileSync } from 'node:fs';
if (process.argv.includes('login')) {
  console.error('Logged in using ChatGPT');
  process.exit(0);
}
const prompt = readFileSync(0, 'utf8');
if (prompt.startsWith('auth')) console.error('Error: Run codex login. private details');
else console.log(JSON.stringify({type:'turn.failed', error:{message:'You have hit your usage limit. private details'}}));
process.exitCode = 1;`);
  writeFileSync(localPolicy, JSON.stringify({ version: 1, workspace: fixture, commands: {},
    checks: { verify: { command: { executable: 'node', args: ['check.mjs'] } } },
    maxTimeoutMs: 8000, maxOutputBytes: 8192, codex: { nodeEntry: launcher } }));
  for (const [goal, code, status] of [['auth', 3, 'blocked_auth'], ['capacity', 4, 'blocked_capacity']] as const) {
    writeFileSync(localTask, JSON.stringify({ ...parsed, goal, requiredCapabilities: ['reasoning'], checks: ['verify'],
      input: { adapter: 'codex', expectedValue: 'synthetic' } }));
    const result = spawnSync(process.execPath, [cli, 'run', '--policy', localPolicy, '--task', localTask], { encoding: 'utf8' });
    assert.equal(result.status, code, result.stderr);
    assert.doesNotMatch(result.stdout, /private details/);
    const report: AttemptReport = JSON.parse(result.stdout);
    assert.equal(report.status, status);
    assert.equal(report.checks[0].status, 'not_run');
  }
});

test('strict process limits bound combined output and identify deadline expiry', async () => {
  const options = { cwd: fixture, signal: signal(), timeoutMs: 1500, maxOutputBytes: 1024 };
  const stopLeaf = async (pid: number) => {
    // These specific test processes have no children.
    try { return process.kill(pid, 'SIGKILL'); }
    catch { return false; }
  };
  const block = 'process.stdout.write("s".repeat(600)); process.stderr.write("t".repeat(600)); setInterval(()=>{},1000)';
  const flood = await runProcess({ executable: process.execPath, args: ['-e', block] }, options, stopLeaf);
  assert.equal(flood.stopReason, 'output_limit');
  assert.equal(flood.stdoutBytes + flood.stderrBytes, 1024);
  assert.equal(flood.terminationConfirmed, true);
  const timeout = await runProcess({ executable: process.execPath, args: ['-e', 'setInterval(()=>{},1000)'] },
    { ...options, timeoutMs: 100 }, stopLeaf);
  assert.equal(timeout.stopReason, 'timed_out');
  assert.equal(timeout.terminationConfirmed, true);
});

test('unconfirmed termination is unresolved even if the coordinator can kill the parent', async () => {
  const blockedPolicy = { ...policy, commands: new Map(policy.commands).set('read_fixture',
    { executable: process.execPath, args: ['-e', 'setInterval(()=>{},1000)'] }) };
  const report = await runAttempt({ ...parsed, timeoutMs: 100 }, blockedPolicy, signal(),
    (command, options) => runProcess(command, options, async () => false));
  assert.equal(report.status, 'unresolved');
  assert.equal(report.reason, 'timed_out_termination_unconfirmed');
  assert.equal(report.checks[0].status, 'not_run');
});

test('cancellation fences late success and avoids new checks', async () => {
  const controller = new AbortController();
  let launched = 0;
  const report = await runAttempt(fake('success'), policy, controller.signal, async (command, options) => {
    launched++;
    const evidence = await runProcess(command, options);
    controller.abort();
    return evidence;
  });
  assert.equal(launched, 1);
  assert.equal(report.worker?.result?.value, 'fixture passed');
  assert.equal(report.status, 'cancelled');
  assert.equal(report.checks[0].status, 'not_run');
});
