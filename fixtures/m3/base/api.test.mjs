import assert from 'node:assert/strict';
import test from 'node:test';
import { count } from './api.mjs';

test('API returns a supported count', () => assert.ok([1, 2, 3].includes(count())));
