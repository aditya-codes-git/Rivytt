import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,mkdtempSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

const [exe,direction]=process.argv.slice(2);
assert.ok(exe,'Pass the installed Rivytt executable');
const orders=[['Antigravity','Codex'],['Codex','Antigravity'],['Codex','Codex']];
for(const providers of direction?[orders[Number(direction)]]:orders){
  const root=mkdtempSync(join(tmpdir(),'rivytt-handoff-'));
  execFileSync(process.execPath,['test/p02-setup.mjs',root]);
  const setup=join(root,'setup.json'),result=join(root,'result.json');
  const accounts=join(root,'smoke-user-data','profiles.json');
  const profiles=JSON.parse(readFileSync(accounts));
  for(const profile of Object.values(profiles)){
    profile.launcher.args=[resolve('test/handoff-peer.mjs'),profile.provider,join(root,'calls.jsonl')];
  }
  writeFileSync(accounts,JSON.stringify(profiles));
  const {id}=JSON.parse(readFileSync(setup));
  writeFileSync(setup,JSON.stringify({id,phase2:true,kind:'handoff',providers}));
  console.log('Handoff fixture '+root);
  const dev=exe==='--dev';
  execFileSync(dev?resolve('node_modules/electron/dist/electron.exe'):exe,dev?['desktop/main.cjs']:[],{timeout:480000,windowsHide:true,env:{
    ...process.env,RIVYTT_DESKTOP_SMOKE:result,RIVYTT_WORKSPACE_SMOKE:'1',RIVYTT_DESKTOP_SETUP_FIXTURE:setup,
  }});
  const report=JSON.parse(readFileSync(result));
  assert.equal(report.packaged,!dev);
  assert.ok(report.passed,JSON.stringify(report));
  console.log(report.handoff);
}
