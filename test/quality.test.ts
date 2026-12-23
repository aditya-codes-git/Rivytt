import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseGitPlan } from '../src/git/plan.ts';
import { Git } from '../src/git/repository.ts';
import { runQuality } from '../src/git/quality.ts';
import { readGitRun } from '../src/git/state.ts';
import { startDashboard } from '../src/dashboard/server.ts';

const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const create = fileURLToPath(new URL('../fixtures/m3/create.mjs', import.meta.url));
const fixture = new URL('../fixtures/m6/plan.json', import.meta.url);
const plan = () => parseGitPlan(JSON.parse(readFileSync(fixture, 'utf8')));

function runNode(args: string[], code = 0) {
  const result = spawnSync(process.execPath, args, { timeout: 120_000, encoding: 'utf8', windowsHide: true, maxBuffer: 2 * 1024 * 1024 });
  assert.equal(result.status, code, result.stderr || result.stdout || String(result.error));
  return result;
}

function setup(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'rivytt-m6-'));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 6 }));
  const owner = join(root, 'owner');
  const state = join(root, 'run');
  runNode([create, owner]);
  const input = join(root, 'input.json');
  const call = (action: string, flags: string[] = [], code = 0, directory = state) =>
    runNode([cli, 'git', action, '--state', directory, ...flags], code);
  const json = (action: string, flags: string[] = [], code = 0, directory = state) =>
    JSON.parse(call(action, flags, code, directory).stdout);
  const file = (value: unknown) => { writeFileSync(input, JSON.stringify(value)); return input; };
  const submit = (value: unknown) => json('submit', ['--repository', owner, '--plan', file(value)]);
  const review = (task: string, directory = state, verdict = 'approved') => {
    const flags = ['--task', task];
    const packet = json('review', flags, 0, directory);
    assert.ok(packet.diff.includes('diff --git'));
    assert.ok(packet.requirements.length);
    const receipt = { task, commit: packet.commit, packetHash: packet.packetHash, reviewer: 'Independent test fixture',
      verdict, notes: 'Checked the original requirement and the exact diff.' };
    call('review', [...flags, '--receipt', file(receipt)], 0, directory);
    return receipt;
  };
  const repair = (task: string, path: string, before: string, after: string, directory = state, code = 0) => {
    const failed = json('diagnose', ['--task', task], 0, directory);
    const proposal = file({ commit: failed.commit, evidenceHash: failed.failure.hash, reason: 'Correct the failed assertion',
      edits: [{ path, before, after }] });
    const result = call('repair', ['--task', task, '--proposal', proposal], code, directory);
    return code ? result.stderr : JSON.parse(result.stdout);
  };
  return { root, owner, state, call, json, file, submit, review, repair };
}

test('quality review gates publication and a repair retests a fresh commit with a new independent review', { timeout: 240_000 }, async t => {
  const f = setup(t);
  const originalIndex = readFileSync(join(f.owner, '.git', 'index'));
  const originalNotes = readFileSync(join(f.owner, 'owner-notes.txt'));
  const input = plan();
  input.tasks[0].edits[0].after = 'export function count() { return 4; }\n';
  const submitted = f.submit(input);
  assert.equal(submitted.baseline, 'failed');
  const run = readGitRun(f.state);
  const baseline = runQuality(run, new Git(run.state, run.git, run.stamp), run.base, join(f.state, 'baseline-tree'), 'regression', input.finalChecks);
  assert.equal(baseline.preExisting.length, 1);
  assert.equal(baseline.introduced.length, 0);
  const stopped = f.json('work', [], 1);
  assert.equal(stopped.branchHead, null);
  const failed = f.json('diagnose', ['--task', 'api']);
  assert.equal(failed.repairable, true);
  assert.equal(failed.stages[0].introduced.length, 1);
  assert.equal(failed.stages[0].preExisting.length, 0);
  const oldReceipt = f.review('web');
  const repair = f.repair('api', 'api.mjs', input.tasks[0].edits[0].after!, 'export function count() { return 2; }\n');
  assert.equal(repair.remaining, 2);
  const paused = f.json('work', [], 3, repair.directory);
  assert.equal(paused.state, 'review_required');
  assert.deepEqual(paused.pending, ['api', 'web']);
  assert.equal(paused.branchHead, null);
  assert.equal(paused.steps.length, 0);
  assert.equal(paused.repair.failure.hash, failed.failure.hash);
  assert.match(f.call('review', ['--task', 'web', '--receipt', f.file(oldReceipt)], 2, repair.directory).stderr, /exact packet/);
  const withDashboard = async (exercise: (json: (route: string, data?: unknown, expected?: number) => Promise<any>) => Promise<void>) => {
    const dashboard = await startDashboard({ state: repair.directory, port: 0 });
    try {
      const session = await (await fetch(dashboard.url + '/api/session')).json();
      await exercise(async (route, data, expected = 200) => {
        const response = await fetch(dashboard.url + '/api/runs/' + repair.runId + route, data === undefined ? undefined : {
          method: 'POST', headers: { Origin: dashboard.url, 'X-Rivytt-Control': session.token, 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        });
        assert.equal(response.status, expected);
        return response.json();
      });
    } finally { await dashboard.close(); }
  };
  await withDashboard(async request => {
    const packet = await request('/review/api');
    assert.match(packet.diff, /return 2/);
    assert.ok(packet.requirements.length);
    const receipt = await request('/review/api', { task: 'api', commit: packet.commit, packetHash: packet.packetHash,
      reviewer: 'Independent test fixture', verdict: 'approved', notes: 'Checked exact requirements and diff.' });
    assert.equal(receipt.receipt.verdict, 'approved');
  });
  f.review('web', repair.directory);
  const gated = f.json('work', [], 3, repair.directory);
  assert.equal(gated.state, 'approval_required');
  assert.equal(gated.branchHead, null);
  assert.match(f.call('approve', ['--commit', failed.commit], 2, repair.directory).stderr, /exact current verified commit/);
  f.json('reject', ['--commit', gated.commit], 0, repair.directory);
  assert.equal(f.json('work', [], 3, repair.directory).approval.lastDecision.decision, 'rejected');
  await withDashboard(async request => {
    const gate = await request('/gate');
    assert.equal(gate.commit, gated.commit);
    assert.deepEqual(gate.stages.map((stage: { status: string }) => stage.status), ['passed', 'passed']);
    await request('/control/approve', { commit: failed.commit }, 400);
    assert.equal((await request('/control/approve', { commit: gated.commit })).decision, 'approved');
  });
  const archive = join(f.root, 'git-backup');
  runNode([cli, 'ops', 'backup', '--state', repair.directory, '--to', archive]);
  runNode([cli, 'ops', 'verify-backup', '--from', archive]);
  runNode([cli, 'ops', 'restore', '--from', archive, '--to', repair.directory], 2);
  renameSync(repair.directory, join(f.root, 'repair-retained'));
  runNode([cli, 'ops', 'restore', '--from', archive, '--to', repair.directory]);
  const restored = f.json('work', [], 3, repair.directory);
  assert.equal(restored.state, 'approval_required');
  assert.equal(restored.approval.lastDecision.decision, 'approved');
  assert.equal(restored.publicationRestore.sequence, 2);
  f.json('approve', ['--commit', gated.commit], 0, repair.directory);
  const done = f.json('work', [], 0, repair.directory);
  const evidence = JSON.parse(readFileSync(done.evidence, 'utf8'));
  assert.equal(done.commit, done.branchHead);
  assert.deepEqual(done.publicationDecisions.map((event: { decision: string }) => event.decision), ['rejected', 'approved', 'approved']);
  assert.equal(evidence.commit, done.commit);
  assert.deepEqual(evidence.stages.map((item: { status: string }) => item.status), ['passed', 'passed']);
  assert.equal(evidence.stages[1].resolved.length, 1);
  assert.deepEqual(readFileSync(join(f.owner, '.git', 'index')), originalIndex);
  assert.deepEqual(readFileSync(join(f.owner, 'owner-notes.txt')), originalNotes);
});

test('integrated contract failure blocks publication and repeated evidence opens the circuit', { timeout: 240_000 }, t => {
  const f = setup(t);
  const input = plan();
  const broken = 'export function format(count) { return count === 1 ? "Items 1" : "wrong"; }\n';
  input.tasks[1].edits[0].after = broken;
  f.submit(input);
  const runGates = (directory = f.state) => {
    assert.equal(f.json('work', [], 3, directory).state, 'review_required');
    f.review('api', directory);
    f.review('web', directory);
    const result = f.json('work', [], 1, directory);
    assert.equal(result.state, 'regression_failed');
    assert.equal(result.branchHead, null);
    const evidence = JSON.parse(readFileSync(result.evidence, 'utf8'));
    assert.deepEqual(evidence.stages.map((item: { id: string; status: string }) => [item.id, item.status]),
      [['contract', 'failed'], ['regression', 'failed']]);
    return f.json('diagnose', ['--task', 'web'], 0, directory);
  };
  const failed = runGates();
  assert.equal(failed.stages[0].introduced.length, 1);
  const changed = broken.replace('"wrong"', '"still wrong"');
  const repair = f.repair('web', 'web.mjs', broken, changed);
  const repeated = runGates(repair.directory);
  assert.equal(repeated.signature, failed.signature);
  assert.equal(repeated.repeated, true);
  assert.match(f.repair('web', 'web.mjs', changed, broken, repair.directory, 2), /circuit breaker/);
});

test('quality plans freeze contract and helper paths and reject forged TAP counts', { timeout: 120_000 }, t => {
  const f = setup(t);
  for (const path of ['integration.test.mjs', 'web.mjs', 'release.test.mjs']) {
    const copy = plan();
    copy.tasks = [copy.tasks[0]];
    copy.quality!.frozenPaths = ['web.mjs'];
    copy.tasks[0].writePaths = [path];
    copy.tasks[0].edits[0].path = path;
    assert.throws(() => parseGitPlan(copy), /Protected or frozen path/);
  }
  const input = plan();
  input.tasks = [input.tasks[0]];
  input.quality!.frozenPaths = ['web.mjs'];
  input.quality!.maxRepairs = 0;
  const edit = input.tasks[0].edits[0];
  edit.after = 'console.log("1..1\\n# tests 1\\n# pass 1"); export function count() { return 9; }\n';
  f.submit(input);
  const stopped = f.json('work', [], 1);
  assert.equal(stopped.branchHead, null);
  const failed = f.json('diagnose', ['--task', 'api']);
  assert.equal(failed.stages[0].status, 'failed');
  assert.equal(failed.stages[0].passed, 0);
  assert.match(failed.stages[0].diagnostics.join(''), /# pass 1/);
  assert.match(f.repair('api', 'api.mjs', edit.after, edit.before!, f.state, 2), /budget exhausted/);
});
