import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { runAttempt } from '../src/attempt.ts';
import type { AttemptReport } from '../src/attempt.ts';
import { parsePolicy, parseTask, readJson } from '../src/contract.ts';
import { runProcess } from '../src/process.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const fixturePolicy = join(root, 'fixtures/m1/policy.json');
const fixtureTask = join(root, 'fixtures/m1/task.json');
const approvedHost = process.env.RIVYTT_TEST_HOST === '1';
const codexEntry = process.env.RIVYTT_TEST_CODEX_NODE_ENTRY;

function evidenceDirectory(label: string) {
  const artifacts = join(root, '.m1');
  mkdirSync(artifacts, { recursive: true });
  return mkdtempSync(join(artifacts, `${label}-`));
}

async function gone(pid: number) {
  for (let attempt = 0; attempt < 30; attempt++) {
    try { process.kill(pid, 0); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ESRCH') return true;
      throw error;
    }
    await delay(50);
  }
  return false;
}

test('authorized Windows host cancels a fake worker and its descendant', { skip: !approvedHost || process.platform !== 'win32' }, async t => {
  const policy = parsePolicy(readJson(fixturePolicy), fixturePolicy);
  const task = parseTask({ ...parseTask(readJson(fixtureTask), policy), id: 'm1-host-cancel',
    requiredCapabilities: ['fixture'], input: { adapter: 'fake', scenario: 'hanging' } }, policy);
  const abort = new AbortController();
  let pending = '';
  let pids: { parent: number; descendant: number } | undefined;
  const report = await runAttempt(task, policy, abort.signal, (command, options) => runProcess(command, {
    ...options, onStdout: chunk => {
      pending += chunk.toString('utf8');
      if (!pending.includes('\n')) return;
      pids = JSON.parse(pending);
      abort.abort();
    },
  }));
  const directory = evidenceDirectory('host-cancel');
  writeFileSync(join(directory, 'attempt.json'), JSON.stringify(report, null, 2));
  assert.ok(pids, 'Fixture did not report both child PIDs');
  assert.equal(report.status, 'cancelled', JSON.stringify(report.worker?.process));
  assert.equal(report.worker?.process.terminationConfirmed, true);
  assert.equal(report.checks[0].status, 'not_run');
  assert.equal(await gone(pids.parent), true, 'Worker remains alive');
  assert.equal(await gone(pids.descendant), true, 'Worker descendant remains alive');
  t.diagnostic(`Both processes exited. Evidence: ${directory}`);
});

test('authorized Codex CLI returns a verified synthetic result', { skip: !approvedHost || !codexEntry }, t => {
  const directory = evidenceDirectory('host-codex');
  const policyFile = join(directory, 'policy.json');
  const taskFile = join(directory, 'task.json');
  const reportPath = join(directory, 'attempt.json');
  writeFileSync(policyFile, JSON.stringify({ version: 1, workspace: '.', maxTimeoutMs: 60_000, maxOutputBytes: 262144,
    commands: {}, checks: { compute_expected: {
      command: { executable: 'node', args: ['-e', 'process.stdout.write(`RIVYTT_M1_${6*7}`)'] },
      stdoutEquals: 'RIVYTT_M1_42',
    } }, codex: { nodeEntry: resolve(codexEntry!) },
  }));
  writeFileSync(taskFile, JSON.stringify({ version: 1, id: 'm1-codex-smoke', readPaths: [], writePaths: [],
    requiredCapabilities: ['reasoning', 'provider-read-only'], timeoutMs: 60_000, checks: ['compute_expected'],
    goal: 'Return version 1 and set value to RIVYTT_M1_ followed by the product of six and seven. Do not use tools or inspect files.',
    input: { adapter: 'codex', expectedValue: 'RIVYTT_M1_42' },
  }));
  const cli = spawnSync(process.execPath, [join(root, 'src/cli.ts'), 'run', '--policy', policyFile,
    '--task', taskFile, '--report', reportPath], { encoding: 'utf8', timeout: 70_000 });
  assert.equal(cli.status, 0, `${cli.stderr}\n${cli.stdout}`);
  const report: AttemptReport = JSON.parse(cli.stdout);
  assert.equal(report.worker?.result?.value, report.checks[0].process?.stdout);
  assert.equal(report.worker?.process.exitCode, 0);
  assert.equal(report.status, 'passed');
  assert.ok(report.worker?.events.some(event => event.type === 'turn.completed'));
  assert.equal(report.worker?.process.stderr, undefined);
  t.diagnostic(`Codex JSONL, exit status and independent computation verified. Evidence: ${directory}`);
});
