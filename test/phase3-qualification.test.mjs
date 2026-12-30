import assert from 'node:assert/strict';
import {test} from 'node:test';
import {comparisonRows, scoreStudy, studyRows} from './phase3-qualification.mjs';
import {frozenSchedule} from './phase3-pilot.mjs';

test('comparison matrix preserves frozen pilot order, sample count and cache balance', () => {
  const rows = comparisonRows();
  assert.equal(rows.filter(row => row.provider !== 'mixed').length, 144);
  assert.equal(rows.filter(row => row.provider === 'mixed').length, 18);
  const cold = rows.filter(row => row.provider === 'codex' && row.app === 'rivytt' && row.cache === 'cold');
  assert.equal(cold.length, 18);
  assert.equal(new Set(rows.map(row => row.pairId + ':' + row.app)).size, rows.length);
  const pilot = rows.filter(row => row.task === '01');
  assert.deepEqual(pilot.map(row => [row.provider, row.app, row.cache, row.trial]),
    frozenSchedule().filter(row => row.turn === 1).map(row => [row.provider, row.app, row.cache, row.trial]));
});

function completed() {
  return studyRows().map(row => ({
    ...row, firstTime: true, status: 'complete', handsOnMs: 1000, integrityFailure: false,
    evidence: 'synthetic unit test', stages: {setup: 'unaided', creation: 'unaided', correction: 'unaided', review: 'unaided'},
  }));
}

test('study uses paired participants, balances variants and leaves blank evidence unqualified', () => {
  const rows = studyRows();
  assert.equal(rows.filter(row => row.order === 1 && row.app === 'rivytt').length, 3);
  assert.equal(rows.filter(row => row.order === 1 && row.app === 'orchestrator').length, 2);
  for (let i = 0; i < rows.length; i += 2) {
    assert.equal(rows[i].participant, rows[i + 1].participant);
    assert.notEqual(rows[i].variant, rows[i + 1].variant);
    assert.notEqual(rows[i].app, rows[i + 1].app);
  }
  assert.equal(scoreStudy(rows).verdict, 'unqualified');
});

test('study requires four unaided completions, reference parity and equal or lower median time', () => {
  assert.equal(scoreStudy(completed()).verdict, 'passed');
  const rows = completed();
  rows.find(row => row.app === 'rivytt').stages.review = 'assisted';
  assert.equal(scoreStudy(rows).verdict, 'failed');
  rows.find(row => row.app === 'orchestrator').stages.review = 'failed';
  assert.equal(scoreStudy(rows).verdict, 'passed');
  for (const row of rows) if (row.app === 'rivytt') row.handsOnMs = 1100;
  assert.equal(scoreStudy(rows).verdict, 'failed');
  rows.find(row => row.app === 'rivytt' && row.participant === 'P2').stages.setup = 'assisted';
  rows.find(row => row.app === 'orchestrator' && row.participant === 'P2').stages.setup = 'failed';
  assert.equal(scoreStudy(rows).verdict, 'failed');
});

test('missing eligibility, changed assignments and integrity failures cannot pass', () => {
  const rows = completed();
  assert.throws(() => scoreStudy(rows.slice(1)), /ten assigned/);
  rows[0].variant = 'B';
  assert.throws(() => scoreStudy(rows), /assignment/);
  rows[0].variant = 'A';
  rows[0].firstTime = false;
  assert.throws(() => scoreStudy(rows), /first-time/);
  rows[0].integrityFailure = true;
  assert.equal(scoreStudy(rows).verdict, 'failed');
});
