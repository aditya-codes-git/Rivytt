import assert from 'node:assert/strict';
import {test} from 'node:test';
import {verifySoak} from './phase3-soak-status.mjs';

function completeReceipt() {
  return {
    status: 'passed', revision: '1'.repeat(40), sourceDigest: '2'.repeat(64), full: true, minutes: 120,
    docker: true, finishedAt: '2026-12-30T12:00:00.000Z', baseline: {coreBytes: 1000},
    counters: {calls: 100, duplicateEffects: 0, lostEdits: 0, orphanLeases: 0, leakedSecrets: 0,
      coreCrashes: 2, recoveredLeases: 2, interrupted: 10},
    samples: Array.from({length: 100}, (_, cycle) => ({
      cycle, elapsedMs: cycle * 72000, controls: Array(8).fill(20),
      discoveryMs: cycle % 4 === 0 ? 300 : null, coreBytes: 1100,
    })),
    summary: {elapsedMs: 7200000, controlP95Ms: 20, largeP95Ms: 300, peakCoreGrowthBytes: 100},
  };
}

test('independent verifier accepts complete two-hour evidence', () => {
  assert.equal(verifySoak(completeReceipt()).verdict, 'passed');
});
test('running and preview receipts never count as passes', () => {
  for (const status of ['running', 'preview-passed']) {
    assert.equal(verifySoak({...completeReceipt(), status}).verdict, 'pending');
  }
});
test('recomputes latency and rejects short, incomplete or unsafe receipts', () => {
  for (const mutate of [
    r => {r.summary.elapsedMs = 7150000;},
    r => {r.samples[0].coreBytes = null;},
    r => {r.counters.orphanLeases = 1;},
    r => {r.summary.controlP95Ms = 1;},
    r => {r.docker = false;},
    r => {r.finishedAt = null;},
  ]) {
    const receipt = completeReceipt();
    mutate(receipt);
    assert.equal(verifySoak(receipt).verdict, 'failed');
  }
});
