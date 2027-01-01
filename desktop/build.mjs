import { hardenShell, auditFile, auditLock } from './release-audit.mjs';
import assert from 'node:assert/strict';
import { cpSync, unlinkSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';

assert.equal(process.platform, 'win32', 'This package targets Windows');
assert.match(process.versions.node, /^26\./, 'Package with Node.js 26');
const output = process.argv.includes('--candidate') ? resolve('.desktop', 'candidate-'+Date.now()) : resolve('dist');
const target = join(output, 'Rivytt');
assert.ok(existsSync('node_modules/electron/dist/electron.exe'), 'Install the Electron runtime before packaging');
assert.ok(!existsSync(target), 'Move the existing dist/Rivytt folder before packaging another build');
mkdirSync(output, { recursive: true });
cpSync('node_modules/electron/dist', target, { recursive: true, force: false, errorOnExist: true });
renameSync(join(target, 'electron.exe'), join(target, 'Rivytt.exe'));
await hardenShell(join(target,'Rivytt.exe'));
unlinkSync(join(target,'resources','default_app.asar'));
const app = join(target, 'resources', 'app');
mkdirSync(app, { recursive: true });
for (const directory of ['desktop','src']) cpSync(directory, join(app, directory), { recursive: true,
  filter: path => !['desktop/release-audit.mjs','desktop/build.mjs'].includes(path.replaceAll('\\','/')) });
mkdirSync(join(app,'node_modules'),{recursive:true});
cpSync('node_modules/@remotion/whisper-web/main.js',join(app,'desktop','whisper-runtime.js'));
cpSync('node_modules/ignore',join(app,'node_modules','ignore'),{recursive:true});
mkdirSync(join(app, 'runtime'));
cpSync(process.execPath, join(app, 'runtime', 'node.exe'));
const metadata = JSON.parse(readFileSync('package.json', 'utf8'));
writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'rivytt', productName: 'Rivytt', version: metadata.version,
  license: metadata.license, type: 'module', main: 'desktop/main.cjs' }, null, 2));
cpSync('LICENSE', join(target, 'Rivytt-LICENSE.txt'));
cpSync('NOTICE', join(target, 'Rivytt-NOTICE.txt'));
const lock=JSON.parse(readFileSync('package-lock.json','utf8'));
auditLock(lock.packages,{name:'@rivytt/desktop-ui',path:'desktop/ui'});
const runtimeLocks=['vite-lock.json','stack-lock.json','next-lock.json'].map(name=>{
  const bytes=readFileSync(join('desktop',name));
  const value=JSON.parse(bytes);
  auditLock(value.packages||value);
  return {name,sha256:createHash('sha256').update(bytes).digest('hex')};
});
const inputs=Object.entries(lock.packages).filter(([path])=>path).map(([path,value])=>({
  path,version:value.version,license:value.license||'Review required',integrity:value.integrity,developmentOnly:value.dev===true
}));
writeFileSync(join(target,'build-inputs.json'),JSON.stringify({
  channel:'internal',publicRelease:false,version:metadata.version,platform:process.platform,arch:process.arch,
  node:process.versions.node,electron:lock.packages['node_modules/electron'].version,
  lockHash:createHash('sha256').update(readFileSync('package-lock.json')).digest('hex'),
  stores:{conversation:1,scheduler:2,effects:1},runtimeLocks,inputs
},null,2));
writeFileSync(join(target, 'Readme.txt'), 'Open Rivytt.exe and choose a project folder. The folder does not need a Git repository.\r\nConnect Google for Antigravity or ChatGPT for Codex in Accounts. Select Auto and describe a fix for a supported Node, Python or Go project. Review the files before sharing. Private repairs require Docker Desktop in Linux mode and the matching pinned image.\r\nFolder runs use private snapshots. Apply a verified result explicitly; file backups support restore.\r\nUse Source Control for optional repository initialization, staging, commits, branches, push, fetch and fast-forward pull.\r\nKeep this folder together. Git is required for private execution and Source Control; Antigravity CLI is required for Google workers, and Codex CLI only for ChatGPT workers. No API key is required.\r\nThis release is unsigned. Automatic updates are not active.\r\n');
console.log(join(target, 'Rivytt.exe'));
const files = [];
function inventory(directory, prefix = '') {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    const path = prefix + entry.name;
    if (entry.isDirectory()) inventory(file, path + '/');
    else if (entry.isFile()) {auditFile(target,path);files.push({ path, bytes: statSync(file).size, sha256: createHash('sha256').update(readFileSync(file)).digest('hex') });}
    else throw new Error('Release contains an unsupported file');
  }
}
inventory(target);
writeFileSync(join(target, 'release.json'), JSON.stringify({ format: 1, name: 'rivytt', version: metadata.version, files }, null, 2));
const manifestHash = createHash('sha256').update(readFileSync(join(target, 'release.json'))).digest('hex');
writeFileSync(join(output, 'Install-Rivytt.ps1'), readFileSync('desktop/install.ps1', 'utf8')
  .replace('__RIVYTT_MANIFEST_SHA256__', manifestHash));
writeFileSync(join(output, 'Uninstall-Rivytt.ps1'), readFileSync('desktop/uninstall.ps1', 'utf8')
  .replace('__RIVYTT_MANIFEST_SHA256__', manifestHash));
