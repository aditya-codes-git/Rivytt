import {mkdtempSync,mkdirSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import supervise from '../desktop/core-supervisor.cjs';
import workspace from '../desktop/workspace.cjs';
import Conversations from '../desktop/conversations.cjs';
import fixture from './t2-fixture.cjs';

const google=process.argv.includes('--offline-google');
const live=!google&&process.env.RIVYTT_LIVE_PILOT==='t2-repair';
const profiles=live?Object.entries(JSON.parse(readFileSync(join(process.env.APPDATA,'Rivytt','profiles.json')))):[];
const picks=live?[profiles.filter(([,p])=>p.provider==='codex'&&p.credentials==='file').at(-1),
 profiles.find(([,p])=>p.provider==='antigravity')]:[null];
if(live)assert.ok(picks.every(Boolean),'Both subscriptions must be available.');
for(const pick of picks){
 const dir=mkdtempSync(resolve('.desktop/t2-')),project=join(dir,'example');
 mkdirSync(project);
 const unchanged=fixture.setup(project);
 const [pin,profile]=pick||['fixture',{name:'Fixture',provider:google?'antigravity':'codex',credentials:'file',home:dir,
  account:(await import('node:crypto')).createHash('sha256').update('fixture@example.invalid').digest('hex'),
  launcher:{executable:process.execPath,args:google?[resolve('test/p02-google.mjs'),join(dir,'capture'),'--agent-demo']:[resolve('test/p03-provider.mjs'),join(dir,'capture'),'--t2-demo']}}];
 console.log(profile.provider,dir);
 const conversations=new Conversations(join(dir,'history.json')),row=conversations.create(project);
 let core=supervise(process.execPath,dir);
 const api=workspace({conversations,core,profiles:()=>({[pin]:profile}),projects:join(dir,'projects'),
  operation:(message,options)=>core.execute(message,options),
  approveGoal:async(_,details)=>{
   for(const item of ['3 model calls','invoice.test.cjs','subtotal.cjs','discount.cjs'])assert.ok(details.includes(item));
   return 'once';
  }});
 const input={action:'goal-submit',version:1,id:row.id,requestId:randomUUID(),text:fixture.goal,pin};
 try{
  const result=await api(input);
  unchanged();
  const history=await api({action:'goal-history',version:1,id:row.id});
  const [{steps,state}]=history;
  console.log(state,steps.map(s=>[s.kind,s.outcome.status,s.outcome.counts,s.finished-s.started]));
  assert.equal(row.draft?.plan?.tasks[0].edits.length,2,result.reason||row.messages.at(-1)?.text);
  assert.equal(state,'complete');
  const checks=steps.filter(s=>s.kind==='check');
  assert.equal(checks[0].outcome.counts.fail,3);
  for(const s of checks.slice(-2))assert.equal(s.outcome.counts.pass,3);
  assert.ok(steps.filter(s=>s.kind==='provider').length<=3);
  if(!live)assert.deepEqual(steps.filter(s=>s.kind==='provider').map(s=>s.outcome.action),google?['search','propose']:['propose']);
  core.close();
  core=supervise(process.execPath,dir);
  assert.deepEqual(await core.goal({op:'goal-history',task:row.id}),history);
 }finally{core.close();}
}
