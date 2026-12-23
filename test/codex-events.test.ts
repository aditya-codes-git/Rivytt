import assert from 'node:assert/strict';
import test from 'node:test';
import { CodexEvents } from '../src/codex-events.ts';

const started = [{ type: 'thread.started', thread_id: 'fixture' }, { type: 'turn.started' }];
const message = { type: 'item.completed', item: { id: 'i1', type: 'agent_message', text: '{"version":1,"value":"café"}' } };
const completed = { type: 'turn.completed' };
function events(...values: unknown[]) { return Buffer.from(values.map(value => JSON.stringify(value)).join('\n')); }

test('incremental Codex JSONL preserves UTF-8 and unknown event types through duplicate delivery', () => {
  const stream = new CodexEvents();
  const input = events(...started, { type: 'future.progress', token: 'private' }, message, message, completed, completed);
  for (const byte of input) stream.push(Buffer.from([byte]));
  assert.deepEqual(stream.finish(0), { result: { version: 1, value: 'café' } });
  assert.deepEqual(stream.events.map(event => event.type), ['thread.started', 'turn.started', 'future.progress', 'item.completed', 'turn.completed']);
  assert.deepEqual(stream.events[2], { kind: 'unknown', type: 'future.progress' });
});

test('Codex rejects malformed, oversized, misplaced and conflicting events', () => {
  for (const input of [Buffer.from('{broken\n'), Buffer.alloc(65537, 65), Buffer.from([0xff, 10]),
    events(...started, message, { ...message, item: { ...message.item, text: 'conflict' } }, completed),
    events(...started, completed, message, { type: 'future.flush' })]) {
    assert.throws(() => { const stream = new CodexEvents(); stream.push(input); stream.finish(0); });
  }
});

test('Codex acceptance requires terminal success, exit zero and a valid result', () => {
  for (const [exit, entries, reason] of [
    [0, [...started, message], 'codex_incomplete_turn'],
    [12, [...started, message, completed], 'codex_exit_nonzero'],
    [0, [...started, { ...message, item: { ...message.item, text: '{"value":"claimed"}' } }, completed], 'codex_invalid_result'],
  ] as const) {
    const stream = new CodexEvents();
    stream.push(events(...entries));
    assert.deepEqual(stream.finish(exit), { reason });
  }
});

test('Codex auth and capacity failures stay distinct from arbitrary worker claims', () => {
  for (const [detail, expected] of [
    ['Not logged in. Run codex login.', 'blocked_auth'],
    ['You have hit your usage limit.', 'blocked_capacity'],
  ]) {
    const stream = new CodexEvents();
    stream.push(events(...started, { type: 'turn.failed', error: { message: detail } }));
    assert.deepEqual(stream.finish(1), { blocked: expected });
  }
  assert.deepEqual(new CodexEvents().finish(1, 'Error: Run `codex login`'), { blocked: 'blocked_auth' });
});
