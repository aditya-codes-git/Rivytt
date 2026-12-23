import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';

assert.equal(process.platform, 'win32', 'This package targets Windows');
assert.match(process.versions.node, /^26\./, 'Package with Node.js 26');
const target = resolve('dist', 'Rivytt');
assert.ok(existsSync('node_modules/electron/dist/electron.exe'), 'Install the Electron runtime before packaging');
assert.ok(!existsSync(target), 'Move the existing dist/Rivytt folder before packaging another build');
mkdirSync(resolve('dist'), { recursive: true });
cpSync('node_modules/electron/dist', target, { recursive: true, force: false, errorOnExist: true });
renameSync(join(target, 'electron.exe'), join(target, 'Rivytt.exe'));
const app = join(target, 'resources', 'app');
mkdirSync(app, { recursive: true });
for (const directory of ['desktop','src']) cpSync(directory, join(app, directory), { recursive: true });
mkdirSync(join(app, 'runtime'));
cpSync(process.execPath, join(app, 'runtime', 'node.exe'));
const metadata = JSON.parse(readFileSync('package.json', 'utf8'));
writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'rivytt', productName: 'Rivytt', version: metadata.version,
  type: 'module', main: 'desktop/main.cjs' }, null, 2));
writeFileSync(join(target, 'Readme.txt'), 'Open Rivytt.exe. Connect ChatGPT in Accounts, then choose New task.\r\nSelect a committed Git project, files and checks, describe the outcome, and review the plan.\r\nUse Start work after creating the run. Review completed changes before approving private publication.\r\nExport verified results and back up runs from Home.\r\nKeep this folder together. Git and Codex CLI remain prerequisites. No API key is required.\r\nThis release is unsigned. Automatic updates are not active.\r\n');
console.log(join(target, 'Rivytt.exe'));
const files = [];
function inventory(directory, prefix = '') {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    const path = prefix + entry.name;
    if (entry.isDirectory()) inventory(file, path + '/');
    else if (entry.isFile()) files.push({ path, bytes: statSync(file).size, sha256: createHash('sha256').update(readFileSync(file)).digest('hex') });
    else throw new Error('Release contains an unsupported file');
  }
}
inventory(target);
writeFileSync(join(target, 'release.json'), JSON.stringify({ format: 1, name: 'rivytt', version: metadata.version, files }, null, 2));
const manifestHash = createHash('sha256').update(readFileSync(join(target, 'release.json'))).digest('hex');
writeFileSync(resolve('dist', 'Install-Rivytt.ps1'), readFileSync('desktop/install.ps1', 'utf8')
  .replace('__RIVYTT_MANIFEST_SHA256__', manifestHash));
