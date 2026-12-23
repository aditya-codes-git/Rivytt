import assert from 'node:assert/strict';
import test from 'node:test';
import { summarize } from './manifest.mjs';

const sample = Object.freeze([
  Object.freeze({ id: 'D1', status: 'dispatched' }),
  Object.freeze({ id: 'Q2', status: 'queued' }),
  Object.freeze({ id: 'C1', status: 'cancelled' }),
  Object.freeze({ id: 'Q1', status: 'queued' }),
]);
test('counts dispatch states without mutating the input', () => {
  assert.deepEqual(summarize(sample), { queued: 2, dispatched: 1, next: 'Q2' });
});
test('empty queue has no next dispatch', () => {
  assert.deepEqual(summarize([sample[0]]), { queued: 0, dispatched: 1, next: null });
  assert.deepEqual(summarize([]), { queued: 0, dispatched: 0, next: null });
});
