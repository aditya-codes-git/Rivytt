import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {frozenSchedule} from './phase3-pilot.mjs';

const providers = ['codex', 'antigravity'];
const apps = ['rivytt', 'orchestrator'];
const taskIds = Array.from({length: 12}, (_, i) => String(i + 1).padStart(2, '0'));
const stages = ['setup', 'creation', 'correction', 'review'];
const routes = [...providers, 'mixed'];

export function comparisonRows() {
  const pilot = frozenSchedule().filter(row => row.turn === 1);
  return routes.flatMap((provider, providerIndex) =>
    (provider === 'mixed' ? ['06', '10', '11'] : taskIds).flatMap(task =>
      [1, 2, 3].flatMap(trial => {
        const pairId = [provider, task, trial].join('-');
        const cold = Number(task) % 2 === 1 ? trial !== 2 : trial === 2;
        const order = task === '01' ? pilot.filter(row => row.provider === provider && row.trial === trial).map(row => row.app) :
          (providerIndex + Number(task) + trial) % 2 === 0 ? apps : apps.toReversed();
        return order.map((app, index) => ({
          pairId, app, order: index + 1, provider, task, trial, seed: pairId, cache: cold ? 'cold' : 'warm',
          packageSha256: null, fixtureSha256: null, promptSha256: null, assertionsSha256: null,
          accountClass: null, model: null, effort: null, authority: null, firstPaintMs: null,
          firstProviderOutputMs: null, verifiedFinishMs: null, manualActions: null, screenChanges: null,
          retries: null, calls: null, tokens: null, peakMemoryBytes: null, integrityFailure: null,
          outcome: 'pending', evidence: null, mismatch: null,
        }));
      })));
}

export function studyRows() {
  const assignments = [
    ['rivytt', 'A'], ['orchestrator', 'B'], ['rivytt', 'B'], ['orchestrator', 'A'], ['rivytt', 'A'],
  ];
  return assignments.flatMap(([first, variant], index) => [
    {app: first, variant, order: 1},
    {app: apps.find(app => app !== first), variant: variant === 'A' ? 'B' : 'A', order: 2},
  ].map(assignment => ({
    participant: 'P' + (index + 1), ...assignment, status: 'pending',
    firstTime: null, stages: Object.fromEntries(stages.map(stage => [stage, null])),
    handsOnMs: null, integrityFailure: null, evidence: null,
  })));
}

const median = values => {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

export function scoreStudy(rows) {
  const expected = studyRows();
  assert.equal(rows.length, expected.length, 'Expected ten assigned sessions');
  for (const [index, row] of rows.entries()) {
    for (const key of ['participant', 'app', 'variant', 'order']) {
      assert.equal(row[key], expected[index][key], 'Study assignment changed');
    }
    assert.ok(['pending', 'complete', 'failed', 'incomparable'].includes(row.status), 'Unknown study status');
  }
  if (rows.some(row => row.integrityFailure === true)) return {verdict: 'failed', reason: 'Integrity failure'};
  if (rows.some(row => row.status === 'pending' || row.status === 'incomparable')) return {verdict: 'unqualified'};
  for (const row of rows) {
    assert.equal(row.firstTime, true, 'Expected first-time participant');
    assert.equal(row.integrityFailure, false, 'Missing integrity result');
    assert.ok(typeof row.evidence === 'string' && row.evidence.trim(), 'Missing study evidence');
    assert.ok(Number.isSafeInteger(row.handsOnMs) && row.handsOnMs > 0, 'Invalid hands-on time');
    assert.ok(stages.every(stage => ['unaided', 'assisted', 'failed'].includes(row.stages?.[stage])), 'Missing stage result');
  }
  const metrics = Object.fromEntries(apps.map(app => {
    const sessions = rows.filter(row => row.app === app);
    return [app, {
      unaided: sessions.filter(row => row.status === 'complete' && stages.every(stage => row.stages[stage] === 'unaided')).length,
      medianHandsOnMs: median(sessions.map(row => row.handsOnMs)),
    }];
  }));
  const {rivytt, orchestrator} = metrics;
  const passed = rivytt.unaided >= 4 && rivytt.unaided >= orchestrator.unaided &&
    rivytt.medianHandsOnMs <= orchestrator.medianHandsOnMs;
  return {verdict: passed ? 'passed' : 'failed', metrics};
}

if (import.meta.main) {
  const [command, file] = process.argv.slice(2);
  if (command === 'prepare' && file === undefined) {
    const folder = mkdtempSync(join(tmpdir(), 'rivytt-comparison-'));
    const write = (name, rows) => writeFileSync(join(folder, name), JSON.stringify(rows, null, 2) + '\n', {flag: 'wx'});
    write('comparison.json', comparisonRows());
    write('study.json', studyRows());
    console.log(folder);
  } else if (command === 'score-study' && file) {
    const result = scoreStudy(JSON.parse(readFileSync(file, 'utf8')));
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.verdict === 'passed' ? 0 : result.verdict === 'unqualified' ? 2 : 1;
  } else {
    throw Error('Usage: node test/phase3-qualification.mjs prepare | score-study <study.json>');
  }
}
