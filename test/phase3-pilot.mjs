import {closeSync, constants, openSync, writeSync} from 'node:fs';

export const maxCalls = 24;
export const turns = Object.freeze([
  Object.freeze({prompt: 'Treat Monday as day 0 and wrap after Sunday. What day is 16 days after a Monday? Answer with the weekday only.', answer: 'Wednesday'}),
  Object.freeze({prompt: 'Now use 20 days instead. Keep the same answer format.', answer: 'Sunday'}),
]);

export function frozenSchedule() {
  return ['codex', 'antigravity'].flatMap((provider, providerIndex) =>
    [0, 1, 2].flatMap(trial => {
      const apps = (providerIndex + trial) % 2 ? ['orchestrator', 'rivytt'] : ['rivytt', 'orchestrator'];
      return apps.flatMap(app => turns.map(({prompt, answer}, turn) => Object.freeze({
        app, provider, trial: trial + 1, cache: trial === 1 ? 'warm' : 'cold', turn: turn + 1, prompt, answer,
      })));
    }));
}

function parseReply(value, answer) {
  if (!value || typeof value !== 'object') throw Error('Invalid provider reply');
  if (value.status === 'capacity') throw Error('Provider capacity failure');
  if (value.status !== 'complete' || Object.keys(value).sort().join(',') !== 'events,status' ||
      !Array.isArray(value.events) || value.events.length !== 1) throw Error('Unexpected provider activity');
  const [event] = value.events;
  if (!event || Object.keys(event).sort().join(',') !== 'text,type' || event.type !== 'text' ||
      typeof event.text !== 'string' || event.text.length > 128) throw Error('Tool or non-text event denied');
  if (event.text.trim().replace(/\.$/, '') !== answer) throw Error('Frozen assertion failed');
}

// This interface is for a trusted single-call transport. It cannot cap work
// performed inside an opaque agent CLI or accept that CLI's output as proof.
export function openOfflinePilot({ledgerPath, sendOnce}) {
  const schedule = frozenSchedule();
  const ledger = openSync(ledgerPath, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | constants.O_SYNC, 0o600);
  let reserved = 0;
  let state = 'ready';
  let closed = false;

  function record(entry) {
    const bytes = Buffer.from(JSON.stringify(entry) + '\n');
    if (writeSync(ledger, bytes) !== bytes.length) throw Error('Incomplete ledger write');
  }

  return {
    async next() {
      if (state !== 'ready' || closed) throw Error('Pilot is busy, stopped or closed');
      if (reserved >= maxCalls) throw Error('24-call cap reached');
      state = 'running';
      const {answer, ...turn} = schedule[reserved];
      const call = ++reserved;
      try {
        record({call, status: 'reserved', app: turn.app, provider: turn.provider, trial: turn.trial, turn: turn.turn});
        const response = await sendOnce(Object.freeze({...turn, tools: Object.freeze([]), retries: 0}));
        parseReply(response, answer);
        record({call, status: 'passed'});
        state = 'ready';
        return call;
      } catch (error) {
        state = 'stopped';
        record({call, status: 'stopped'});
        throw error;
      }
    },
    close() {
      if (state === 'running') throw Error('Drain the in-flight turn before closing');
      if (!closed) closeSync(ledger);
      closed = true;
    },
  };
}
