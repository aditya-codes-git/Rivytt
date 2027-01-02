import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,mkdtempSync,writeFileSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {meter,pilotEnv} from './subscription-pilot.mjs';

const [exe,direction,...flags]=process.argv.slice(2);
const live=flags.includes('--live'),metered=live||flags.includes('--meter'),rollback=flags.includes('--rollback');
assert.ok(exe,'Pass the installed Rivytt executable');
assert.ok(!rollback||!live,'Rollback uses offline providers.');
if(live)assert.ok(exe!=='--dev'&&process.env.RIVYTT_HANDOFF_CALLS==='11','Use a frozen installed candidate and a fresh 11-request limit.');
const orders=[['Antigravity','Codex'],['Codex','Antigravity'],['Codex','Codex']];
assert.ok(direction===undefined||orders[Number(direction)],'Unknown direction');
for(const providers of direction?[orders[Number(direction)]]:orders){
  const root=mkdtempSync(join(tmpdir(),'rivytt-handoff-'));
  execFileSync(process.execPath,['test/p02-setup.mjs',root]);
  const setup=join(root,'setup.json'),result=join(root,'result.json');
  const accounts=join(root,'smoke-user-data','profiles.json');
  const profiles=JSON.parse(readFileSync(accounts));
  for(const profile of Object.values(profiles)){
    profile.launcher.args=[resolve('test/handoff-peer.mjs'),profile.provider,join(root,'calls.jsonl')];
  }
  if(live){
    const connected=Object.values(JSON.parse(readFileSync(join(process.env.APPDATA,'Rivytt','profiles.json'),'utf8')));
    for(const id of Object.keys(profiles)){
      const kind=profiles[id].provider;
      const profile=connected.filter(value=>value.provider===kind&&value.account&&(kind!=='codex'||value.credentials==='file')).at(-1);
      assert.ok(profile,'Connect a '+kind+' subscription.');
      const {account,launcher,home,credentials}=profile;
      profiles[id]={account,launcher,home,credentials,provider:kind,name:kind==='codex'?'Pilot Codex':'Pilot Antigravity'};
    }
  }
  const observed=metered?meter(root,profiles,providers[0]===providers[1]?3:4):null;
  writeFileSync(accounts,JSON.stringify(profiles));
  const {id}=JSON.parse(readFileSync(setup));
  writeFileSync(setup,JSON.stringify({id,phase2:true,kind:'handoff',providers,live,rollback}));
  console.log('Handoff fixture '+root);
  const dev=exe==='--dev';
  const env={...pilotEnv(),RIVYTT_DESKTOP_SMOKE:result,RIVYTT_WORKSPACE_SMOKE:'1',RIVYTT_DESKTOP_SETUP_FIXTURE:setup};
  if(rollback)env.RIVYTT_HANDOFF='0';
  try{
    const launch=()=>execFileSync(dev?resolve('node_modules/electron/dist/electron.exe'):exe,dev?['desktop/main.cjs']:[],
      {timeout:720000,windowsHide:true,env});
    launch();
    const report=JSON.parse(readFileSync(result));
    if(!report.passed)throw Error(JSON.stringify({...report,observed:observed?.()}));
    assert.equal(report.packaged,!dev);
    const receipts=observed?.();
    const expected=rollback?[providers[0],providers[0]]:[providers[0],providers[0],providers[1],...(providers[0]!==providers[1]?[providers[0]]:[])];
    if(receipts)assert.deepEqual(receipts.map(call=>call.provider),expected.map(provider=>provider.toLowerCase()));
    if(live||flags.includes('--reopen')){
      const restart=join(root,'restart.json');
      writeFileSync(setup,JSON.stringify({id,phase2:true,kind:'handoff',providers,live,reopen:true}));
      env.RIVYTT_DESKTOP_SMOKE=restart;
      launch();
      const reopened=JSON.parse(readFileSync(restart));
      assert.ok(reopened.passed,JSON.stringify(reopened));
      assert.equal(reopened.handoff.calls,report.handoff.calls);
    }
    console.log(JSON.stringify({...report.handoff,timings:report.timings,observed:receipts}));
  }finally{if(live)unlinkSync(accounts);}
}
