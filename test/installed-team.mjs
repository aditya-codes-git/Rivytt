import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,readdirSync,writeFileSync,mkdirSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import Conversations from '../desktop/conversations.cjs';
import {goal,projectFixture,fixtureProfiles} from './team-fixture.mjs';
import {diagnose,runCandidate} from '../desktop/isolated-check.mjs';
import {meter,pilotEnv,receipts as recordedCalls} from './subscription-pilot.mjs';

const [route,installed,...args]=process.argv.slice(2);
const live=args.includes('--live'),cancel=args.includes('--cancel');
const verify=args.find(arg=>arg.startsWith('--verify='))?.slice('--verify='.length);
assert.ok(!cancel||!live,'Cancellation is tested with offline peers.');
assert.ok(!verify||live&&!cancel,'Only verify a previously metered live run.');
assert.ok(['codex','antigravity','mixed'].includes(route));
if(live)assert.ok(installed&&installed!=='--dev'&&process.env.RIVYTT_TEAM_CALLS==='5','Use an installed candidate and a fresh five-call limit.');
const root=verify?resolve(verify):mkdtempSync(join(tmpdir(),'rv-prompt-')),dir=join(root,'smoke-user-data');
console.log(root);
const project=join(root,'checkout');
if(!verify)mkdirSync(dir);
const baseline=verify?join(mkdtempSync(join(root,'original-')),'checkout'):project;
const verifyOriginal=projectFixture(baseline);
const unchanged=verify?()=>{
  const files=readdirSync(baseline).sort();
  assert.deepEqual(readdirSync(project).sort(),files);
  for(const path of files)assert.deepEqual(readFileSync(join(project,path)),readFileSync(join(baseline,path)));
}:verifyOriginal;
const result=join(root,verify?'verification.json':'result.json'),config=join(root,'setup.json');
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const selected=route==='mixed'?['codex','antigravity']:[route];
function subscriptions(){
 const saved=Object.values(read(join(process.env.APPDATA,'Rivytt','profiles.json')));
 return Object.fromEntries(selected.map(provider=>{
   const p=saved.filter(item=>item.account&&item.provider===provider&&(provider!=='codex'||item.credentials==='file')).at(-1);
   if(!p)throw Error('Connect a '+provider+' subscription.');
   const {account,launcher,credentials,home}=p;
   return [provider,{account,launcher,provider,credentials,home,name:provider==='codex'?'ChatGPT lead':'Antigravity worker'}];
 }));
}
const store=join(dir,'conversations-v1.json');
const conversations=new Conversations(store);
const row=verify?conversations.get(read(config).id):conversations.create(project);
if(verify){
 assert.equal(read(config).route,route);
 assert.equal(read(join(root,'result.json')).decisions,1);
 assert.equal(row.project,project);
 assert.ok(['running','complete'].includes(row.delivery?.state)&&row.draft?.team,'No recoverable verified draft.');
}else{
 row.title='Fix checkout totals';
 conversations.save();
}
const profiles=join(dir,'profiles.json');
writeFileSync(config,JSON.stringify({teamDemo:true,id:row.id,goal,route,live,cancel,verify:!!verify}));
const originalCalls=verify?recordedCalls(root):null;
let observed=verify?()=>recordedCalls(root):null;
if(!verify){
 const accounts=live?subscriptions():fixtureProfiles(dir,selected,route==='mixed'?'integration':'clean');
 if(live||args.includes('--meter'))observed=meter(root,accounts,5);
 writeFileSync(profiles,JSON.stringify(accounts));
}else writeFileSync(profiles,'{}');
const env={...pilotEnv(),RIVYTT_DESKTOP_SMOKE:result,RIVYTT_WORKSPACE_SMOKE:'1',
 RIVYTT_DESKTOP_SETUP_FIXTURE:config,RIVYTT_CHECK_DOCKER:'1'};
try{
 const dev=!installed||installed==='--dev';
 const processResult=spawnSync(dev?resolve('node_modules/electron/dist/electron.exe'):installed,dev?['desktop/main.cjs']:[],{
   env,timeout:live?1000000:290000,windowsHide:true,stdio:'ignore'});
 if(processResult.error)throw processResult.error;
 const report=read(result);
 console.log(JSON.stringify(report));
 const receipts=observed?.();
 if(receipts)console.log(JSON.stringify({observed:receipts}));
 if(verify)assert.deepEqual(receipts,originalCalls,'Reopen dispatched a subscription request.');
 assert.ok(report.passed);
 assert.ok(dev||report.packaged);
 if(cancel){
   assert.ok(report.restored);
   assert.equal(read(store).conversations[0].messages.length,0);
   assert.throws(()=>readFileSync(join(dir,'requests.jsonl')),{code:'ENOENT'});
   console.log('Canceled with the draft restored. No model calls.');
 }else{
   if(receipts){
     assert.equal(receipts.length,report.team.calls);
     assert.deepEqual([...new Set(receipts.map(call=>call.provider))].sort(),[...selected].sort());
   }
   if(!live){
     const trace=readFileSync(join(dir,'requests.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
     assert.deepEqual([...new Set(trace.map(request=>request.provider))].sort(),selected.sort());
     assert.equal(trace.length,report.team.calls);
     if(route==='mixed')assert.deepEqual(report.team.corrected,['ui.cjs']);
   }
   // A separate unseen set of inputs. Never execute generated JavaScript on the host.
   const saved=read(store).conversations[0];
   if(env.RIVYTT_EXPANDED_WORKERS==='0'){
     assert.ok(saved.leadCheckpoint&&saved.leadCheckpoint.version!==2);
     assert.ok(report.team.modules.every(module=>!module.taskId));
   }
   const files=saved.draft.plan.tasks.flatMap(t=>t.edits.map(({path,after})=>({path,text:after})));
   const probe={path:'extra.test.cjs',text:"require('node:test')('new inputs',()=>{const a=require('node:assert/strict'),total=require('./service.cjs'),label=require('./ui.cjs');for(const [p,n] of [[1,1],[4,0],[7,9],[123,45]]){a.equal(total(p,n),p*n);a.equal(label(total(p,n)),p*n===1?'1 cent':(p*n)+' cents')}});"};
   const signal=AbortSignal.timeout(60000);
   const extra=await runCandidate([probe,...files],probe.path,await diagnose(signal),signal,true);
   assert.equal(extra.status,'exited');
   unchanged();
   writeFileSync(result,JSON.stringify({...report,heldOutChecks:4,originalsUnchanged:true},null,2));
   console.log('Unseen Docker cases passed. Original checkout unchanged.');
 }
}finally{
 try{unlinkSync(profiles);}catch(error){if(error.code!=='ENOENT')throw error;}
 unchanged();
}
