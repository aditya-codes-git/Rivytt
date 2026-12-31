import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { join } from 'node:path';

const home = join(process.env.LOCALAPPDATA ?? '', 'Rivytt', 'codex-fixture-secondary');
assert.equal(process.env.CODEX_HOME, home, 'The fixture launcher requires the secondary Codex profile');
const cli = join(process.env.APPDATA ?? '', 'npm', 'node_modules', '@openai', 'codex', 'bin', 'codex.js');
const child = spawn(process.execPath, [cli, '-c', 'cli_auth_credentials_store="file"', ...process.argv.slice(2)],
  { stdio: 'inherit', shell: false, windowsHide: true });
child.once('error', () => { process.exitCode = 1; });
child.once('exit', (code, signal) => { process.exitCode = signal ? 1 : code ?? 1; });
