import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { parsePlan } from '../src/scheduler/plan.ts';
import { parsePolicy, readJson } from '../src/contract.ts';
import { Journal } from '../src/scheduler/journal.ts';
import { artifactPath } from '../src/scheduler/artifacts.ts';

if (process.env.RIVYTT_TEST_HOST !== '1') throw new Error('Host process test requires RIVYTT_TEST_HOST=1');
const verification = resolve('.m7/verification');
mkdirSync(verification, { recursive: true });
const root = mkdtempSync(join(verification, 'emergency-'));
const cli = resolve('src/cli.ts');
const database = join(root, 'jobs.sqlite');
const policyPath = resolve('fixtures/m1/policy.json');
const raw = readJson(policyPath);
const policy = parsePolicy(raw, policyPath);
const task = { version: 1, id: 'live-fixture', goal: 'Hold an owned process tree', readPaths: [], writePaths: [],
  requiredCapabilities: ['fixture'], timeoutMs: policy.maxTimeoutMs, checks: ['verify_fixture'], input: { adapter: 'fake', scenario: 'hanging' } };
const plan = parsePlan({ version: 1, tasks: [{ task, resources: ['fixture-port'] },
  { task: { ...task, id: 'dependent', input: { adapter: 'fake', scenario: 'success' } }, dependsOn: [task.id] }] }, policy);
const journal = new Journal(database);
try {
  const id = journal.submit(plan, raw, policyPath, policy.workspace);
  const child = spawn(process.execPath, [cli, 'schedule', 'work', '--db', database, '--run', id],
    { windowsHide: true, stdio: ['ignore','ignore','inherit'] });
  const finished = new Promise<number | null>((resolve, reject) => {
    child.once('close', resolve);
    child.once('error', reject);
  });
  for (let i = 0; !journal.status(id).inFlight && i < 100; i++) await delay(50);
  assert.ok(journal.status(id).inFlight);
  await delay(1800);
  const stopped = spawnSync(process.execPath, [cli, 'ops', 'stop', '--db', database],
    { encoding: 'utf8', timeout: 32000, windowsHide: true });
  assert.equal(stopped.status, 0, stopped.stderr || stopped.stdout);
  const result = JSON.parse(stopped.stdout);
  assert.deepEqual(result.states, [{ run: id, state: 'cancelled' }]);
  assert.equal(await finished, 130);
  const [attempt] = journal.status(id).attempts;
  const report = JSON.parse(readFileSync(artifactPath(database, attempt.id), 'utf8')).report;
  assert.equal(report.worker.process.terminationConfirmed, true);
  assert.equal(report.checks[0].status, 'not_run');
  const pids = JSON.parse(report.worker.process.stdout);
  for (const pid of [pids.parent, pids.descendant]) assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
  assert.deepEqual(journal.status(id).tasks.map(item => item.state), ['cancelled','cancelled']);
  writeFileSync(join(root, 'emergency-stop.json'), JSON.stringify({ result, processes: pids, terminated: true, events: journal.events(id, 0) }, null, 2));
  console.log('Emergency stop confirmed both fixture processes exited. Evidence: ' + root);
} finally { journal.close(); }
