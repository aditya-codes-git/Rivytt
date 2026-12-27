import test from 'node:test';
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {mkdtempSync,writeFileSync,appendFileSync,readFileSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {ledger} from '../desktop/core.mjs';
import {discoverGraph,validateGraph,assign,observationKey} from '../desktop/auto-graph.mjs';
import {prepareLead,runLead} from '../desktop/lead.mjs';
import {checkSnapshot} from '../desktop/context.mjs';
import Conversations from '../desktop/conversations.cjs';
import supervise from '../desktop/core-supervisor.cjs';
import workspace from '../desktop/workspace.cjs';
import fixture from './t3-fixture.cjs';

const temp=()=>mkdtempSync(resolve('.desktop/t3-'));
const recipient={id:'primary',generation:'one'};
const primary={account:'A',provider:'codex'},secondary={account:'B',provider:'antigravity'};
test('one named checkout goal maps UI and service, while a single bug stays local to one worker',()=>{
 const dir=temp();fixture.setup(dir);
 const graph=discoverGraph(dir,'Fix checkout totals',recipient);
 assert.deepEqual(graph.parts.map(p=>p.role),['service','ui']);
 assert.equal(discoverGraph(dir,'Fix checkout UI',recipient),null);
 assert.throws(()=>discoverGraph(dir,fixture.goal,recipient,['service.cjs']),/excluded/);
 const parts=structuredClone(graph.parts);
 parts[0].after=[1];parts[1].after=[0];
 assert.throws(()=>validateGraph(parts,graph.selection),/cycle/);
 assert.throws(()=>validateGraph(graph.parts,{...graph.selection,writePaths:['ui.cjs','ui.cjs']}),/ownership/);
 appendFileSync(join(dir,'ui.cjs'),"require('./service.cjs');");
 assert.deepEqual(discoverGraph(dir,fixture.goal,recipient).parts[1].after,[0]);
 appendFileSync(join(dir,'service.cjs'),"require('./ui.cjs');");
 assert.throws(()=>discoverGraph(dir,fixture.goal,recipient),/cycle/);
});
test('hard filters before ranking, swap capabilities, honor pins, unknown budget, warm sessions, observed outcomes',()=>{
 const parts=['ui','service'].map(role=>({request:'Fix',role,bytes:64,after:[]}));
 const route=(a={},b={},pin=false,history={})=>assign(parts,{primary:{...primary,capabilities:a},secondary:{...secondary,capabilities:b}},'primary',pin,history);
 const ui={roles:['ui']},service={roles:['service']};
 assert.deepEqual(route(ui,service).owners,['primary','secondary']);
 assert.deepEqual(route(service,ui).owners,['secondary','primary']);
 assert.deepEqual(route({},{},true).owners,['primary','primary']);
 assert.deepEqual(route({remainingCalls:1},ui).owners,['secondary','primary']);
 assert.deepEqual(route({contextBytes:64}).owners,['secondary','secondary']);
 assert.deepEqual(route({patch:false}).owners,['secondary','secondary']);
 assert.deepEqual(route({remainingCalls:0}).owners,['secondary','secondary']);
 assert.throws(()=>route({remainingCalls:1},{},true),/budget/);
 assert.ok(route().reasons.every(r=>r.includes('quota unknown')));
 assert.equal(route({},{warm:true}).owners[0],'secondary');
 assert.equal(route({},{},false,{[observationKey('B','ui')]:2}).owners[0],'secondary');
 assert.deepEqual(assign(parts,{primary,secondary:{...secondary,available:false}},'primary').owners,['primary','primary']);
});
test('leases fence duplicate requests, account collisions, global slots, crash and stale completion',()=>{
 const dir=temp(),key={op:'goal-reserve',task:'a',id:'g',summary:{requestId:'g'},digest:'d',decision:'once'};
 let core=ledger(dir);
 const lease=(n,account)=>({n,kind:'worker',input:'c'.repeat(64),account:account.repeat(64)});
 const save=step=>core.agentStep('a','g',step);
 try{
  assert.equal(core.apply(key),'new');
  save(lease(1,'a'));
  assert.throws(()=>save(lease(2,'a')));
  save(lease(2,'b'));
  assert.throws(()=>save(lease(3,'c')));
  save({...lease(1,'a'),outcome:{status:'verified'}});
  assert.throws(()=>save(lease(1,'a')));
  core.close();core=ledger(dir);
  assert.equal(core.apply(key),'duplicate');
  assert.throws(()=>save({...lease(2,'b'),outcome:{status:'verified'}}));
  const [history]=core.apply({op:'goal-history',task:'a'});
  assert.equal(history.state,'uncertain');
  assert.deepEqual(history.steps.map(s=>s.outcome.status),['verified','unconfirmed']);
 }finally{core.close();}
});
test('dependency handoff waits for verified artifact, revised parent invalidates children, integration failure blocks delivery',async()=>{
 const dir=temp();fixture.setup(dir);
 const goal=fixture.revised.replace(' and ',' then ');
 const {selection,grant,parts}=discoverGraph(dir,goal,recipient);
 const workers=[primary,secondary];
 const lead=prepareLead(goal,parts,grant,primary,primary,undefined,workers);
 const original=checkSnapshot(dir,[...selection.checks.slice(1),...selection.writePaths],selection.checks[0]);
 const verified=new Set(),events=[];
 const args={parts,count:3,original,base:grant.splitBase,runtime:{},guard(){},signal:AbortSignal.timeout(5000),emit:e=>events.push(e),compile:x=>x,
  message:{goal,profile:primary,partner:primary,executionGrant:grant,workers,lead,recordStep:async()=>{}},
  ask:async({scope,sources})=>{
    if(scope.writePaths[0]==='service.cjs'){
      assert.ok(verified.has('ui.test.cjs'));
      assert.equal(sources[1].text,'verified UI');
    }else assert.equal(sources.length,1);
    return {version:1,questions:[],tasks:[{readPaths:scope.readPaths,checks:scope.checks,dependsOn:[],edits:[{path:scope.writePaths[0],after:'verified UI'}]}]};
  }};
 await assert.rejects(runLead(args,async(_,check)=>{verified.add(check);return {status:check.startsWith('integration')?'failed':'exited'};}),/integration.test.cjs failed/);
 const prior=events.filter(e=>e.checkpoint).at(-1).checkpoint;
 assert.equal(prior.slots.filter(Boolean).length,2);
 const revised=structuredClone(parts);revised[1].request+=' revised';
 assert.deepEqual(prepareLead(goal,revised,grant,primary,primary,prior,workers).checkpoint.slots,[null,null]);
});
test('serial Auto through supervised Core uses two independent scoped requests, reopens and rechecks without generation',{skip:process.env.RIVYTT_CHECK_DOCKER!=='1',timeout:120000},async()=>{
 const dir=temp(),home=temp(),project=temp(),unchanged=fixture.setup(project),capture=join(dir,'requests');
 const profile={name:'Only',provider:'codex',account:createHash('sha256').update('fixture@example.invalid').digest('hex'),credentials:'file',home,
   launcher:{executable:process.execPath,args:[resolve('test/p03-provider.mjs'),capture,'--graph']}};
 const file=join(dir,'history.json'),id=new Conversations(file).create(project).id;
 let core,consent=false,reviews=0;
 function open(){
   core=supervise(process.execPath,dir);
   return workspace({core,conversations:new Conversations(file),profiles:()=>({only:profile}),projects:join(dir,'projects'),
    operation:(m,o)=>core.execute(m,o),confirm:async(_,text)=>{reviews++;assert.match(text,/Recheck locally|quota unknown/);return consent;}});
 }
 const input={version:1,action:'goal-submit',id,text:fixture.revised,requestId:randomUUID()};
 try{
  let api=open();
  assert.match((await api(input)).reason,/Canceled/);
  consent=true;
  const first=await api(input);
  assert.equal(first.conversation.turn.status,'complete',first.conversation.messages.at(-1).text);
  assert.equal(first.conversation.plan.plan.maxParallel,1);
  core.close();api=open();
  assert.match((await api(input)).reason,/already recorded/);
  const again=await api({...input,requestId:randomUUID()});
  assert.equal(again.conversation.turn.status,'complete');
  const history=await api({version:1,id,action:'goal-history'});
  assert.equal(history[0].steps.length,0);
  assert.equal(history[1].steps.length,2);
  const events=readFileSync(capture+'.events','utf8').trim().split('\n').map(JSON.parse);
  assert.equal(events.length,4);
  assert.ok(events[1].end<=events[2].start);
  unchanged();
 }finally{core.close();}
});
