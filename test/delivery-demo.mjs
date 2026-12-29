import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

const installed=process.argv.slice(2).find(arg=>!arg.startsWith('--'));
const root=mkdtempSync(join(tmpdir(),'rivytt-delivery-'));
console.log(root);
execFileSync(process.execPath,['test/p02-setup.mjs',root]);
const project=join(root,'safe-project');
const file=name=>join(project,name);
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const profiles=join(root,'smoke-user-data','profiles.json');
const {codex,google}=read(profiles);
const expense=process.env.RV_REPLAY;
codex.launcher.args=[resolve('test/p03-provider.mjs'),join(root,'capture'),'--auto-demo'];
if(expense){
  const replay=join(root,'response.json');
  const [html,css,js,readme]=['index.html','styles.css','app.js','README.md'].map(name=>readFileSync(join(expense,name),'utf8').replaceAll('\r\n','\n'));
  writeFileSync(replay,JSON.stringify({html,css,js,readme}));
  google.launcher.args.push('--delivery',replay);
}
writeFileSync(profiles,JSON.stringify(expense?{google}:{codex}));

const setup=join(root,'setup.json'),result=join(root,'result.json');
function launch(extra){
writeFileSync(setup,JSON.stringify({delivery:true,expense:!!expense,id:read(setup).id,...extra}));
execFileSync(installed||resolve('node_modules/electron/dist/electron.exe'),installed?[]:['desktop/main.cjs'],{
  windowsHide:true,timeout:120000,env:{...process.env,RIVYTT_DESKTOP_SMOKE:result,RIVYTT_WORKSPACE_SMOKE:'1',RIVYTT_DESKTOP_SETUP_FIXTURE:setup}});
return read(result);
}
const restart=process.argv.includes('--restart');
if(restart)assert.deepEqual(launch({restart}),{restart:true,dialogs:0});
const report=launch({resume:restart});
console.log(report);
assert.ok(report.passed);
if(expense)assert.equal(read(join(root,'google-count.txt')),1);
if(installed)assert.ok(report.packaged);
