import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import Conversations from '../desktop/conversations.cjs';

const [exe,flag]=process.argv.slice(2);
assert.ok(exe,'Pass the installed Rivytt executable');
const root=mkdtempSync(join(tmpdir(),'rivytt-notice-'));
const data=join(root,'smoke-user-data');
mkdirSync(data);
const conversations=new Conversations(join(data,'conversations-v1.json'));
for(const theme of ['light','dark']){
  const project=join(root,'toast-'+theme);
  mkdirSync(project);
  conversations.create(project);
}
conversations.save();
const setup=join(root,'setup.json'),result=join(root,'result.json');
writeFileSync(setup,JSON.stringify({phase2:true,kind:'notice-toast',capture:flag==='--capture'}));
execFileSync(exe,[],{timeout:60000,windowsHide:true,env:{
  ...process.env,RIVYTT_DESKTOP_SMOKE:result,RIVYTT_WORKSPACE_SMOKE:'1',RIVYTT_DESKTOP_SETUP_FIXTURE:setup,
}});
const report=JSON.parse(readFileSync(result,'utf8'));
assert.ok(report.packaged&&report.passed,JSON.stringify(report));
console.log('Verified bottom-right toast in light and dark mode, manual dismissal, and automatic expiry.');
if(flag==='--capture')console.log(root);
