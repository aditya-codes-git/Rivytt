import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import test from 'node:test';
import {ledger} from '../desktop/core.mjs';
import {prepareLead,runLead} from '../desktop/lead.mjs';
import {assign,validateGraph} from '../desktop/auto-graph.mjs';
import {teamGrant} from '../desktop/agent-steps.cjs';
import graph from '../desktop/worker-graph.cjs';

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const paths=['a','b','c','d','e','f','g'].map(name=>name+'.cjs');
const edges=[[],[],[1],[],[0],[3],[2,4,5]];
const parts=paths.map((path,i)=>({path,check:path.replace('.cjs','.test.cjs'),request:'Fix '+path,after:edges[i],role:'module',bytes:32,input:hash(path)}));
const checks=[...parts.map(part=>part.check),'integration.test.cjs'];
const selection={writePaths:paths,checks,readPaths:[],newPaths:[],allowDelete:false};
const account=(name,provider='codex')=>({name,account:name,provider});
const one=account('one'),two=account('two','antigravity'),three=account('three','antigravity');
const goal='Fix the seven modules';
const grant={splitBase:hash('frozen')};
const setting={model:'fixture'};
const original=[...checks,...paths].map(path=>({path,text:'original '+path}));

function setup(t){
 const root=mkdtempSync(join(tmpdir(),'rivytt-worker-graph-'));
 const task=randomUUID();
 let db=ledger(root);
 t.after(()=>db.close());
 return {task,apply:input=>db.apply({task,...input}),step:(id,entry)=>db.agentStep(task,id,entry),
   restart(){db.close();db=ledger(root);}};
}

function run(h,{workers,prior,blocked,crash,signal=new AbortController().signal,mode,stale=false,version=2,onDispatch}){
 const id=randomUUID();
 const preview=prepareLead(goal,parts,grant,one,one,prior,workers,{version});
 const reuse=graph.slotsOf(preview.checkpoint);
 const team={version,workers:parts.map((_,i)=>reuse[i]?null:setting),repairs:parts.map(()=>false),
   reviewer:{index:0,rounds:2,model:'fixture'},budget:reuse.filter(slot=>!slot).length+2};
 const lead=prepareLead(goal,parts,grant,one,one,prior,workers,team);
 h.apply({op:'goal-reserve',id,project:'fixture',scope:'scope',digest:id,decision:'once',
   summary:{budget:team.budget,teamGrant:teamGrant(team,workers,lead.checkpoint)}});
 const requests=[],events=[],active=new Set();
 let max=0,reviews=0;
 const ask=async(packet,_signal,worker,_choice,isReview)=>{
   assert.ok(!active.has(worker.account));
   active.add(worker.account);max=Math.max(max,active.size);
   try{
     if(isReview){
       reviews++;
       if(mode==='override')return {verdict:'pass',edits:[]};
       return mode==='correct'&&reviews===1?{verdict:'repair',edits:[{path:'g.cjs',after:'corrected'}]}:{verdict:'pass',edits:[]};
     }
     const [path]=packet.scope.writePaths,i=paths.indexOf(path);
     requests.push({path,account:worker.account});
     onDispatch?.();
     assert.deepEqual(packet.sources.map(file=>file.path),[path,...edges[i].map(j=>paths[j])]);
     assert.ok(packet.sources.slice(1).every(file=>file.text==='fixed '+file.path));
     await delay(3);
     if(worker===blocked)throw Object.assign(Error('Capacity exceeded'),{capacityBeforeOutput:true});
     if(path===crash)throw Error('Worker process exited');
     return {version:1,questions:[],tasks:[{id:'fixture',goal:packet.request,acceptance:['Pass the local test'],
       dependsOn:[],readPaths:packet.scope.readPaths,checks:packet.scope.checks,
       edits:[{path:mode==='illegal'&&i===1?'outside.cjs':path,after:mode==='overflow'&&i===1?'x'.repeat(8193):'fixed '+path}]}]};
   }finally{active.delete(worker.account);}
 };
 const task=runLead({message:{goal,profile:one,partner:two,workers,team,lead,executionGrant:grant,recordStep:entry=>h.step(id,entry)},
   parts,count:checks.length,original,base:grant.splitBase,runtime:{},ask,compile:proposal=>({plan:{tasks:proposal.tasks,finalChecks:checks}}),
   signal,emit:event=>events.push(event),guard:()=>{signal.throwIfAborted();if(stale)throw Error('Frozen inputs changed');}},
 (files,path)=>{
   if(path==='integration.test.cjs'&&(mode==='override'||mode==='correct'&&files.at(-1).text!=='corrected'))return {status:'failed',counts:{fail:1}};
   return {status:'exited'};
 }).then(result=>{h.apply({op:'goal-finish',id,state:'complete'});return result;},error=>{
   h.apply({op:'goal-finish',id,state:'uncertain'});throw error;
 });
 return {task,id,requests,events,lead,max:()=>max};
}

test('seven tasks resume by stable ID across three identities, rechecking corrected output',async t=>{
 validateGraph(parts,selection);
 const h=setup(t),workers=[one,two,one,three,one,two,three];
 const initial=run(h,{workers,blocked:two});
 await assert.rejects(initial.task,/eligible alternative/);
 const prior=initial.events.findLast(event=>event.checkpoint).checkpoint;
 assert.equal(prior.version,2);
 assert.deepEqual(prior.order,parts.map(graph.taskId));
 assert.deepEqual(initial.requests.map(row=>row.path).sort(),['a.cjs','b.cjs','d.cjs','e.cjs']);
 assert.equal(initial.requests.filter(row=>row.account===two.account).length,1);
 assert.equal(initial.max(),2);
 assert.deepEqual(graph.slotsOf(prior).map(Boolean),[true,false,false,true,true,false,false]);
 h.restart();
 const replacement=account('replacement','antigravity'),resumed=run(h,{workers:workers.map(worker=>worker===two?replacement:worker),prior,mode:'correct'});
 const result=await resumed.task;
 assert.deepEqual(resumed.requests.map(row=>row.path).sort(),['b.cjs','c.cjs','f.cjs','g.cjs']);
 assert.deepEqual(result.reviewProof.corrected,['g.cjs']);
 assert.equal(result.reviewProof.candidate,hash(result.draft.plan.tasks.map(task=>({path:task.edits[0].path,text:task.edits[0].after}))));
 const receipts=h.step(resumed.id);
 assert.equal(receipts.length,6);
 assert.equal(new Set(receipts.map(row=>row.attemptId)).size,6);
 assert.ok(receipts.every(row=>row.finished&&row.outcome.requestBytes<65536));
 const complete=resumed.events.findLast(event=>event.checkpoint).checkpoint;
 const changed=parts.map((part,i)=>i===1?{...part,input:hash('changed b')}:part);
 const revised=prepareLead(goal,changed,{splitBase:hash('new base')},one,three,complete,workers,{version:2});
 assert.deepEqual(graph.slotsOf(revised.checkpoint).map(Boolean),[true,false,false,true,true,true,false]);
 const reversed=[...parts].reverse().map(part=>({...part,after:part.after.map(index=>parts.length-index-1)}));
 const reordered=prepareLead(goal,reversed,grant,one,three,complete,[...workers].reverse(),{version:2});
 assert.ok(graph.slotsOf(reordered.checkpoint).every(Boolean));
});

test('graph rejects cycles and overlapping writes, and fences worker errors and stale scope',async t=>{
 assert.throws(()=>validateGraph(parts.map((part,i)=>i===0?{...part,after:[0]}:part),selection),/cycle/);
 assert.throws(()=>validateGraph(parts,{...selection,writePaths:['a','a-alt','a/nested',...paths.slice(3)]}),/Conflicting/);
 const workers=[one,two,one,three,one,two,three];
 for(const fault of [{crash:'b.cjs'},{mode:'illegal'},{mode:'overflow'},{mode:'override'},{stale:true}]){
   const h=setup(t),result=run(h,{workers,...fault});
   await assert.rejects(result.task,fault.stale?/Frozen/:fault.mode==='override'?/cannot override/:/unavailable|scope/);
   if(fault.stale)assert.equal(result.requests.length,0);
   if(fault.crash||['illegal','overflow'].includes(fault.mode)){
     assert.ok(result.requests.some(request=>request.path==='d.cjs'));
     assert.ok(!result.requests.some(request=>request.path==='c.cjs'||request.path==='g.cjs'));
   }
 }
});

test('canceling a leased worker fences descendants and never reaches the combined review',async t=>{
 const h=setup(t),controller=new AbortController();
 const result=run(h,{workers:[one,two,one,three,one,two,three],signal:controller.signal,onDispatch:()=>controller.abort()});
 await assert.rejects(result.task,{name:'AbortError'});
 assert.deepEqual(result.requests.map(request=>request.path),['a.cjs']);
 assert.ok(h.step(result.id).every(receipt=>receipt.outcome.status==='interrupted'));
});

test('routing can use three identities without widening a pinned request',()=>{
 const profiles={one:{...one,capabilities:{remainingCalls:3}},two:{...two,capabilities:{remainingCalls:2}},three:{...three,capabilities:{remainingCalls:2}}};
 assert.equal(new Set(assign(parts,profiles,'one',false).owners).size,3);
 assert.throws(()=>assign(parts,profiles,'one',true),/No eligible assignment/);
});

test('Core fences unreleased prerequisites and stale results and preserves legacy journals',t=>{
 const h=setup(t),id=randomUUID(),legacy=randomUUID(),accountHash=hash(one.account);
 const [a,b]=parts.map(graph.taskId);
 const step=(taskId,input)=>{const value={taskId,kind:'worker',account:accountHash,input:hash(input)};return {...value,attemptId:graph.attemptId(value)};};
 const first=step(a,'first'),second=step(b,'second');
 h.apply({op:'goal-reserve',id,project:'fixture',scope:'scope',digest:id,decision:'once',summary:{budget:2,
   teamGrant:{version:2,nodes:{[a]:{account:accountHash,after:[]},[b]:{account:accountHash,after:[a]}},reviewer:accountHash,rounds:1}}});
 assert.throws(()=>h.step(id,second),/prerequisites/);
 h.step(id,first);
 assert.throws(()=>h.step(id,first),/Account or worker slot already leased/);
 assert.throws(()=>h.step(id,{...first,input:hash('different'),outcome:{status:'verified'}}),/Invalid worker attempt/);
 h.step(id,{...first,outcome:{status:'verified'}});
 h.step(id,second);
 const review={taskId:'combined-review',kind:'review',input:hash('combined'),account:accountHash};
 assert.throws(()=>h.step(id,{...review,attemptId:graph.attemptId(review)}),/budget exhausted/);
 h.restart();
 assert.throws(()=>h.step(id,{...second,outcome:{status:'verified'}}),/Invalid worker lease/);
 assert.equal(h.step(id).find(row=>row.attemptId===second.attemptId).outcome.status,'unconfirmed');
 h.apply({op:'goal-reserve',id:legacy,project:'fixture',scope:'scope',digest:legacy,decision:'once',summary:{}});
 const old={kind:'worker',n:1,account:accountHash,input:hash('legacy')};
 h.step(legacy,old);h.step(legacy,{...old,outcome:{status:'verified'}});
 h.restart();
 assert.equal(h.step(legacy)[0].n,1);
 assert.equal(h.step(legacy)[0].outcome.status,'verified');
});
