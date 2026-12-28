import test from 'node:test';
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {mkdtempSync,readFileSync,appendFileSync,existsSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {tmpdir} from 'node:os';
import {createHash,randomUUID} from 'node:crypto';
import {discoverGraph} from '../desktop/auto-graph.mjs';
import fixture from './t11-fixture.cjs';
import Conversations from '../desktop/conversations.cjs';
import supervise from '../desktop/core-supervisor.cjs';
import workspace from '../desktop/workspace.cjs';

const temp=()=>mkdtempSync(join(tmpdir(),'rivytt-t11-'));
const idFor=text=>createHash('sha256').update(text).digest('hex');

test('one request maps mixed checks and freezes integration and ownership',()=>{
 const project=temp();fixture.setup(project);
 const run=()=>discoverGraph(project,fixture.goal,{id:'mock',generation:'1'});
 const first=run();
 assert.deepEqual(first.parts.map(part=>[part.runtime,part.path,part.after]),[['python','analytics.py',[]],['node','login.cjs',[]]]);
 appendFileSync(join(project,'integration.test.cjs'),'\n');
 assert.notEqual(run().parts[0].input,first.parts[0].input);
 assert.throws(()=>discoverGraph(project,fixture.goal,{id:'mock',generation:'1'},['analytics.py']),/excluded/);
 const ordered=discoverGraph(project,fixture.goal.replace(' and ',' then '),{id:'mock',generation:'1'});
 assert.deepEqual(ordered.parts[0].after,[1]);
});

function harness(t,modes=[],dual=false){
 const dir=temp(),root=temp(),unchanged=fixture.setup(root,modes.includes('--go-t11')),file=join(dir,'history.json');
 const id=new Conversations(file).create(root).id;
 const capture=join(dir,'worker'),accounts={};
 for(const [index,key] of (dual?['one','two']:['one']).entries())accounts[key]={
   name:'Fixture '+key,provider:'codex',account:idFor((index?'second':'fixture')+'@example.invalid'),credentials:'file',home:temp(),
   launcher:{executable:process.execPath,args:[resolve('test/p03-provider.mjs'),capture,'--t11',...modes,...(index?['--second']:[])]}
 };
 let core;
 function reopen(){
   core?.close();core=supervise(process.execPath,dir);
   return workspace({core,conversations:new Conversations(file),profiles:()=>accounts,projects:join(dir,'projects'),
     operation:(m,o)=>core.execute(m,o),confirm:async()=>true});
 }
 t.after(()=>{core?.close();unchanged();});
 const goal=()=>({version:1,action:'goal-submit',id,text:fixture.goal,requestId:randomUUID()});
 const events=()=>existsSync(capture+'.events')?readFileSync(capture+'.events','utf8').trim().split('\n').filter(Boolean).map(JSON.parse):[];
 return {reopen,goal,events,id,accounts,file};
}
const docker=process.env.RIVYTT_CHECK_DOCKER==='1';
const edits=row=>Object.fromEntries(row.plan.plan.tasks.flatMap(task=>task.edits.map(edit=>[edit.path,edit.after])));

test('mixed Auto compares serial and parallel receipts and resumes after a worker exits',{skip:!docker,timeout:180000},async t=>{
 const one=harness(t),two=harness(t,['--drop'],true);
 const serial=await one.reopen()(one.goal());
 assert.equal(serial.conversation.turn.status,'complete',serial.conversation.messages.at(-1).text);
 assert.deepEqual(one.events().map(event=>event.status),['start','end','start','end']);
 const partial=await two.reopen()(two.goal());
 assert.equal(partial.conversation.leadResume.verified,1);
 assert.equal(partial.conversation.plan,undefined);
 assert.deepEqual(two.events().map(event=>event.status),['start','start','end','end']);
 for(const profile of Object.values(two.accounts))profile.launcher.args=profile.launcher.args.filter(arg=>arg!=='--drop');
 const resumed=await two.reopen()(two.goal());
 assert.equal(resumed.conversation.turn.status,'complete',resumed.conversation.messages.at(-1).text);
 assert.deepEqual(edits(resumed.conversation),edits(serial.conversation));
 assert.deepEqual(edits(resumed.conversation),fixture.accepted);
 assert.equal(two.events().filter(e=>e.path==='login.cjs'&&e.status==='start').length,1);
 const duration=Math.min(...two.events().filter(e=>e.status==='end').slice(0,2).map(e=>e.at))-
   Math.max(...two.events().filter(e=>e.status==='start').slice(0,2).map(e=>e.at));
 assert.ok(duration>0);console.log('Measured mixed-worker overlap ms',duration);
});

test('mixed Auto bounds repair and preserves verified work when a worker conflicts',{skip:!docker,timeout:180000},async t=>{
 const repaired=harness(t,['--repair'],true),api=repaired.reopen();
 const fixed=await api(repaired.goal());
 assert.equal(fixed.conversation.turn.status,'complete',fixed.conversation.messages.at(-1).text);
 const [run]=await api({version:1,action:'goal-history',id:repaired.id});
 assert.equal(run.steps.filter(s=>s.kind==='repair-worker').length,1);
 assert.equal(repaired.events().filter(e=>e.status==='start').length,3);
 const guarded=harness(t,['--conflict'],true);
 const rejected=await guarded.reopen()(guarded.goal());
 assert.equal(rejected.conversation.plan,undefined);
 assert.equal(rejected.conversation.leadResume.verified,1);
 assert.equal(guarded.events().filter(e=>e.status==='start').length,2);
});


test('Stop cancels both in-flight mixed workers and records no result',{skip:!docker,timeout:90000},async t=>{
 const stalled=harness(t,['--hold'],true),api=stalled.reopen();
 const request=stalled.goal(),pending=api(request);
 const deadline=Date.now()+60000;
 while(stalled.events().length<2&&Date.now()<deadline)await delay(100);
 assert.deepEqual(stalled.events().map(event=>event.status),['start','start']);
 const turnId=new Conversations(stalled.file).get(stalled.id).turn.id;
 await api({version:1,action:'interrupt',id:stalled.id,turnId});
 const result=await pending;
 assert.equal(result.conversation.turn.status,'interrupted');
 assert.equal(result.conversation.plan,undefined);
 const [record]=await api({version:1,action:'goal-history',id:stalled.id});
 assert.deepEqual(record.steps.map(step=>step.outcome.status),['interrupted','interrupted']);
});


test('mixed Go and Node use a pinned Go image and a fresh Node contract check',{skip:!docker,timeout:175000},async t=>{
 const go=harness(t,['--go-t11'],true);
 const result=await go.reopen()(go.goal());
 assert.equal(result.conversation.turn.status,'complete',result.conversation.messages.at(-1).text);
 assert.deepEqual(edits(result.conversation),fixture.goAccepted);
});
