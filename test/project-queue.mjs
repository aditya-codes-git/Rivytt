import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

const [exe,existingRoot,resume]=process.argv.slice(2);
assert.ok(exe,'Pass the installed Rivytt executable');
const root=existingRoot||mkdtempSync(join(tmpdir(),'rivytt-project-queue-'));
const setup=join(root,'setup.json'),accounts=join(root,'smoke-user-data','profiles.json');
if(!existingRoot){
  execFileSync(process.execPath,['test/p02-setup.mjs',root]);
  const profiles=JSON.parse(readFileSync(accounts));
  for(const profile of Object.values(profiles))profile.launcher.args=[resolve('test/handoff-peer.mjs'),profile.provider,join(root,'calls.jsonl'),'--queue-fixture'];
  profiles.revoked={...profiles.google,name:'Revoked fixture account',account:'synthetic-second-account'};
  writeFileSync(accounts,JSON.stringify(profiles));
}
const dev=exe==='--dev';
const {id}=JSON.parse(readFileSync(setup));
console.log('Queue fixture '+root);
for(const stage of resume?[resume]:['queue','resume','verify']){
  if(stage==='resume'){
    const profiles=JSON.parse(readFileSync(accounts));
    delete profiles.revoked;
    writeFileSync(accounts,JSON.stringify(profiles));
  }
  const result=join(root,stage+'.json');
  writeFileSync(setup,JSON.stringify({id,phase2:true,kind:'queue-handoff',stage}));
  execFileSync(dev?resolve('node_modules/electron/dist/electron.exe'):exe,dev?['desktop/main.cjs']:[],{
    timeout:280000,windowsHide:true,env:{...process.env,RIVYTT_DESKTOP_SMOKE:result,RIVYTT_WORKSPACE_SMOKE:'1',RIVYTT_DESKTOP_SETUP_FIXTURE:setup},
  });
  const report=JSON.parse(readFileSync(result));
  assert.equal(report.packaged,!dev);
  assert.ok(report.passed,JSON.stringify(report));
  console.log(report);
}
