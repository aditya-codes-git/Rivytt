import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';

const [workspace, path, before, after] = process.argv.slice(2);
const file = join(workspace, path);
const source = await readFile(file, 'utf8');
assert.equal(source.split(before).length, 2, 'Fixture input must match exactly once');
await setTimeout(300);
await writeFile(file, source.replace(before, after));
