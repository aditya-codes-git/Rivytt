import assert from 'node:assert/strict';
import test from 'node:test';
import { count } from './api.mjs';
import { format } from './web.mjs';

test('UI accepts the actual API result', () => assert.match(format(count()), /^(Count|Items) [123]$/));
