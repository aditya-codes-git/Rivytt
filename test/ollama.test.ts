import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parsePolicy, parseTask } from '../src/contract.ts';
import { fits, Ollama } from '../src/ollama/client.ts';
import { loopback } from '../src/ollama/config.ts';
import type { OllamaPolicy } from '../src/ollama/config.ts';
import { infer } from '../src/ollama/infer.ts';
import { Journal } from '../src/scheduler/journal.ts';
import { parsePlan } from '../src/scheduler/plan.ts';

const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const tag = 'fake-local:4b';
const digest = 'a'.repeat(64);
const model = { name: tag, digest, size: 128 * 1024 ** 2, details: { quantization_level: 'Q4' } };
const wireResult = { version: 1, value: 'port_busy' };
const hardware = () => ({ platform: process.platform, cores: 4, totalRamMiB: 16000, freeRamMiB: 12000, gpus: [] });

async function daemon(t: TestContext, options: { cloud?: boolean; mode?: 'good' | 'oom' | 'recover' | 'malformed' | 'remote' | 'disconnect'; changed?: boolean } = {}) {
  const attempts: number[] = [];
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    let payload: unknown;
    if (request.url === '/api/status') payload = { cloud: { disabled: options.cloud !== true } };
    else if (request.url === '/api/version') payload = { version: 'fixture-1' };
    else if (request.url === '/api/tags') payload = { models: [{ ...model, ...(options.changed && { digest: 'b'.repeat(64) }) }] };
    else if (request.url === '/api/show') payload = { capabilities: ['completion'], details: { format: 'gguf' }, model_info: { 'test.context_length': 4096 } };
    else if (request.url === '/api/ps') payload = { models: [] };
    else if (request.url === '/api/generate') {
      const input = JSON.parse(body);
      attempts.push(input.options.num_ctx);
      assert.equal(input.options.num_gpu, 0);
      assert.equal(input.stream, false);
      assert.equal(input.keep_alive, 0);
      if (options.mode === 'disconnect') { response.destroy(); return; }
      if (options.mode === 'oom' || (options.mode === 'recover' && attempts.length === 1)) {
        response.statusCode = 500;
        payload = { error: 'out of memory' };
      } else payload = { model: tag, done: true, done_reason: 'stop', response: options.mode === 'malformed' ? '{}' : JSON.stringify(wireResult),
        ...(options.mode === 'remote' && { remote_host: 'https://example.invalid' }) };
    } else { response.statusCode = 404; payload = { error: 'fixture request not supported' }; }
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify(payload));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const policy: OllamaPolicy = { host: `http://127.0.0.1:${address.port}`, memoryMiB: 2048,
    profile: { version: 1, server: 'fixture-1', backend: 'cpu', context: 2048,
      models: [{ tag, digest, qualified: ['summary'], medianMs: 100 }] } };
  return { policy, attempts };
}

const client = (policy: OllamaPolicy) => new Ollama(policy.host, AbortSignal.timeout(5000));

test('local routing rejects cloud-enabled daemons, changed digests, and unqualified work before generation', async t => {
  assert.throws(() => loopback('http://localhost:11434'));
  assert.throws(() => loopback('http://127.0.0.1:11434@remote.invalid'));
  const cloud = await daemon(t, { cloud: true });
  assert.equal((await infer(client(cloud.policy), cloud.policy, 'summary', 'fixture', undefined, hardware)).failure?.reason, 'local_server_policy_unverified');
  const changed = await daemon(t, { changed: true });
  assert.equal((await infer(client(changed.policy), changed.policy, 'summary', 'fixture', undefined, hardware)).failure?.reason, 'local_model_missing_or_changed');
  const local = await daemon(t);
  assert.equal((await infer(client(local.policy), local.policy, 'code', 'fixture', undefined, hardware)).failure?.reason, 'local_no_qualified_model');
  assert.deepEqual([...cloud.attempts, ...changed.attempts, ...local.attempts], []);
});

test('hardware and context guards block before load, and OOM only retries once at lower context', async t => {
  const failed = await daemon(t, { mode: 'oom' });
  const small = () => ({ ...hardware(), freeRamMiB: 1100 });
  assert.equal(fits(model.size, 2048, 2048, 'gpu', hardware()).allowed, false);
  assert.equal((await infer(client(failed.policy), failed.policy, 'summary', 'fixture', undefined, small)).failure?.reason, 'local_hardware_budget');
  assert.equal((await infer(client(failed.policy), failed.policy, 'summary', 'x'.repeat(2048), undefined, hardware)).failure?.reason, 'local_context_budget');
  assert.deepEqual(failed.attempts, []);
  assert.equal((await infer(client(failed.policy), failed.policy, 'summary', 'fixture', undefined, hardware)).failure?.reason, 'local_oom');
  assert.deepEqual(failed.attempts, [2048,1024]);
  const recovered = await daemon(t, { mode: 'recover' });
  const result = await infer(client(recovered.policy), recovered.policy, 'summary', 'fixture', undefined, hardware);
  assert.deepEqual(result.result, wireResult);
  assert.deepEqual(result.evidence.contexts, [2048,1024]);
  assert.equal(result.evidence.digest, digest);
});

test('malformed results fail and interrupted or remote generation is quarantined', async t => {
  for (const [mode, status] of [['malformed','failed'],['remote','unresolved'],['disconnect','unresolved']] as const) {
    const f = await daemon(t, { mode });
    const result = await infer(client(f.policy), f.policy, 'summary', 'fixture', undefined, hardware);
    assert.equal(result.failure?.status, status);
    assert.deepEqual(f.attempts, [2048]);
  }
});

const baseTask = { version: 1, id: 'model_task', goal: 'Classify fixture log.', readPaths: [], writePaths: [], requiredCapabilities: [],
  timeoutMs: 20000, checks: ['check'], input: { adapter: 'route', workload: 'summary' } };
function rawPolicy(directory: string, ollama: OllamaPolicy, localOnly: boolean) {
  return { version: 1, workspace: directory, localOnly, maxTimeoutMs: 20000, maxOutputBytes: 16384, ollama,
    commands: { basic: { executable: 'node', args: ['-e', 'process.exit(0)'] } },
    checks: { check: { verifyResult: true, command: { executable: 'node', args: ['-e',
      'const candidate=JSON.parse(process.env.RIVYTT_WORKER_RESULT); if(candidate)require("node:assert/strict").equal(candidate.value,"port_busy")'] } } } };
}

function execute(args: string[]) {
  return new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn(process.execPath, [cli, ...args], { windowsHide: true });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', data => stdout += data);
    child.stderr.setEncoding('utf8').on('data', data => stderr += data);
    const timer = setTimeout(() => child.kill('SIGKILL'), 35_000);
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('close', code => { clearTimeout(timer); resolve({ code, stdout, stderr }); });
  });
}

test('local-only scheduler runs verified Ollama and deterministic tasks with zero cloud attempts', { timeout: 45000 }, async t => {
  const f = await daemon(t);
  const dir = mkdtempSync(join(tmpdir(), 'rivytt-m5-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 6 }));
  const policy = join(dir, 'policy.json');
  const db = join(dir, 'tasks.sqlite');
  const filename = join(dir, 'plan.json');
  writeFileSync(policy, JSON.stringify(rawPolicy(dir, f.policy, true)));
  writeFileSync(filename, JSON.stringify({ version: 1, maxParallel: 1, tasks: [
    { task: baseTask },
    { dependsOn: ['model_task'], task: { ...baseTask, id: 'local_check', input: { adapter: 'route', workload: 'verify', command: 'basic' } } },
    { task: { ...baseTask, id: 'cloud_task', input: { adapter: 'route', workload: 'reasoning', expectedValue: 'fixture' } } },
  ] }));
  const submit = await execute(['schedule','submit','--db',db,'--policy',policy,'--plan',filename]);
  assert.equal(submit.code, 0, submit.stderr);
  const run = JSON.parse(submit.stdout).runId;
  const result = await execute(['schedule','work','--db',db,'--run',run]);
  assert.equal(result.code, 3, result.stderr || result.stdout);
  const report = JSON.parse(result.stdout);
  assert.deepEqual(report.unavailableTasks, ['cloud_task']);
  assert.deepEqual(report.tasks.map((task: { state: string }) => task.state), ['passed','passed','pending']);
  assert.equal(report.attempts.length, 2);
  const task = JSON.parse(readFileSync(report.attempts[0].artifact, 'utf8')).report;
  assert.equal(task.worker.inference.model, tag);
  assert.equal(task.checks[0].resultChecked, true);
  assert.equal(task.status, 'passed');
  assert.deepEqual(f.attempts, [2048]);
});

test('Ollama and Codex reserve independent single slots across runs in one journal', async t => {
  const f = await daemon(t);
  const dir = mkdtempSync(join(tmpdir(), 'rivytt-m5-reservations-'));
  const file = join(dir, 'policy.json');
  const raw = { ...rawPolicy(dir, f.policy, false), codex: { nodeEntry: 'synthetic-codex.mjs' } };
  const policy = parsePolicy(raw, file);
  assert.throws(() => parseTask({ ...baseTask, requiredCapabilities: ['reasoning'] }, policy), /Unsupported capability/);
  const graph = parsePlan({ version: 1, maxParallel: 3, tasks: [{ task: baseTask },
    { task: { ...baseTask, id: 'cloud_task', input: { adapter: 'route', workload: 'reasoning', expectedValue: 'fixture' } } }] }, policy);
  const journal = new Journal(join(dir, 'tasks.sqlite'));
  try {
    const first = journal.submit(graph, raw, file, dir);
    const second = journal.submit(graph, raw, file, dir);
    assert.ok(journal.claim(first, ['ollama']));
    assert.equal(journal.claim(second, ['ollama']), undefined);
    assert.ok(journal.claim(second, ['codex']));
    assert.equal(journal.claim(first, ['codex']), undefined);
    assert.equal(journal.status(first).attempts[0].task_id, 'model_task');
  } finally { journal.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('ChatGPT quota pauses the cloud task while Ollama finishes its verified work', { timeout: 45000 }, async t => {
  const f = await daemon(t);
  const dir = mkdtempSync(join(tmpdir(), 'rivytt-m5-capacity-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 6 }));
  const policy = join(dir, 'policy.json');
  const provider = join(dir, 'provider.mjs');
  const db = join(dir, 'tasks.sqlite');
  const filename = join(dir, 'plan.json');
  writeFileSync(provider, `
if (!process.argv.includes('forced_login_method="chatgpt"') || process.env.OPENAI_API_KEY) process.exit(9);
if (process.argv.includes('login')) console.error('Logged in using ChatGPT');
else {
  console.log(JSON.stringify({ type: 'turn.failed', error: { message: 'You have hit your usage limit.' } }));
  process.exitCode = 1;
}
`);
  writeFileSync(policy, JSON.stringify({ ...rawPolicy(dir, f.policy, false), codex: { nodeEntry: provider } }));
  writeFileSync(filename, JSON.stringify({ version: 1, maxParallel: 2, tasks: [
    { task: { ...baseTask, id: 'cloud', input: { adapter: 'route', workload: 'reasoning', expectedValue: 'fixture' } } },
    { task: baseTask },
  ] }));
  const submitted = await execute(['schedule','submit','--db',db,'--policy',policy,'--plan',filename]);
  assert.equal(submitted.code, 0, submitted.stderr);
  const result = await execute(['schedule','work','--db',db,'--run',JSON.parse(submitted.stdout).runId]);
  assert.equal(result.code, 3, result.stderr || result.stdout);
  const view = JSON.parse(result.stdout);
  assert.deepEqual(view.tasks.map((item: { state: string; reason: string | null }) => [item.state,item.reason]),
    [['blocked','blocked_capacity'],['passed',null]]);
  assert.equal(view.attempts.length, 2);
  assert.deepEqual(f.attempts, [2048]);
});
