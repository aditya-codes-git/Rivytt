import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parsePolicy, parseTask } from '../src/contract.ts';
import { parsePlan } from '../src/scheduler/plan.ts';
import { Journal } from '../src/scheduler/journal.ts';
import { work } from '../src/scheduler/work.ts';
import { runAttempt } from '../src/attempt.ts';

const account = (name: string) => createHash('sha256').update(name + '@fixture.invalid').digest('hex');
function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'rivytt-profiles-'));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 6 }));
  const workspace = join(root, 'work');
  mkdirSync(workspace);
  const profiles = Object.fromEntries(['a', 'b'].map(name => {
    const home = join(root, name);
    mkdirSync(home);
    return [name, { home, account: account(name), credentials: 'file' }];
  }));
  const file = join(workspace, 'policy.json');
  const raw = { version: 1, workspace, maxTimeoutMs: 30000, maxOutputBytes: 32768, commands: {},
    codex: { nodeEntry: fileURLToPath(new URL('./profile-provider.mjs', import.meta.url)) }, codexProfiles: profiles,
    checks: { verify: { command: { executable: 'node', args: ['-e', 'console.log("verified")'] }, stdoutEquals: 'verified' } } };
  writeFileSync(file, JSON.stringify(raw));
  const policy = parsePolicy(raw, file);
  const entry = (name: string) => ({ task: { version: 1, id: 'task-' + name, goal: 'Return the fixture profile name', readPaths: [], writePaths: [],
    requiredCapabilities: ['reasoning'], timeoutMs: 30000, checks: ['verify'], input: { adapter: 'codex', profile: name, expectedValue: name } } });
  return { root, raw, policy, file, entry };
}

test('explicit profiles run concurrently with sealed before-and-after account evidence', { timeout: 45000 }, async t => {
  const f = fixture(t);
  const journal = new Journal(join(f.root, 'jobs.sqlite'));
  try {
    const graph = parsePlan({ version: 1, maxParallel: 2, leaseMs: 10000, launchLeaseMs: 15000, tasks: [f.entry('a'), f.entry('b')] }, f.policy);
    const id = journal.submit(graph, f.raw, f.file, f.policy.workspace);
    const result = await work(journal, id, ['codex'], new AbortController().signal);
    assert.equal(result.state, 'passed', JSON.stringify(result.tasks));
    assert.equal(result.attempts.length, 2);
    const [a, b] = result.attempts;
    assert.ok(Math.min(a.ended_at!, b.ended_at!) > Math.max(a.started_at!, b.started_at!));
    for (const row of result.attempts) assert.equal(row.outcome, 'passed');
  } finally { journal.close(); }
});

test('profile aliases share reservations across runs and ambiguous assignments fail validation', t => {
  const f = fixture(t);
  assert.throws(() => parseTask({ ...f.entry('a').task, input: { adapter: 'codex', expectedValue: 'a' } }, f.policy), /explicit/);
  assert.throws(() => parseTask(f.entry('missing').task, f.policy), /Unknown Codex profile/);
  f.raw.codexProfiles.b.account = f.raw.codexProfiles.a.account;
  const policy = parsePolicy(f.raw, f.file);
  const journal = new Journal(join(f.root, 'jobs.sqlite'));
  try {
    const first = journal.submit(parsePlan({ version: 1, tasks: [f.entry('a')] }, policy), f.raw, f.file, policy.workspace);
    const second = journal.submit(parsePlan({ version: 1, tasks: [f.entry('b')] }, policy), f.raw, f.file, policy.workspace);
    assert.ok(journal.claim(first, ['codex']));
    assert.equal(journal.claim(second, ['codex']), undefined);
  } finally { journal.close(); }
});

test('a changed account blocks the task before generation', { timeout: 20000 }, async t => {
  const f = fixture(t);
  writeFileSync(join(f.raw.codexProfiles.a.home, 'changed'), 'fixture');
  const result = await runAttempt(parseTask(f.entry('a').task, f.policy), f.policy, new AbortController().signal);
  assert.equal(result.status, 'blocked_auth');
  assert.equal(result.reason, 'chatgpt_profile_mismatch');
  assert.equal(result.checks[0].status, 'not_run');
});

test('an account change during a turn prevents acceptance of the returned result', { timeout: 20000 }, async t => {
  const f = fixture(t);
  writeFileSync(join(f.raw.codexProfiles.a.home, 'change-after'), 'fixture');
  const result = await runAttempt(parseTask(f.entry('a').task, f.policy), f.policy, new AbortController().signal);
  assert.equal(result.status, 'blocked_auth');
  assert.equal(result.worker?.authentication?.before, true);
  assert.equal(result.worker?.authentication?.after, false);
  assert.equal(result.checks[0].status, 'not_run');
});
