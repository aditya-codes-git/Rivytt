import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { arch, availableParallelism, platform, totalmem } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { compileDraft, parseScope, planningContext } from '../../src/planner/draft.ts';
import { discover } from '../../src/planner/repository.ts';
import { propose } from '../../src/planner/provider.ts';
import { edits as reference } from '../../fixtures/m9/reference.mjs';

const { values } = parseArgs({ options: { rounds: { type: 'string', default: '2' }, chatgpt: { type: 'boolean' } } });
assert.match(values.rounds, /^[1-5]$/, 'Select 1–5 comparison rounds');
const root = fileURLToPath(new URL('../../.m9/', import.meta.url));
const cli = fileURLToPath(new URL('../../src/cli.ts', import.meta.url));
mkdirSync(root, { recursive: true });
const session = mkdtempSync(join(root, 'm-'));
const owner = join(session, 'owner');
cpSync(new URL('../../fixtures/m9/base/', import.meta.url), owner, { recursive: true });

const invoke = (file, args, cwd = session) => {
  const result = spawnSync(file, args, { cwd, encoding: 'utf8', timeout: 180_000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 });
  if (result.error) throw result.error;
  return result;
};
const git = (...args) => {
  const result = invoke('git', ['--no-optional-locks', '-c', 'core.hooksPath=' + join(session, 'unused-hooks'),
    '-c', 'commit.gpgSign=false', ...args], owner);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
};
const json = (name, value) => writeFileSync(join(session, name), JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
const digest = value => createHash('sha256').update(value).digest('hex');
const run = (label, args, expected = 0) => {
  const start = performance.now();
  const result = invoke(process.execPath, [cli, ...args]);
  const elapsedMs = Math.round(performance.now() - start);
  json(label + '.json', { exit: result.status, elapsedMs, stdout: result.stdout, stderr: result.stderr });
  assert.equal(result.status, expected, result.stderr || result.stdout);
  return { ...JSON.parse(result.stdout), elapsedMs };
};
git('init', '-b', 'main');
git('config', 'user.name', 'Rivytt Fixture');
git('config', 'user.email', 'fixture@local.invalid');
git('config', 'core.autocrlf', 'false');
git('add', '.');
git('commit', '-m', 'Parcel dispatch baseline');
writeFileSync(join(owner, 'owner-notes.txt'), 'staged bench note\n');
git('add', 'owner-notes.txt');
writeFileSync(join(owner, 'owner-notes.txt'), 'staged bench note\nunstaged bench note\n');
writeFileSync(join(owner, 'owner-untracked.txt'), 'untracked bench note\n');
const ownerSnapshot = () => ({ refs: git('show-ref'), head: git('rev-parse', 'HEAD'),
  status: git('status', '--porcelain=v1'), index: digest(readFileSync(join(owner, '.git/index'))),
  files: ['owner-notes.txt','owner-untracked.txt', ...Object.keys(reference)].map(path => digest(readFileSync(join(owner, path)))) });
const initial = ownerSnapshot();
const paths = Object.keys(reference);
const unit = ['quote.test.mjs', 'manifest.test.mjs'];
const finalChecks = [...unit, 'contract.test.mjs'];
const knownEdits = values => paths.map(path => ({ path, before: readFileSync(join(owner, path), 'utf8'), after: values[path] }));

function evaluate(name, plan, outcome = 'passed') {
  const state = join(session, name);
  const file = join(session, name + '-plan.json');
  json(name + '-plan.json', plan);
  const submitted = run(name + '-submit', ['git','submit','--repository',owner,'--state',state,'--plan',file]);
  const result = run(name + '-work', ['git','work','--state',state], outcome === 'passed' ? 0 : 3);
  assert.equal(result.state, outcome);
  assert.deepEqual(ownerSnapshot(), initial);
  const attempts = result.tasks.attempts;
  const overlapMs = attempts.length === 2
    ? Math.max(0, Math.min(...attempts.map(item => item.ended_at)) - Math.max(...attempts.map(item => item.started_at))) : 0;
  if (outcome !== 'passed') {
    assert.equal(result.branchHead, null);
    return { result: outcome, state, ownerPreserved: true };
  }
  assert.equal(result.branchHead, result.commit);
  const baseline = JSON.parse(readFileSync(join(state, 'baseline.json'), 'utf8'));
  const evidence = JSON.parse(readFileSync(result.evidence, 'utf8'));
  assert.equal(evidence.commit, result.commit);
  assert.equal(evidence.tests, 8);
  assert.equal(evidence.passed, evidence.tests);
  assert.ok(baseline.failed > 0);
  return { result: outcome, state, commit: result.commit, evidence: result.evidence, verified: evidence.passed,
    baselineFailures: baseline.failed, overlapMs, submitMs: submitted.elapsedMs, workMs: result.elapsedMs,
    totalMs: submitted.elapsedMs + result.elapsedMs, ownerPreserved: true };
}
const makePlan = (edits, mode, workers) => ({
  version: 1, maxParallel: workers, finalChecks,
  tasks: mode === 'one' ? [{ id: 'delivery', edits, writePaths: paths, checks: unit }]
    : edits.map((edit, i) => ({ id: i === 0 ? 'quote' : 'manifest', edits: [edit], writePaths: [edit.path], checks: [unit[i]] })),
});

const report = { version: 1, fixture: 'parcel-dispatch', startedAt: new Date().toISOString(), session, base: initial.head,
  environment: { node: process.version, git: git('--version'), os: platform(), arch: arch(),
    logicalCPUs: availableParallelism(), memoryMiB: Math.round(totalmem() / 1048576) }, cloud: { requested: values.chatgpt ?? false }, rounds: [] };
console.log('Benchmark evidence: ' + session);
let matched = knownEdits(reference);
if (values.chatgpt) {
  const start = performance.now();
  try {
    const repository = discover(owner);
    const scope = parseScope({ readPaths: [...paths, ...finalChecks], writePaths: paths, checks: unit, finalChecks,
      maxParallel: 1 }, repository);
    const goal = 'Author both changes as exactly one task with checks quote.test.mjs and manifest.test.mjs. '
      + 'Change only quote.mjs and manifest.mjs. Use the approved tests as requirements. The quote uses integer grams from 1 to 5000, '
      + 'integer cents, base 500 standard or 900 express, and adds 125 cents per started 500 gram block after the first. '
      + 'Reject invalid weights or services with RangeError. Summarize queued and dispatched separately, preserve queue order, '
      + 'ignore cancelled items, and return the first queued ID or null. Keep the existing exports and input immutable.';
    const proposal = await propose(planningContext(repository, goal, scope));
    const draftingMs = Math.round(performance.now() - start);
    const draft = compileDraft(repository, goal, scope, proposal, 'codex-chatgpt');
    assert.equal(draft.plan?.tasks.length, 1, 'Expected one authored delivery task');
    const authored = draft.plan.tasks[0].edits;
    assert.deepEqual([...authored.map(edit => edit.path)].sort(), [...paths].sort());
    const edits = paths.map(path => authored.find(edit => edit.path === path));
    const result = evaluate('chatgpt-single', makePlan(edits, 'one', 1));
    report.cloud = { requested: true, auth: 'ChatGPT sign-in', draftingMs, timeToVerifiedMs: draftingMs + result.totalMs, ...result };
    matched = edits;
  } catch (error) {
    report.cloud = { requested: true, result: 'not_verified', elapsedMs: Math.round(performance.now() - start),
      reason: String(error.message).slice(0, 500) };
  }
  json('cloud.json', report.cloud);
  console.log('Single Codex author: ' + report.cloud.result);
}
const modes = [['single-bundle', 'one', 1], ['serial-dag', 'dag', 1], ['parallel-dag', 'dag', 2]];
for (let i = 0; i < Number(values.rounds); i++) {
  const row = {};
  for (const [label, form, parallelism] of [...modes.slice(i % modes.length), ...modes.slice(0, i % modes.length)]) {
    row[label] = evaluate(label + '-' + (i + 1), makePlan(matched, form, parallelism));
    console.log(label + ' round ' + (i + 1) + ': ' + row[label].totalMs + ' ms');
  }
  report.rounds.push(row);
}
const trusted = knownEdits(reference);
const referenceResult = report.cloud.result === 'passed' && matched.some((edit, i) => edit.after !== trusted[i].after)
  ? evaluate('trusted-http', makePlan(trusted, 'one', 1)) : report.rounds[0]['single-bundle'];
const evidence = JSON.parse(readFileSync(referenceResult.evidence, 'utf8'));
for (const edit of trusted) assert.equal(readFileSync(join(evidence.cwd, edit.path), 'utf8'), edit.after);
const { createDispatchServer } = await import(pathToFileURL(join(evidence.cwd, 'service.mjs')).href);
const server = createDispatchServer([{ id: 'ready', status: 'queued' }, { id: 'sent', status: 'dispatched' }]);
await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
try {
  const base = 'http://127.0.0.1:' + server.address().port;
  assert.match(await (await fetch(base + '/', { signal: AbortSignal.timeout(5000) })).text(), /manifest-summary/);
  assert.match(await (await fetch(base + '/board.mjs', { signal: AbortSignal.timeout(5000) })).text(), /displaySummary/);
  assert.deepEqual(await (await fetch(base + '/quote?grams=501&service=express', { signal: AbortSignal.timeout(5000) })).json(), { cents: 1025 });
  assert.deepEqual(await (await fetch(base + '/manifest', { signal: AbortSignal.timeout(5000) })).json(), { queued: 1, dispatched: 1, next: 'ready' });
  report.http = { result: 'passed', checks: 4, commit: referenceResult.commit };
} finally { await new Promise(resolve => server.close(resolve)); }
const edit = trusted[1];
report.conflict = evaluate('conflict', { version: 1, maxParallel: 2, finalChecks, tasks: ['left','right'].map(id => ({
  id, writePaths: [edit.path], edits: [{ ...edit, after: '// ' + id + ' candidate\n' + edit.after }], checks: [unit[1]],
})) }, 'merge_conflict');
report.patchSource = report.cloud.result === 'passed' ? 'matched ChatGPT edit set' : 'reference fixture edit set';
report.finishedAt = new Date().toISOString();
report.medianMs = Object.fromEntries(modes.map(([name]) => {
  const times = report.rounds.map(row => row[name].totalMs).sort((a, b) => a - b);
  return [name, (times[Math.floor((times.length - 1) / 2)] + times[Math.floor(times.length / 2)]) / 2];
}));
json('report.json', report);
console.log(JSON.stringify({ report: join(session, 'report.json'), medians: report.medianMs, cloud: report.cloud.result, http: report.http.result }));
