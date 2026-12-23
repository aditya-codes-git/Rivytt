import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { parsePolicy } from '../src/contract.ts';
import { startDashboard } from '../src/dashboard/server.ts';
import { Journal } from '../src/scheduler/journal.ts';
import { parsePlan } from '../src/scheduler/plan.ts';

test('localhost dashboard guards controls and replays journal after browser and server disconnects', { timeout: 60000 }, async t => {
  const root = mkdtempSync(join(tmpdir(), 'rivytt-m8-'));
  const db = join(root, 'jobs.sqlite');
  const policyFile = join(root, 'policy.json');
  writeFileSync(policyFile, '{}');
  const policy = { version: 1, workspace: '.', localOnly: true, maxTimeoutMs: 15000, maxOutputBytes: 8192,
    commands: { hold: { executable: 'node', args: ['-e', "setTimeout(() => console.log('done'), 2300)"] } },
    checks: { verify: { command: { executable: 'node', args: ['-e', 'console.log(42)'] }, stdoutEquals: '42' } } };
  const task = (id: string, dependsOn: string[] = []) => ({ dependsOn, task: { version: 1, id, goal: '<b>Fixture text</b>', readPaths: [],
    writePaths: [], requiredCapabilities: ['command'], timeoutMs: 14000, checks: ['verify'], input: { adapter: 'deterministic', command: 'hold' } } });
  const parsed = parsePolicy(policy, policyFile);
  const journal = new Journal(db);
  let dashboard = await startDashboard({ db, port: 0 });
  let closed = false;
  t.after(async () => { if (!closed) await dashboard.close(); journal.close(); rmSync(root, { recursive: true, force: true, maxRetries: 8 }); });
  const run = journal.submit(parsePlan({ version: 1, maxParallel: 1, tasks: [task('first'), task('dependent', ['first'])] }, parsed),
    policy, policyFile, parsed.workspace);
  const get = (suffix: string) => fetch(dashboard.url + suffix);
  let session = await (await get('/api/session')).json();
  const route = '/api/runs/' + run;
  const control = (action: string, authorization = true, origin = dashboard.url) => fetch(dashboard.url + route + '/control/' + action, {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', ...(authorization && { 'X-Rivytt-Control': session.token }) }, body: '{}',
  });
  const state = async () => (await get(route)).json();
  const eventual = async (predicate: () => boolean | Promise<boolean>) => {
    for (let i = 0; i < 120; i++) { if (await predicate()) return; await delay(100); }
    assert.fail('Timed out waiting for dashboard state');
  };
  const home = await get('/');
  assert.match(home.headers.get('Content-Security-Policy')!, /frame-ancestors 'none'/);
  assert.match(await home.text(), /Dependency graph/);
  assert.equal((await get('/app.js')).status, 200);
  assert.equal((await get('/package.json')).status, 404);
  assert.equal((await get('/api/runs')).status, 200);
  assert.equal(await new Promise(resolve => {
    request(dashboard.url + '/api/session', { headers: { Host: 'untrusted.example' } }, res => { res.resume(); resolve(res.statusCode); }).end();
  }), 403);
  assert.equal((await control('start', false)).status, 403);
  assert.equal((await control('start', true, 'http://example.invalid')).status, 403);
  assert.equal(journal.status(run).attempts.length, 0);
  assert.deepEqual((await state()).graph.map((item: { dependsOn: string[] }) => item.dependsOn), [[], ['first']]);
  for (let i = 0; i < 95; i++) { journal.pause(run); journal.resume(run); }

  const connection = new AbortController();
  const feed = await fetch(dashboard.url + route + '/events?after=0', { signal: connection.signal });
  assert.match(feed.headers.get('Content-Type')!, /text\/event-stream/);
  const read = feed.body!.getReader();
  const decoder = new TextDecoder();
  let received = '';
  const until = async (reader: typeof read, predicate: (text: string) => boolean, buffer = '') => {
    while (!predicate(buffer)) {
      const chunk = await reader.read();
      assert.equal(chunk.done, false, buffer);
      buffer += decoder.decode(chunk.value, { stream: true });
    }
    return buffer;
  };
  assert.equal((await control('start')).status, 202);
  received = await until(read, output => output.includes('"kind":"attempt.started"'));
  assert.ok([...received.matchAll(/^id: (\d+)$/gm)].length > 190);
  const cursor = Number([...received.matchAll(/^id: (\d+)$/gm)].at(-1)![1]);
  connection.abort();
  assert.equal((await control('pause')).status, 200);
  await eventual(() => journal.status(run).state === 'paused');
  assert.deepEqual(journal.status(run).tasks.map(row => row.state), ['passed','pending']);
  const first = journal.status(run).attempts[0];
  const details = await (await get(route + '/attempts/' + first.id)).json();
  assert.match(details.log, /executor\.started/);
  assert.equal(details.worker.stdout.trim(), 'done');
  assert.equal(details.checks[0].status, 'passed');
  assert.equal((await control('resume')).status, 202);
  await eventual(() => journal.status(run).tasks[1].state === 'running');
  await dashboard.close();
  closed = true;
  dashboard = await startDashboard({ db, port: 0 });
  closed = false;
  session = await (await get('/api/session')).json();
  const secondConnection = new AbortController();
  const replay = await fetch(dashboard.url + route + '/events?after=0',
    { headers: { 'Last-Event-ID': String(cursor) }, signal: secondConnection.signal });
  const replayed = await until(replay.body!.getReader(), output => output.includes('"kind":"task.passed"') && output.includes('"task_id":"dependent"'));
  secondConnection.abort();
  const ids = [...replayed.matchAll(/^id: (\d+)$/gm)].map(match => Number(match[1]));
  assert.ok(ids.length > 0 && ids.every(id => id > cursor));
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(replayed.includes('run.paused'));
  assert.ok(replayed.includes('run.resumed'));
  await eventual(async () => (await state()).state === 'passed');
  assert.equal(journal.status(run).attempts.length, 2);
  const pending = journal.submit(parsePlan({ version: 1, tasks: [task('cancel-me'), task('never-start', ['cancel-me'])] }, parsed),
    policy, policyFile, parsed.workspace);
  const pendingControl = (action: string) => fetch(dashboard.url + '/api/runs/' + pending + '/control/' + action, { method: 'POST',
    headers: { Origin: dashboard.url, 'Content-Type': 'application/json', 'X-Rivytt-Control': session.token }, body: '{}' });
  assert.equal((await pendingControl('start')).status, 202);
  await eventual(() => journal.status(pending).attempts.some(row => row.phase === 'running'));
  const cancel = await pendingControl('cancel');
  assert.equal(cancel.status, 200);
  await eventual(() => ['cancelled','unresolved'].includes(journal.status(pending).state));
  assert.deepEqual(journal.status(pending).attempts.map(row => row.task_id), ['cancel-me']);
  assert.equal(journal.status(pending).tasks[1].state, 'cancelled');
});
