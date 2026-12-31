import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { parsePolicy } from '../../src/contract.ts';
import { parsePlan } from '../../src/scheduler/plan.ts';
import { Journal } from '../../src/scheduler/journal.ts';
import { work } from '../../src/scheduler/work.ts';
import { readAttemptArtifact } from '../../src/scheduler/artifacts.ts';

const root = fileURLToPath(new URL('../../.m9/', import.meta.url));
mkdirSync(root, { recursive: true });
const directory = mkdtempSync(join(root, 'soak-'));
const policyFile = join(directory, 'policy.json');
const code = "let cents=0;for(let i=0;i<50000;i++){const grams=i%5000+1;cents+=500+125*(Math.ceil(grams/500)-1);}if(cents!==53125000)throw new Error('rate total mismatch');console.log(cents);";
const raw = { version: 1, workspace: directory, localOnly: true, sandbox: 'node-read-only',
  maxTimeoutMs: 30000, maxOutputBytes: 8192,
  commands: { price: { executable: 'node', args: ['-e', code] } },
  checks: { verify: { command: { executable: 'node', args: ['-e', "const assert=require('node:assert/strict');let n=0;for(let block=0;block<10;block++)n+=(500+125*block)*5000;assert.equal(n,53125000);console.log('verified');"] }, stdoutEquals: 'verified' } } };
writeFileSync(policyFile, JSON.stringify(raw));
const policy = parsePolicy(raw, policyFile);
const tasks = [];
let dependencies = [];
for (let wave = 0; wave < 4; wave++) {
  const current = [];
  for (let slot = 0; slot < 16; slot++) {
    const id = 'wave-' + wave + '-partition-' + slot;
    current.push(id);
    tasks.push({ dependsOn: dependencies, task: { version: 1, id, goal: 'Verify 50,000 parcel prices for an independent partition', readPaths: [], writePaths: [],
      requiredCapabilities: ['command'], timeoutMs: 30000, checks: ['verify'], input: { adapter: 'deterministic', command: 'price' } } });
  }
  dependencies = current;
}
const plan = parsePlan({ version: 1, maxParallel: 4, leaseMs: 10000, launchLeaseMs: 20000, tasks }, policy);
const db = join(directory, 'jobs.sqlite');
let journal = new Journal(db);
const start = performance.now();
try {
  const run = journal.submit(plan, raw, policyFile, policy.workspace);
  const result = await work(journal, run, ['deterministic'], new AbortController().signal);
  assert.equal(result.state, 'passed', JSON.stringify(result.tasks.filter(task => task.state !== 'passed')));
  assert.equal(result.attempts.length, 64);
  assert.ok(result.attempts.every(row => readAttemptArtifact(db, row, journal.taskEnvelope(row))?.receipt.hash === row.report_hash));
  const events = journal.events(run, 0);
  assert.equal(new Set(events.map(event => event.sequence)).size, events.length);
  for (const task of plan.tasks) {
    const start = events.find(event => event.task_id === task.task.id && event.kind === 'attempt.leased').sequence;
    for (const dependency of task.dependsOn) assert.ok(events.find(event => event.task_id === dependency && event.kind === 'task.passed').sequence < start);
  }
  journal.close();
  journal = new Journal(db);
  const replay = await work(journal, run, ['deterministic'], new AbortController().signal);
  assert.equal(replay.attempts.length, 64);
  const summary = { run, state: replay.state, durationMs: Math.round(performance.now() - start), tasks: 64, rowsPerTask: 50000,
    verifiedParcelPrices: 3200000, concurrency: 4, waves: 4, independentChecks: 64, attemptsAfterRestart: replay.attempts.length,
    localOnly: true, codexAttempts: replay.attempts.filter(row => journal.taskEnvelope(row).input.adapter === 'codex').length };
  writeFileSync(join(directory, 'summary.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ directory, ...summary }));
} finally { journal.close(); }
