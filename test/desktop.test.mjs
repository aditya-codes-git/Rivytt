import assert from 'node:assert/strict';
import { fork, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, renameSync, realpathSync } from 'node:fs';
import { resolve, join, sep } from 'node:path';
import test from 'node:test';
import RunStore from '../desktop/store.cjs';
import { guidedScope, inspectProject } from '../desktop/project.mjs';
import { parseScope } from '../src/planner/draft.ts';
import { discover } from '../src/planner/repository.ts';
import { createHash } from 'node:crypto';

function node(args, expected = 0) {
  const result = spawnSync(process.execPath, args, { encoding: 'utf8', windowsHide: true, timeout: 150000 });
  assert.equal(result.status, expected, result.stderr || result.stdout || String(result.error));
  return result.stdout.trim();
}
function operation(message) {
  return new Promise((resolveResult, reject) => {
    const child = fork(resolve('desktop/operation.mjs'), [], { execArgv: [], windowsHide: true, stdio: ['ignore','ignore','pipe','ipc'] });
    let diagnostic = '';
    child.stderr.on('data', bytes => diagnostic = (diagnostic + bytes).slice(-2048));
    const timer = setTimeout(() => { child.kill(); reject(new Error('Operation timed out')); }, 150000);
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('exit', code => { clearTimeout(timer); if (code) reject(new Error(diagnostic)); });
    child.once('message', response => { clearTimeout(timer); response.error ? reject(new Error(response.error)) : resolveResult(response.result); });
    child.send(message);
  });
}

test('private edits keep Antigravity reply separate from replacement source', {timeout: 20000}, async () => {
  const root = mkdtempSync(resolve('.desktop/private-edit-reply-'));
  const result = await operation({action: 'private-edit', source: {path: 'app.js', text: '// Original'},
    instruction: 'Fix app.js in the index.html preview', revision: 'fixture',
    profile: {provider: 'antigravity', account: createHash('sha256').update('fixture@example.invalid').digest('hex'),
      launcher: {executable: process.execPath, args: [resolve('test/p02-google.mjs'), join(root,'calls'), '--visual']}},
  });
  assert.equal(result.text, "document.querySelector('button').onclick=e=>e.target.textContent='Updated';");
  assert.equal(result.finalReply, 'The button now shows **Updated** when clicked.');
  assert.equal(readFileSync(join(root,'calls'),'utf8'),'1');
});

test('guided discovery, scope validation and persisted history preserve native capabilities', { timeout: 30000 }, () => {
  const directory = mkdtempSync(resolve('.desktop/discovery-')), owner = join(directory, 'owner');
  node(['fixtures/m3/create.mjs', owner]);
  const found = inspectProject(owner);
  assert.equal(found.dirty, true);
  assert.ok(found.files.includes('api.mjs'));
  assert.ok(found.checks.includes('api.test.mjs'));
  assert.ok(!found.files.includes('owner-untracked.txt'));
  const repo = discover(owner);
  const input = { writePaths: ['api.mjs'], readPaths: ['api.mjs'], checks: ['api.test.mjs'], newPaths: ['notes.txt'] };
  const scope = guidedScope(input);
  assert.deepEqual(scope.readPaths, ['api.mjs']);
  assert.equal(parseScope(scope, repo).allowDelete, false);
  assert.throws(() => parseScope(guidedScope({ ...input, newPaths: ['../outside.mjs'] }), repo));
  assert.throws(() => parseScope(guidedScope({ ...input, checks: [] }), repo));
  assert.throws(() => parseScope(guidedScope({ ...input, readPaths: ['.env'] }), repo));
  const file = join(directory, 'recent.json'), store = new RunStore(file);
  const first = store.remember('state', join(directory, 'run'), 'Fix item count');
  store.remember('state', join(directory, 'run'), 'Updated task name');
  assert.equal(store.list().length, 1);
  assert.equal(new RunStore(file).get(first.id).title, 'Updated task name');
  assert.ok(!Object.hasOwn(store.list()[0], 'path'));
  assert.throws(() => store.get('../../outside'));
});

test('desktop operations create, review, publish, export and restore a verified project without owner edits', { timeout: 240000 }, async () => {
  const directory = mkdtempSync(resolve('.desktop/lifecycle-')), owner = join(directory, 'owner');
  node(['fixtures/m3/create.mjs', owner]);
  const snapshot = () => ['api.mjs', 'web.mjs', 'owner-notes.txt', 'owner-untracked.txt', '.git/index'].map(file => readFileSync(join(owner, file)).toString('base64'));
  const before = snapshot();
  const draft = await operation({ action: 'draft', repository: owner, projects: join(directory, 'projects'),
    goal: 'Use the updated item count and label.', proposal: JSON.parse(readFileSync('fixtures/m4/proposal.json', 'utf8')),
    selection: { writePaths: ['api.mjs','web.mjs'], readPaths: [], newPaths: ['notes.txt'],
      checks: ['api.test.mjs','web.test.mjs','integration.test.mjs','release.test.mjs'] } });
  assert.ok(draft.plan.quality);
  const submitted = await operation({ action: 'submit-draft', file: draft.file, directory: draft.directory });
  const state = submitted.directory;
  const call = (action, args = [], code = 0) => JSON.parse(node(['src/cli.ts','git',action,'--state',state,...args], code));
  const refused = join(directory, 'unpublished.zip');
  await assert.rejects(operation({ action: 'export', path: state, destination: refused }), /Publish a verified result/);
  assert.equal(existsSync(refused), false);
  assert.equal(call('work', [], 3).state, 'review_required');
  for (const task of draft.plan.tasks) {
    const packet = call('review', ['--task', task.id]);
    const receipt = join(directory, task.id + '.receipt.json');
    writeFileSync(receipt, JSON.stringify({ task: task.id, commit: packet.commit, packetHash: packet.packetHash,
      reviewer: 'Independent lifecycle fixture', verdict: 'approved', notes: 'Checked exact fixture diff, requested count and label, and frozen checks.' }));
    call('review', ['--task',task.id,'--receipt',receipt]);
  }
  const gated = call('work', [], 3);
  assert.equal(gated.state, 'approval_required');
  call('approve', ['--commit',gated.commit]);
  const passed = call('work');
  assert.equal(passed.commit, passed.branchHead);
  const exported = await operation({ action: 'export', path: state, destination: join(directory, 'result.zip') });
  assert.equal(exported.commit, passed.commit);
  assert.equal(readFileSync(exported.file).subarray(0, 2).toString(), 'PK');
  await assert.rejects(operation({ action: 'export', path: state, destination: exported.file }), /exist/i);
  const archived = await operation({ action: 'backup', path: state, kind: 'state', destination: join(directory,'backup') });
  const verified = await operation({ action: 'verify-backup', path: archived.archive });
  assert.equal(verified.original, state);
  await assert.rejects(operation({ action: 'restore', path: archived.archive, destination: state }), /unoccupied/);
  assert.ok(realpathSync(state).startsWith(realpathSync(directory) + sep));
  renameSync(state, state + '-retained');
  const restored = await operation({ action: 'restore', path: archived.archive, destination: state });
  assert.equal(restored.restored, state);
  assert.deepEqual(snapshot(), before);
  const evidence = { passed: true, state, archive: archived.archive, export: exported.file, originalPreserved: true, commit: passed.commit };
  writeFileSync('.desktop/verification/usable-lifecycle.json', JSON.stringify(evidence,null,2));
});
