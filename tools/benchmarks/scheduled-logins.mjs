import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readAccount } from '../../src/codex-profile.ts';
import { findCodex } from '../../src/planner/provider.ts';
import { chatgptEnvironment } from '../../src/codex-auth.ts';
import { parsePolicy } from '../../src/contract.ts';
import { parsePlan } from '../../src/scheduler/plan.ts';
import { Journal } from '../../src/scheduler/journal.ts';
import { work } from '../../src/scheduler/work.ts';
import { readAttemptArtifact } from '../../src/scheduler/artifacts.ts';

const env = chatgptEnvironment();
const launcher = findCodex();
const primary = env.CODEX_HOME ?? join(env.USERPROFILE ?? env.HOME, '.codex');
const secondary = join(env.LOCALAPPDATA, 'Rivytt/codex-fixture-secondary');
const accounts = await Promise.all([readAccount(launcher, primary, 'auto'), readAccount(launcher, secondary, 'file')]);
assert.notEqual(accounts[0].account, accounts[1].account);
assert.ok(accounts.every(account => account.plan === 'plus'));
const root = fileURLToPath(new URL('../../.m9/', import.meta.url));
mkdirSync(root, { recursive: true });
const directory = mkdtempSync(join(root, 'scheduled-logins-'));
const workspace = fileURLToPath(new URL('../../fixtures/m9/base/', import.meta.url));
const file = join(directory, 'policy.json');
const raw = { version: 1, workspace, maxTimeoutMs: 180000, maxOutputBytes: 262144, commands: {},
  codex: launcher.args.length ? { nodeEntry: launcher.args[0] } : { nativeExecutable: launcher.executable },
  codexProfiles: { primary: { home: primary, account: accounts[0].account, credentials: 'auto' },
    secondary: { home: secondary, account: accounts[1].account, credentials: 'file' } },
  checks: { quote: { command: { executable: 'node', args: ['--input-type=module', '-e', "import{quoteCents}from'./quote.mjs';console.log([quoteCents(500,'standard'),quoteCents(500,'express')].join('/'));" ] }, stdoutEquals: '500/900' },
    manifest: { command: { executable: 'node', args: ['--input-type=module', '-e', "import{summarize}from'./manifest.mjs';const s=summarize([{id:'A',status:'queued'},{id:'B',status:'dispatched'}]);console.log([s.queued,s.dispatched,s.next].join('/'));" ] }, stdoutEquals: '2/0/A' } } };
writeFileSync(file, JSON.stringify(raw, null, 2));
const policy = parsePolicy(raw, file);
const task = (id, profile, source, goal, expectedValue) => ({ task: { version: 1, id, readPaths: [source], writePaths: [],
  goal, requiredCapabilities: ['reasoning'], timeoutMs: 180000, checks: [id], input: { adapter: 'codex', profile, expectedValue } } });
const plan = parsePlan({ version: 1, maxParallel: 2, leaseMs: 10000, launchLeaseMs: 20000, tasks: [
  task('quote', 'primary', 'quote.mjs', 'Read the supplied current quote implementation. Return version 1 with the standard and express prices for 500 grams as a slash-separated value. Do not use tools.', '500/900'),
  task('manifest', 'secondary', 'manifest.mjs', 'Evaluate the supplied current summarize implementation for [{id:"A",status:"queued"},{id:"B",status:"dispatched"}]. Return version 1 with queued/dispatched/next separated by slashes. Do not use tools.', '2/0/A'),
] }, policy);
const journal = new Journal(join(directory, 'jobs.sqlite'));
try {
  const run = journal.submit(plan, raw, file, policy.workspace);
  console.log('Scheduled two pinned Plus profiles. Run ' + run);
  const result = await work(journal, run, ['codex'], new AbortController().signal);
  if (result.state !== 'passed') {
    writeFileSync(join(directory, 'failed-state.json'), JSON.stringify(result, null, 2));
    assert.equal(result.state, 'passed', 'See failed-state.json and executor logs in ' + directory);
  }
  const attempts = result.attempts.map(row => {
    const artifact = readAttemptArtifact(journal.path, row, journal.taskEnvelope(row));
    assert.equal(artifact.receipt.hash, row.report_hash);
    const report = artifact.report;
    return { task: row.task_id, status: report.status, authentication: report.worker.authentication,
      checks: report.checks.map(check => ({ id: check.id, status: check.status })), value: report.worker.result?.value,
      startedAt: report.worker.process.startedAt, durationMs: report.worker.process.durationMs };
  });
  const overlapMs = Math.max(0, Math.min(...attempts.map(row => Date.parse(row.startedAt) + row.durationMs))
    - Math.max(...attempts.map(row => Date.parse(row.startedAt))));
  writeFileSync(join(directory, 'summary.json'), JSON.stringify({ run, state: result.state, overlapMs, attempts }, null, 2));
  assert.equal(result.state, 'passed');
  assert.ok(overlapMs > 0);
  assert.ok(attempts.every(row => row.authentication.before && row.authentication.after));
  console.log(JSON.stringify({ directory, state: result.state, overlapMs }));
} finally { journal.close(); }
