import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

const installed=process.argv.slice(2).find(arg=>!arg.startsWith('--'));
const root=mkdtempSync(join(tmpdir(),'rv-phase1-'));
console.log(root);
execFileSync(process.execPath,['test/p02-setup.mjs',root]);
const project=join(root,'safe-project');
const file=name=>join(project,name);
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const profiles=join(root,'smoke-user-data','profiles.json');
const {codex,google}=read(profiles);

import {goal,correction,seed} from './phase1-fixture.mjs';
const unchanged=seed(project);
const agy=process.argv.includes('--google');
const count=join(root,'peer');
codex.launcher.args=[resolve('test/p03-provider.mjs'),count,'--phase1'];
google.launcher.args=[resolve('test/p02-google.mjs'),count,'--phase1'];
writeFileSync(profiles,JSON.stringify(agy?{google}:{codex}));
const setup=join(root,'setup.json'),result=join(root,'result.json'),{id}=read(setup);
function launch(resume){
 writeFileSync(setup,JSON.stringify({phase1:true,id,goal,correction,resume}));
 execFileSync(installed||resolve('node_modules/electron/dist/electron.exe'),installed?[]:['desktop/main.cjs'],{
  windowsHide:true,timeout:160000,env:{...process.env,RIVYTT_DESKTOP_SMOKE:result,RIVYTT_WORKSPACE_SMOKE:'1',RIVYTT_DESKTOP_SETUP_FIXTURE:setup}});
 const report=read(result);
 console.log(report);
 assert.ok(report.passed);
 assert.equal(report.dialogs,0);
 if(installed)assert.ok(report.packaged);
 unchanged();
 assert.equal(read(count+'.count'),3);
}
launch(false);
launch(true);
