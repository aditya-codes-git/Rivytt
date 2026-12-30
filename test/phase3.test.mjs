import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,appendFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {goal,setup} from './phase3-fixture.mjs';
import {prepareLead,runLead} from '../desktop/lead.mjs';
import {checkSnapshot} from '../desktop/context.mjs';
import {ledger} from '../desktop/core.mjs';
import {discoverGraph,assign,teamKey} from '../desktop/auto-graph.mjs';
import Conversations from '../desktop/conversations.cjs';
import supervise from '../desktop/core-supervisor.cjs';
import workspace from '../desktop/workspace.cjs';

const temp=()=>mkdtempSync(join(tmpdir(),'rivytt-phase3-'));
test('nested inventory graph scopes transitive inputs and rejects cycles and escapes',()=>{
 const root=temp();setup(root);
 const map=(text=goal)=>discoverGraph(root,text,{id:'mock',generation:'1'});
 assert.equal(map('Fix inventory parse'),null);
 const parts=map().parts;
 assert.equal(parts.length,6);
 assert.deepEqual(parts.find(p=>p.role==='module'&&p.path==='view/dashboard.cjs').after.map(i=>parts[i].path),['stock/count.cjs','stock/summary.cjs']);
 const path=join(root,'stock/count.cjs');
 appendFileSync(path,"require('../view/dashboard.cjs');");
 assert.throws(()=>map(),/cycle/);
 appendFileSync(path,"require('../../outside.cjs');");
 assert.throws(()=>map(),/Unapproved/);
});
test('new workers preserve legacy repair IDs and hold the account through repair',()=>{
 const core=ledger(temp());
 try{
   core.apply({op:'goal-reserve',task:'a',id:'g',summary:{requestId:'g'},digest:'d',decision:'once'});
   const save=(n,kind,complete=false)=>core.agentStep('a','g',{n,kind,account:'a'.repeat(64),input:'b'.repeat(64),
     ...(complete&&{outcome:{status:'verified'}})});
   assert.throws(()=>save(5,'worker'),/Invalid/);
   save(10,'worker');
   assert.throws(()=>save(13,'repair-worker'),/unavailable/);
   save(14,'repair-worker');
   assert.throws(()=>save(10,'worker',true),/still holds/);
   assert.throws(()=>save(9,'worker'),/leased/);
   save(14,'repair-worker',true);
   save(10,'worker',true);
   const [receipt]=core.apply({op:'goal-history',task:'a'});
   assert.deepEqual(receipt.steps.map(s=>s.kind),['worker','repair-worker']);
 }finally{core.close();}
});
test('implicit Node runtime respects tool limits',()=>{
 assert.throws(()=>assign([{after:[],request:'fix',bytes:10}],{only:{account:'one',capabilities:{runtimes:['go']}}},'only',true),/eligible/);
});
test('six nested workers through Core with isolated Node checks and joined integration',{skip:process.env.RIVYTT_CHECK_DOCKER!=='1',timeout:180000},async()=>{
 const root=temp(),dir=temp(),unchanged=setup(root);
 const profiles={};
 for(const key of ['fixture','second'])profiles[key]={name:key,provider:'codex',
   account:createHash('sha256').update(key+'@example.invalid').digest('hex'),credentials:'file',home:temp(),
   launcher:{executable:process.execPath,args:[resolve('test/p03-provider.mjs'),join(dir,key),'--inventory',...(key==='second'?['--second']:[])]}};
 const conversations=new Conversations(join(dir,'history.json')),id=conversations.create(root).id;
 const core=supervise(process.execPath,dir);
 try{
   const api=workspace({core,conversations,profiles:()=>profiles,projects:join(dir,'projects'),
     operation:(m,o)=>core.execute(m,o),confirm:async()=>true});
   const result=await api({version:1,action:'goal-submit',id,text:goal,requestId:randomUUID()});
   assert.equal(result.conversation?.turn.status,'complete',result.reason||result.conversation?.messages.at(-1).text);
   const [receipt]=await api({version:1,id,action:'goal-history'});
   const steps=receipt.steps;
   assert.equal(steps.length,6);
   assert.ok(steps.every(s=>s.kind==='worker'&&s.outcome.status==='verified'));
   assert.ok(steps.some(a=>steps.some(b=>a!==b&&a.started<b.finished&&b.started<a.finished)));
   assert.ok(steps.every(s=>s.outcome.requestBytes>0&&s.outcome.adapterMs>=s.outcome.overlapMs));
   assert.ok(steps.some(s=>s.outcome.overlapMs>0));
   const tasks=result.conversation.plan.plan.tasks;
   assert.equal(tasks.length,6);
   for(const task of tasks)for(const parent of task.dependsOn){
     const lease=id=>steps[Number(id.split('-')[1])-1];
     assert.ok(lease(parent).finished<=lease(task.id).started);
   }
 }finally{core.close();unchanged();}
});

test('a slow stock worker cannot stall ingestion and revising validation keeps stock work',async()=>{
 const root=temp();setup(root);
 const {parts,selection,grant}=discoverGraph(root,goal,{id:'mock',generation:'1'});
 const profile={account:'first'},partner={account:'second'};
 const workers=parts.map(p=>p.path.startsWith('ingest/')?profile:partner);
 const lead=prepareLead(goal,parts,grant,profile,partner,undefined,workers);
 const original=checkSnapshot(root,[...selection.checks.slice(1),...selection.writePaths],selection.checks[0]);
 const barrier=Promise.withResolvers(),events=[];
 const signal=AbortSignal.timeout(5000);
 signal.addEventListener('abort',()=>barrier.reject(signal.reason),{once:true});
 await runLead({parts,original,count:selection.checks.length,base:grant.splitBase,runtime:{},guard(){},signal,
   emit:e=>events.push(e),compile:x=>x,message:{goal,profile,partner,executionGrant:grant,workers,lead,recordStep:async()=>{}},
   ask:async({scope})=>{
     const [path]=scope.writePaths;
     if(path==='stock/count.cjs')await barrier.promise;
     if(path==='ingest/importer.cjs')barrier.resolve();
     return {version:1,questions:[],tasks:[{readPaths:scope.readPaths,checks:scope.checks,dependsOn:[],edits:[{path,after:'verified'}]}]};
   }},async()=>({status:'exited'}));
 const prior=events.filter(e=>e.checkpoint).at(-1).checkpoint;
 const revised=parts.map(p=>p.path==='ingest/validate.cjs'?{...p,request:'Reject zero'}:p);
 const {slots}=prepareLead(goal,revised,grant,profile,partner,prior,workers).checkpoint;
 assert.deepEqual(parts.filter((_,i)=>!slots[i]).map(p=>p.path),['ingest/importer.cjs','ingest/validate.cjs']);
});

test('same graph steps down when measured overlap cannot pay for integration',()=>{
 const profiles={one:{account:'a'},two:{account:'b'}};
 const parts=['first','second'].map(request=>({request,bytes:100,role:'module',after:[]}));
 const key=teamKey(parts,Object.values(profiles));
 const pick=teams=>assign(parts,profiles,'one',false,{},[],{teams}).owners;
 assert.deepEqual(pick([{key,overlapMs:100,integrationMs:100}]),['one','one']);
 assert.deepEqual(pick([{key,overlapMs:101,integrationMs:100}]),['one','two']);
 assert.deepEqual(pick([{key:'other',overlapMs:0,integrationMs:100}]),['one','two']);
});
