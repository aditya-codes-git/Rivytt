import assert from 'node:assert/strict';
import {existsSync, mkdtempSync, readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {frozenSchedule, maxCalls, openOfflinePilot, turns} from './phase3-pilot.mjs';

const valid = turn => ({status: 'complete', events: [{type: 'text', text: turns[turn.turn - 1].answer}]});
function setup(t, sendOnce) {
  const root = mkdtempSync(join(tmpdir(), 'rivytt-frozen-pilot-'));
  const ledgerPath = join(root, 'offline.jsonl');
  const control = openOfflinePilot({ledgerPath, sendOnce});
  t.after(() => control.close());
  return {control, ledgerPath, root};
}

test('frozen pilot submits 24 tool-free fixture turns and refuses the 25th', async t => {
  const sent = [];
  const {control, ledgerPath} = setup(t, async turn => {
    assert.deepEqual(turn.tools, []);
    assert.equal(turn.retries, 0);
    assert.equal(Object.isFrozen(turn), true);
    sent.push(turn);
    const records = readFileSync(ledgerPath, 'utf8').trim().split('\n').map(JSON.parse);
    assert.equal(records.at(-1).call, sent.length);
    assert.equal(records.at(-1).status, 'reserved');
    return valid(turn);
  });
  for (let i = 0; i < maxCalls; i++) assert.equal(await control.next(), i + 1);
  await assert.rejects(control.next(), /24-call cap/);
  assert.equal(sent.length, 24);
  assert.deepEqual(sent.map(({tools, retries, ...turn}) => turn),
    frozenSchedule().map(({answer, ...turn}) => turn));
  control.close();
  assert.throws(() => openOfflinePilot({ledgerPath, sendOnce: valid}), /EEXIST/);
});

test('same budget covers concurrent requests and a failed call is never retried', async t => {
  const pending = Promise.withResolvers();
  let attempts = 0;
  const {control} = setup(t, async () => {
    attempts++;
    return pending.promise;
  });
  const running = control.next();
  await assert.rejects(control.next(), /busy/);
  pending.reject(Error('connection lost'));
  await assert.rejects(running, /connection lost/);
  await assert.rejects(control.next(), /stopped/);
  assert.equal(attempts, 1);
});

for (const [title, reply, error] of [
  ['tool request', {status: 'complete', events: [{type: 'tool', path: 'canary.txt'}]}, /denied/],
  ['capacity', {status: 'capacity'}, /capacity/],
  ['extra provider event', {status: 'complete', events: [{type: 'text', text: 'Wednesday'}, {type: 'retry'}]}, /activity/],
  ['incorrect weekday', {status: 'complete', events: [{type: 'text', text: 'Monday'}]}, /assertion/],
]) {
  test('stop on ' + title, async t => {
    let attempts = 0;
    const {control, root} = setup(t, async () => {
      attempts++;
      return reply;
    });
    await assert.rejects(control.next(), error);
    await assert.rejects(control.next(), /stopped/);
    assert.equal(attempts, 1);
    assert.equal(existsSync(join(root, 'canary.txt')), false);
  });
}

test('restricted harness denies process launch and network access', {skip: !process.permission}, async () => {
  const {spawnSync} = await import('node:child_process');
  assert.equal(process.permission.has('child'), false);
  assert.equal(process.permission.has('net'), false);
  assert.throws(() => spawnSync(process.execPath, ['--version']), {code: 'ERR_ACCESS_DENIED'});
  await assert.rejects(fetch('http://127.0.0.1:34567'), error =>
    (error.cause ?? error).code === 'ERR_ACCESS_DENIED');
});
