import assert from 'node:assert/strict';
import test from 'node:test';
import { count } from './api.mjs';
import { format } from './web.mjs';

test('Integrated behavior matches the requested release', () => assert.equal(format(count()), 'Items 2'));
