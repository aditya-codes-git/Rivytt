import assert from 'node:assert/strict';
import test from 'node:test';
import { format } from './web.mjs';

test('UI formats the baseline count', () => assert.match(format(1), /^(Count|Items) 1$/));
