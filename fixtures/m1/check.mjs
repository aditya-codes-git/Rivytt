import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

assert.equal(readFileSync(new URL('./value.txt', import.meta.url), 'utf8').trim(), 'Rivytt M1 fixture');
console.log('M1_FIXTURE_OK');
