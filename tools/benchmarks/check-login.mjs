import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chatgptEnvironment } from '../../src/codex-auth.ts';

const [profile] = process.argv.slice(2);
assert.ok(process.argv.length === 3 && ['primary', 'secondary'].includes(profile), 'Choose one profile: primary or secondary');
const env = chatgptEnvironment();
if (profile === 'secondary') {
  assert.ok(env.LOCALAPPDATA, 'The secondary fixture profile requires Windows LOCALAPPDATA');
  env.CODEX_HOME = join(env.LOCALAPPDATA, 'Rivytt', 'codex-fixture-secondary');
}
const secondaryHome = env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Rivytt', 'codex-fixture-secondary');
if (profile === 'primary' && env.CODEX_HOME && secondaryHome) {
  assert.notEqual(env.CODEX_HOME.toLowerCase(), secondaryHome.toLowerCase(), 'Select the original Codex profile for the primary run');
}
if (profile === 'secondary') {
  assert.ok(existsSync(join(env.CODEX_HOME, 'auth.json')), 'Complete official Codex sign-in for the secondary fixture profile first');
}
const codex = join(env.APPDATA ?? '', 'npm', 'node_modules', '@openai', 'codex', 'bin', 'codex.js');
assert.ok(existsSync(codex), 'The installed Codex npm CLI entry was not found');
const launcher = profile === 'secondary' ? fileURLToPath(new URL('./secondary-codex.mjs', import.meta.url)) : codex;
const root = fileURLToPath(new URL('../../.m9/', import.meta.url));
mkdirSync(root, { recursive: true });
const directory = mkdtempSync(join(root, profile + '-login-'));
const workspace = fileURLToPath(new URL('../../fixtures/m9/base/', import.meta.url));
const runner = fileURLToPath(new URL('../../src/cli.ts', import.meta.url));
const policy = join(directory, 'policy.json');
const task = join(directory, 'task.json');
const report = join(directory, 'attempt.json');
const expectedValue = '500/900';
const timeoutMs = profile === 'secondary' ? 120_000 : 60_000;
writeFileSync(policy, JSON.stringify({ version: 1, workspace, maxTimeoutMs: timeoutMs, maxOutputBytes: 262144,
  commands: {}, codex: { nodeEntry: launcher }, checks: { fixture: { command: { executable: 'node',
    args: ['--input-type=module', '-e', "import { quoteCents } from './quote.mjs'; process.stdout.write([quoteCents(500,'standard'),quoteCents(500,'express')].join('/'));"],
  }, stdoutEquals: expectedValue } } }), { flag: 'wx' });
writeFileSync(task, JSON.stringify({ version: 1, id: 'parcel-login-' + profile, writePaths: [], readPaths: ['quote.mjs'],
  requiredCapabilities: ['reasoning', 'provider-read-only'], timeoutMs, checks: ['fixture'],
  goal: 'Read the supplied parcel quote fixture. Return version 1 with value equal to the standard and express prices in cents at 500 grams, separated by a slash. Do not use tools.',
  input: { adapter: 'codex', expectedValue } }), { flag: 'wx' });
const result = spawnSync(process.execPath, [runner, 'run', '--policy', policy, '--task', task, '--report', report], {
  cwd: workspace, env, encoding: 'utf8', windowsHide: true, timeout: timeoutMs + 15_000, maxBuffer: 2 * 1024 * 1024,
});
if (result.error) throw result.error;
const data = existsSync(report) && readFileSync(report, 'utf8') ? JSON.parse(readFileSync(report, 'utf8')) : null;
const verified = result.status === 0 && data?.status === 'passed' && data.checks[0]?.status === 'passed';
const summary = { profile, verified, status: data?.status ?? 'incomplete', reason: data?.reason, report };
writeFileSync(join(directory, 'summary.json'), JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify(summary));
process.exitCode = verified ? 0 : result.status || 1;
