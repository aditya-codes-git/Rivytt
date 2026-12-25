import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { suggestRanges, previewRange } from '../desktop/context.mjs';
import { validateCommand } from '../desktop/commands.cjs';
import Conversations from '../desktop/conversations.cjs';
import workspace from '../desktop/workspace.cjs';
import { approveContext } from '../desktop/context.mjs';

test('revocation wins over an approval still awaiting its worker', async () => {
  const root = mkdtempSync(resolve('.desktop/p03-approval-race-'));
  const conversations = new Conversations(join(root, 'history.json')), row = conversations.create(root);
  let finish;
  const api = workspace({ conversations, profiles: () => ({ fixture: { account: 'fixture' } }), operation: async input => {
    const grant = approveContext(root, input.input, input.recipient, input.revision);
    return new Promise(resolve => { finish = () => resolve(grant); });
  } });
  const approval = api({ version: 1, action: 'context-approve', id: row.id, profile: 'fixture', revision: 0, selection: { ranges: [] } });
  await api({ version: 1, action: 'context-revoke', id: row.id });
  finish(); await assert.rejects(approval, /changed during approval/);
  assert.equal(row.contextGrant, undefined);
  assert.equal(row.contextRevision, 1);
  assert.equal((await api({ version: 1, action: 'context-state', id: row.id, profile: 'fixture' })).approved, false);
});

test('context command schemas bound nested ranges, revision and exclusions before dispatch', () => {
  const command = { version: 1, action: 'context-approve', id: 'fixture', profile: 'one', revision: 0,
    selection: { ranges: [{ path: 'app.js', startLine: 1, endLine: 2, fileHash: 'a'.repeat(64), rangeHash: 'b'.repeat(64) }] } };
  assert.deepEqual(validateCommand(command), command);
  const legacy = { action: 'context', id: 'fixture', selection: {} };
  assert.equal(validateCommand(legacy), legacy);
  for (const range of [{ ...command.selection.ranges[0], startLine: 0 }, { ...command.selection.ranges[0], fileHash: 'forged' }, { ...command.selection.ranges[0], body: 'unexpected' }]) {
    assert.throws(() => validateCommand({ ...command, selection: { ranges: [range] } }));
  }
  assert.throws(() => validateCommand({ ...command, revision: -1 }));
  assert.throws(() => validateCommand({ ...command, selection: { ranges: Array(25).fill(command.selection.ranges[0]) } }));
  assert.throws(() => validateCommand({ version: 1, action: 'context-revoke', id: 'fixture', excluded: Array(201).fill('app.js') }));
  assert.throws(() => validateCommand({ version: 1, action: 'context-preview', id: 'fixture', requestId: randomUUID(), range: null }));
});

test('published selection fixtures find relevant lines in the first three suggestions', () => {
  const cases = JSON.parse(readFileSync(resolve('fixtures/p03/context-quality.json'), 'utf8'));
  const results = [];
  for (const item of cases) {
    const project = mkdtempSync(resolve('.desktop/p03-quality-'));
    for (const [path, text] of Object.entries({ ...item.files, '.env': 'TOKEN=never-send', 'private.js': 'const password="dummy-secret-not-for-model";' })) {
      const full = join(project, path); mkdirSync(dirname(full), { recursive: true }); writeFileSync(full, text);
    }
    const start = performance.now(), result = suggestRanges(project, item.query);
    const hit = result.ranges.slice(0, 3).some(range => range.path === item.expected && range.startLine <= item.line && range.endLine >= item.line);
    results.push({ name: item.name, hit, durationMs: performance.now() - start, unsearched: result.unsearched });
    assert.ok(hit, item.name + ' expected ' + item.expected);
    assert.doesNotMatch(JSON.stringify(result), /never-send|dummy-secret/);
    assert.ok(!suggestRanges(project, item.query, [item.expected]).ranges.some(range => range.path === item.expected));
  }
  mkdirSync(resolve('.desktop/p03-completion'), { recursive: true });
  writeFileSync(resolve('.desktop/p03-completion/selection-quality.json'), JSON.stringify({ topK: 3, cases: results, hits: results.filter(item => item.hit).length, total: results.length }, null, 2));
});

test('bounded search exposes omissions and manual preview can reach an unsearched file', () => {
  const project = mkdtempSync(resolve('.desktop/p03-omissions-'));
  for (let index = 0; index < 70; index++) writeFileSync(join(project, 'file-' + String(index).padStart(3, '0') + '.js'), index === 69 ? 'export function rareSymbol() {}' : '// unrelated');
  const result = suggestRanges(project, 'rareSymbol');
  assert.equal(result.ranges.length, 0); assert.equal(result.unsearched, 6);
  assert.match(previewRange(project, { path: 'file-069.js', startLine: 1, endLine: 1 }).text, /rareSymbol/);
  mkdirSync(resolve('.desktop/p03-completion'), { recursive: true });
  writeFileSync(resolve('.desktop/p03-completion/omission-quality.json'), JSON.stringify({ files: 70, unsearched: result.unsearched, manualPreviewPassed: true }, null, 2));
});
