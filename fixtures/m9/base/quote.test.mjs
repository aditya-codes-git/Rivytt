import assert from 'node:assert/strict';
import test from 'node:test';
import { quoteCents } from './quote.mjs';

test('standard and express base prices use integer cents', () => {
  assert.equal(quoteCents(1, 'standard'), 500);
  assert.equal(quoteCents(500, 'express'), 900);
});
test('each started 500 gram block adds 125 cents', () => {
  assert.equal(quoteCents(501, 'standard'), 625);
  assert.equal(quoteCents(1000, 'express'), 1025);
  assert.equal(quoteCents(5000, 'express'), 2025);
});
test('rejects invalid weight and service', () => {
  for (const weight of [0, 5001, -1, 1.5, Infinity, NaN, '500']) {
    assert.throws(() => quoteCents(weight, 'standard'), RangeError);
  }
  assert.throws(() => quoteCents(500, 'overnight'), RangeError);
});
