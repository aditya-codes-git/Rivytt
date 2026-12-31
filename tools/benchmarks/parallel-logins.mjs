import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { runAttempt } from '../../src/attempt.ts';
import { parsePolicy, parseTask } from '../../src/contract.ts';
import { chatgptEnvironment } from '../../src/codex-auth.ts';
import { runProcess } from '../../src/process.ts';

const root = fileURLToPath(new URL('../../.m9/', import.meta.url));
mkdirSync(root, { recursive: true });
const directory = mkdtempSync(join(root, 'parallel-logins-'));
const workspace = fileURLToPath(new URL('../../fixtures/m9/base/', import.meta.url));
const env = chatgptEnvironment();
const primary = env.CODEX_HOME ?? join(env.USERPROFILE ?? env.HOME, '.codex');
const secondary = join(env.LOCALAPPDATA, 'Rivytt', 'codex-fixture-secondary');
assert.notEqual(primary.toLowerCase(), secondary.toLowerCase());
const cli = join(env.APPDATA, 'npm/node_modules/@openai/codex/bin/codex.js');
const fingerprint = value => createHash('sha256').update(value).digest('hex');
const files = ['quote.mjs', 'manifest.mjs', 'service.mjs', 'board.mjs'];
const original = files.map(file => fingerprint(readFileSync(join(workspace, file))));

async function account(worker) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [worker.launcher, '-c', 'forced_login_method="chatgpt"', 'app-server'],
      { env: worker.env, stdio: ['pipe','pipe','ignore'], windowsHide: true, cwd: workspace });
    const lines = createInterface({ input: child.stdout });
    let settled = false;
    const finish = (error, data) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.stdin.end();
      lines.close();
      if (error) { child.kill(); reject(error); } else resolve(data);
    };
    const timer = setTimeout(() => finish(new Error('Account check timed out')), 15000);
    const send = value => child.stdin.write(JSON.stringify(value) + '\n');
    child.once('error', () => finish(new Error('Account check failed to start')));
    child.once('exit', () => finish(new Error('Account check exited without account information')));
    child.stdin.on('error', () => {});
    lines.on('line', line => {
      let message;
      try { message = JSON.parse(line); } catch { return; }
      if (message.id === 0 && message.result) {
        send({ method: 'initialized', params: {} });
        send({ id: 1, method: 'account/read', params: { refreshToken: false } });
      }
      if (message.id === 1) {
        const found = message.result?.account;
        if (found?.type !== 'chatgpt' || found.planType !== 'plus' || !found.email) {
          finish(new Error('Expected an identifiable ChatGPT Plus account'));
        } else finish(null, { type: found.type, plan: found.planType, identity: fingerprint(found.email.toLowerCase()) });
      }
    });
    send({ id: 0, method: 'initialize', params: { clientInfo: { name: 'rivytt_fixture', title: 'Rivytt fixture', version: '1.0.0' } } });
  });
}

const workers = [
  { name: 'primary', home: primary, launcher: cli, source: 'quote.mjs', expected: '500/900',
    goal: 'From the supplied quote code, return version 1 and value equal to prices in cents for standard and express at 500 grams, separated by a slash. Do not use tools.',
    check: "import { quoteCents } from './quote.mjs'; process.stdout.write([quoteCents(500,'standard'),quoteCents(500,'express')].join('/'));" },
  { name: 'secondary', home: secondary, launcher: fileURLToPath(new URL('./secondary-codex.mjs', import.meta.url)),
    source: 'manifest.mjs', expected: '2/0/A',
    goal: 'Evaluate the supplied summarize function on [{id:"A",status:"queued"},{id:"B",status:"dispatched"}]. Return version 1 and value with queued, dispatched, next separated by slashes. Report current code behavior. Do not use tools.',
    check: "import { summarize } from './manifest.mjs'; const s=summarize([{id:'A',status:'queued'},{id:'B',status:'dispatched'}]); process.stdout.write([s.queued,s.dispatched,s.next].join('/'));" },
].map(worker => ({ ...worker, env: { ...env, CODEX_HOME: worker.home } }));
for (const worker of workers) assert.ok(existsSync(worker.home));
const before = await Promise.all(workers.map(account));
assert.notEqual(before[0].identity, before[1].identity, 'Accounts must be distinct');
console.log('Two distinct ChatGPT Plus accounts confirmed. Starting separate fixture tasks concurrently.');

const results = await Promise.all(workers.map(async (worker, index) => {
  const policy = parsePolicy({ version: 1, workspace, maxTimeoutMs: 180000, maxOutputBytes: 262144, commands: {},
    codex: { nodeEntry: worker.launcher }, checks: { evaluate: { command: { executable: 'node',
      args: ['--input-type=module','-e',worker.check] }, stdoutEquals: worker.expected } } }, join(directory, worker.name + '-policy.json'));
  const task = parseTask({ version: 1, id: 'parallel-' + worker.name, goal: worker.goal, readPaths: [worker.source], writePaths: [],
    requiredCapabilities: ['reasoning','provider-read-only'], timeoutMs: 180000, checks: ['evaluate'],
    input: { adapter: 'codex', expectedValue: worker.expected } }, policy);
  const report = await runAttempt(task, policy, new AbortController().signal, (command, options) =>
    runProcess(command, { ...options, env: { ...(options.env ?? env), CODEX_HOME: worker.home } }));
  writeFileSync(join(directory, worker.name + '-attempt.json'), JSON.stringify(report, null, 2), { flag: 'wx' });
  const after = await account(worker);
  return { worker: worker.name, task: task.id, status: report.status, reason: report.reason, expected: worker.expected,
    value: report.worker?.result?.value, independentCheck: report.checks[0].status,
    sameAccount: before[index].identity === after.identity, plan: after.plan, auth: after.type,
    process: report.worker?.process && { startedAt: report.worker.process.startedAt, durationMs: report.worker.process.durationMs,
      exitCode: report.worker.process.exitCode, terminationConfirmed: report.worker.process.terminationConfirmed } };
}));
const intervals = results.map(row => ({ start: Date.parse(row.process.startedAt), end: Date.parse(row.process.startedAt) + row.process.durationMs }));
const overlapMs = Math.max(0, Math.min(...intervals.map(item => item.end)) - Math.max(...intervals.map(item => item.start)));
const preserved = JSON.stringify(original) === JSON.stringify(files.map(file => fingerprint(readFileSync(join(workspace, file)))));
const summary = { results, overlapMs, distinctAccounts: true, fixturePreserved: preserved, scope: 'independent parallel read-only fixture attempts' };
writeFileSync(join(directory, 'summary.json'), JSON.stringify(summary, null, 2), { flag: 'wx' });
console.log(JSON.stringify({ directory, ...summary }));
assert.ok(preserved && overlapMs > 0);
assert.ok(results.every(row => row.sameAccount && row.status === 'passed' && row.value === row.expected && row.independentCheck === 'passed'),
  'Both concurrent attempts must pass with stable accounts');
