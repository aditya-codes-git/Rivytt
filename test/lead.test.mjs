import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareLead,runLead} from '../desktop/lead.mjs';
import {splitInputs} from '../desktop/delegate.mjs';

const goal='Define contract\nSet currency\nAfter 1: Build API\nAfter 1: Build UI';
const writePaths=['contract','currency','api','ui'];
const selection={writePaths,checks:writePaths.map(p=>p+'.test'),readPaths:[],newPaths:[]};
const parts=splitInputs(selection,goal);
const profile={account:'A'},partner={account:'B'},executionGrant={splitBase:'pinned'};
function fixture(second=partner,prior){
 const lead=prepareLead(goal,parts,executionGrant,profile,second,prior);
 const message={goal,lead,profile,partner:second,executionGrant};
 const original=[...selection.checks,...writePaths].map(path=>({path,text:'original'}));
 const events=[],calls=[],controller=new AbortController(),signal=controller.signal;
 let active=0,peak=0;
 const options={message,parts,count:4,original,base:'pinned',runtime:{},signal,guard:()=>signal.throwIfAborted(),
   emit:e=>events.push(e),compile:p=>p,ask:async({sources,scope},s,worker)=>{
     const path=scope.writePaths[0];
     calls.push([path,worker.account]);
     assert.deepEqual(sources.slice(1),['api','ui'].includes(path)?[{path:'contract',text:'verified contract'}]:[]);
     peak=Math.max(++active,peak);
     await new Promise(resolve=>setImmediate(resolve));active--;
     return {version:1,questions:[],tasks:[{checks:scope.checks,edits:[{path,after:'verified '+path}],readPaths:[path],dependsOn:[]}]};
   }};
 return {options,events,calls,controller,peak:()=>peak,run:(check=async()=>({status:'exited'}))=>runLead(options,check)};
}
test('lead rejects cycles, missing edges, overlap, changed recipient and unapproved changes before spend',async()=>{
 for(const bad of ['After 3: Define contract','After 5: Define contract','After 1: Define contract'])
   assert.throws(()=>splitInputs(selection,goal.replace('Define contract',bad)),/cycle|Missing/);
 assert.throws(()=>splitInputs({...selection,writePaths:['a','a','b','c']},goal),/Select/);
 for(const mutate of [o=>o.message.partner={account:'C'},o=>o.message.lead.approval='',o=>o.parts=parts.slice(1)]){
   const f=fixture();mutate(f.options);await assert.rejects(f.run(),/Review/);assert.equal(f.calls.length,0);
 }
});
test('one slot serial, two overlap, verified output only, combined checks and stable owners',async()=>{
 for(const second of [profile,partner]){
   const f=fixture(second);
   const result=await f.run();
   assert.equal(f.peak(),second===profile?1:2);
   assert.deepEqual(f.calls.map(([p])=>p),writePaths);
   assert.deepEqual(result.draft.tasks[3].dependsOn,['worker-1']);
   assert.equal(f.events.filter(e=>e.stage.startsWith('Integrated')).length,4);
   const cp=f.events.findLast(e=>e.checkpoint).checkpoint;
   const resume=fixture(profile,cp);
   await resume.run();assert.equal(resume.calls.length,0);
   assert.equal(resume.events.findLast(e=>e.checkpoint).checkpoint.slots[1].owner,cp.slots[1].owner);
   const changed=goal.replace('Define','Redesign');
   const revised=prepareLead(changed,splitInputs(selection,changed),executionGrant,profile,second,cp);
   assert.deepEqual(revised.checkpoint.slots.map(Boolean),[false,true,false,false]);
   const altered=structuredClone(cp);altered.slots[0].task.edits[0].after='altered';
   assert.throws(()=>fixture(profile,altered),/checkpoint changed/);
 }
});
test('quota loss fences account once, independent work survives restart and reassignment',async()=>{
 const f=fixture(),ask=f.options.ask;
 f.options.ask=(ctx,s,w)=>{if(w===profile){f.calls.push(['blocked']);throw Error('quota');}return ask(ctx,s,w);};
 await assert.rejects(f.run(),/unavailable/);
 assert.deepEqual(f.calls,[['blocked'],['currency','B']]);
 const prior=JSON.parse(JSON.stringify(f.events.at(-1).checkpoint));
 const resume=fixture(profile,prior);
 await resume.run();
 assert.deepEqual(resume.calls,[['contract','A'],['api','A'],['ui','A']]);
});
test('failed upstream never shared, cancellation stops downstream, integration failure fences review',async()=>{
 const f=fixture();
 await assert.rejects(f.run(async(_,test)=>({status:test==='contract.test'?'failed':'exited'})),/contract.test/);
 assert.equal(f.calls.length,2);
 const cancelled=fixture(profile);
 await assert.rejects(cancelled.run(async()=>{cancelled.controller.abort();return {status:'exited'};}),/abort/i);
 assert.equal(cancelled.calls.length,1);
 const regression=fixture();
 await assert.rejects(regression.run(async(files,test)=>({status:files.length===5&&test==='ui.test'?'failed':'exited'})),/Worker 4/);
 const retry=fixture(partner,regression.events.at(-1).checkpoint);
 await retry.run();assert.deepEqual(retry.calls,[['ui','B']]);
});

test('declined handoff and a changed recipient during review spend nothing',async()=>{
 const {default:Conversations}=await import('../desktop/conversations.cjs');
 const {default:workspace}=await import('../desktop/workspace.cjs');
 const {mkdtempSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const root=mkdtempSync(join(tmpdir(),'lead-consent-'));
 const conversations=new Conversations(join(root,'history.json')),row=conversations.create(root);
 const profiles={one:profile,two:partner};
 let prompts=0;
 const call=workspace({conversations,profiles:()=>profiles,operation:async m=>{
   assert.equal(m.action,'lead-plan');
   return {selection,grant:{...executionGrant,recipient:m.recipient}};
 },confirm:async(title,detail)=>{
   assert.match(detail,/Also share verified output of contract/);
   if(++prompts===1)return false;
   profiles.two={account:'replacement'};
   return true;
 }});
 const send=()=>call({version:1,action:'send',mode:'split',id:row.id,profile:'one',partner:'two',requestId:crypto.randomUUID(),text:goal});
 await send();
 await assert.rejects(send(),/Recipients changed/);
 assert.equal(prompts,2);
 assert.equal(row.messages.length,0);
 assert.equal(row.leadCheckpoint,undefined);
});
