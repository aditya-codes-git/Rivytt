import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import createDiagnostics from '../desktop/diagnostics.cjs';

const sample = { kind: 'error', type: 'TypeError', fingerprint: 'abcd1234' };

test('local diagnostics allow only metadata and bound fingerprints, rates and disk use', () => {
  const directory = mkdtempSync(join(tmpdir(), 'rivytt-diagnostics-'));
  let time = 0;
  const diagnostics = createDiagnostics(directory, { now: () => time, maxBytes: 2048 });
  assert.equal(diagnostics.lifecycle('shell-start'), true);
  assert.equal(diagnostics.lifecycle('secret-path-C:/private'), false);
  for (let index = 0; index < 5; index++) assert.equal(diagnostics.renderer({ ...sample, message: 'SECRET', url: 'https://private.invalid', stack: 'C:/private' }), true);
  assert.equal(diagnostics.renderer(sample), false);
  for (let minute = 1; minute <= 3; minute++) {
    time = minute * 60000;
    for (let index = 0; index < 5; index++) assert.equal(diagnostics.renderer(sample), true);
  }
  time += 60000;
  assert.equal(diagnostics.renderer(sample), false);
  assert.equal(diagnostics.renderer({ ...sample, fingerprint: 'SECRET' }), false);
  for (let index = 0; index < 140; index++) diagnostics.renderer({ ...sample, fingerprint: index.toString(16).padStart(8, '0') });
  const files = readdirSync(directory);
  assert.deepEqual(files.sort(), ['desktop-lifecycle.jsonl', 'desktop-lifecycle.jsonl.1']);
  for (const file of files) {
    assert.ok(statSync(join(directory, file)).size <= 2048);
    const text = readFileSync(join(directory, file), 'utf8');
    assert.doesNotMatch(text, /SECRET|private|https:|C:\//);
    for (const line of text.trim().split('\n')) assert.equal(JSON.parse(line).version, 1);
  }
  time = 86400000;
  assert.equal(diagnostics.renderer(sample), true);
});

test('disabled or unwritable diagnostics never block application work', () => {
  const directory = mkdtempSync(join(tmpdir(), 'rivytt-diagnostics-'));
  const disabled = createDiagnostics(directory, { enabled: false });
  assert.equal(disabled.lifecycle('shell-start'), false);
  assert.equal(disabled.renderer(sample), false);
  assert.deepEqual(readdirSync(directory), []);
  const blocked = join(directory, 'file');
  writeFileSync(blocked, 'occupied');
  assert.equal(createDiagnostics(blocked).lifecycle('shell-start'), false);
});

test('daily report and fingerprint caps reset without retaining unbounded keys', () => {
  const directory = mkdtempSync(join(tmpdir(), 'rivytt-diagnostics-'));
  let time = 0;
  const diagnostics = createDiagnostics(directory, { now: () => time });
  for (let index = 0; index < 128; index++) assert.equal(diagnostics.renderer({ ...sample, fingerprint: index.toString(16).padStart(8, '0') }), true);
  assert.equal(diagnostics.renderer({ ...sample, fingerprint: 'ffffffff' }), false);
  for (let index = 0; index < 72; index++) assert.equal(diagnostics.renderer({ ...sample, fingerprint: index.toString(16).padStart(8, '0') }), true);
  assert.equal(diagnostics.renderer({ ...sample, fingerprint: '00000000' }), false);
  time = 86400000;
  assert.equal(diagnostics.renderer({ ...sample, fingerprint: 'ffffffff' }), true);
});
