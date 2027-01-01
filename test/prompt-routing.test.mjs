import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {discoverGraph,validateGraph} from '../desktop/auto-graph.mjs';
import {planTeam} from '../desktop/team-route.mjs';
import {validateCommand} from '../desktop/commands.cjs';
import {coordinator,resolveGoal,goalLedger} from '../desktop/goals.cjs';
import fixture from './t3-fixture.cjs';

const profiles={
 one:{name:'First',provider:'codex',account:'A'},
 two:{name:'Second',provider:'codex',account:'B'},
 google:{name:'Google',provider:'antigravity',account:'C'}
};
const catalog=async p=>({models:(p.provider==='antigravity'?['gemini-helium']:['gpt-6.3-astra','gpt-6.2-sol'])
  .map(id=>({id,efforts:['low','medium','high']}))});
const input={deliver:true,lead:'one',model:'gpt-6.2-sol',effort:'medium',text:fixture.goal};
const parts=['ui','service'].map(role=>({role,after:[],bytes:20,request:'Fix '+role}));
const plan=(overrides={})=>planTeam({parts,profiles,primary:'one',slots:[null,null],input,
 options:{capacity:new Set()},catalog,...overrides});

test('product mentions do not change the receiving subscription',()=>{
 const row={project:'fixture',selection:{writePaths:[],newPaths:[],checks:[]}};
 const pick=(text,lead='one')=>resolveGoal(row,{lead,text},profiles,id=>({id,generation:'1'})).profile;
 assert.equal(pick('Explain sign in with Google'),'one');
 assert.equal(pick('Build a page using Google Maps'),'one');
 assert.equal(pick('Review the form with ChatGPT login','google'),'google');
 assert.equal(pick('Fix checkout using Antigravity only'),'google');
 assert.equal(pick('Use only Google to fix checkout'),'google');
 assert.equal(pick('Use Codex to fix checkout','google'),'one');
});

test('scoped module tests can run together without inventing integration evidence',()=>{
 const project=mkdtempSync(join(tmpdir(),'rv-suite-'));
 for(const stem of ['discount','subtotal']){
   writeFileSync(join(project,stem+'.js'),'module.exports=()=>0;\n');
   writeFileSync(join(project,stem+'.test.js'),"require('node:test')('unit',()=>require('./"+stem+"')());");
 }
 const map=text=>discoverGraph(project,text,{id:'one',generation:'1'},[],true);
 const {parts,selection}=map('Fix subtotal and discount');
 assert.deepEqual(selection.checks,['discount.test.js','subtotal.test.js']);
 assert.deepEqual(map('Fix all failing tests').selection,selection);
 assert.equal(map('Fix subtotal'),null);
 assert.equal(map('Improve order accuracy'),null);
 assert.throws(()=>validateGraph(parts,selection),/missing integration/);
 assert.throws(()=>validateGraph(parts,{...selection,checks:selection.checks.slice(1)},true),/missing integration/);
 writeFileSync(join(project,'integration.test.js'),"require('node:test')('bad',()=>require('./subtotal')());");
 assert.throws(()=>map('Fix subtotal and discount'),/exercise all/);
});

test('named integration work maps separate test trees and preserves individual scope',()=>{
 const project=mkdtempSync(join(tmpdir(),'rv-map-'));
 for(const dir of ['src','tests'])mkdirSync(join(project,dir));
 for(const stem of ['discount','subtotal']){
   writeFileSync(join(project,'src',stem+'.js'),'module.exports=()=>0;\n');
   writeFileSync(join(project,'tests',stem+'.test.js'),"require('node:test')('unit',()=>require('../src/"+stem+"')());");
 }
 writeFileSync(join(project,'tests','cart.integration.test.js'),"require('node:test')('basket calculation',()=>require('../src/discount')(require('../src/subtotal')()));");
 const map=(text,excluded)=>discoverGraph(project,text,{id:'one',generation:'1'},excluded);
 for(const text of ['Fix basket calculation','Fix all failing tests','Repair subtotal and discount']){
   assert.deepEqual(map(text).selection.writePaths,['src/discount.js','src/subtotal.js']);
 }
 assert.equal(map('Fix subtotal'),null);
 assert.equal(map('Update the homepage'),null);
 assert.throws(()=>map('Fix basket calculation',['src/subtotal.js']),/excluded/);
});

test('prefer complementary parallel workers, honor exclusive requests, use separate catalog settings',async()=>{
 const routed=await plan();
 assert.deepEqual(routed.route.owners,['one','google']);
 assert.deepEqual(routed.plan.workers,[{model:'gpt-6.2-sol',effort:'medium'},{model:'gemini-helium',effort:'medium'}]);
 assert.equal(routed.plan.budget,5);
 assert.equal(routed.plan.reviewer.model,'gpt-6.3-astra');
 assert.equal(routed.plan.reviewer.effort,'high');
 assert.deepEqual((await plan({pinned:true})).route.owners,['one','one']);
 assert.deepEqual((await plan({parts:[parts[0],{...parts[1],after:[0]}]})).route.owners,['one','one']);
 const google=await plan({primary:'google',profiles:{google:profiles.google},input:{...input,lead:'google',model:'gemini-helium'}});
 assert.equal(google.plan.reviewer.model,'gemini-helium');
 await assert.rejects(plan({input:{...input,model:'wrong'}}),/unavailable/);
});

test('catalog failure never crosses a pin and known limits reserve the reviewer first',async()=>{
 const withoutGoogle=async p=>p.provider==='codex'?catalog(p):Promise.reject(Error('offline'));
 assert.deepEqual((await plan({catalog:withoutGoogle})).route.owners,['one','two']);
 await assert.rejects(plan({pinned:true,catalog:async()=>({models:[]})}),/verify/);
 const limited=remainingCalls=>plan({profiles:{one:{...profiles.one,capabilities:{remainingCalls}}}});
 const result=await limited(3);
 assert.equal(result.plan.budget,3);
 assert.equal(result.plan.reviewer.rounds,1);
 assert.deepEqual(result.plan.repairs,[false,false]);
 await assert.rejects(limited(2),/capacity/);
});

test('composer lead permits only disclosed handoffs and provider-only constraints win',async()=>{
 const project=mkdtempSync(join(tmpdir(),'rv-lead-'));
 const unchanged=fixture.setup(project);
 const row={id:'test',project,selection:{readPaths:[],writePaths:[],newPaths:[],checks:[]}};
 const seen=[],sent=[];
 const run=coordinator({
   profiles:()=>profiles,core:{goal:async ({op})=>op==='goal-reserve'?'new':null},
   askInChat:async(_,title,details)=>{seen.push({title,details});return 'cancel';},
   operation:async m=>{
     if(m.action==='repository')return {checks:['integration.test.cjs']};
     if(m.action==='auto-graph')return discoverGraph(project,m.goal,m.recipient);
     if(m.action==='chat-capabilities')return catalog(m.profile);
     assert.fail(m.action);
   }
 },(id,p)=>({id,name:p.name,generation:p.account}));
 const submit=async(body,extra={})=>run(row,{...validateCommand({version:1,action:'goal-submit',id:row.id,requestId:randomUUID(),
   ...input,text:body,...extra}),permissionMode:'full'},async(command,goal)=>{sent.push({command,goal});return {};});
 assert.match((await submit(fixture.goal)).reason,/Canceled/);
 assert.equal(sent.length,0);
 assert.match(seen[0].details,/Google/);
 assert.match(seen[0].details,/Review combined edits with First/);
 await submit(fixture.goal+' using Antigravity only');
 assert.equal(sent[0].command.profile,'google');
 assert.equal(sent[0].command.model,undefined);
 assert.deepEqual(sent[0].goal.graph.route.owners,['google','google']);
 await submit(fixture.goal+' using one agent');
 assert.deepEqual(sent[1].goal.graph.route.owners,['one','one']);
 await assert.rejects(submit(fixture.goal,{pin:'one'}),/one lead/);
 unchanged();
});

test('remembered teams list recipients, bind models and stop on revocation or the fifth use',async t=>{
 const db=new DatabaseSync(':memory:');
 t.after(()=>db.close());
 const project=mkdtempSync(join(tmpdir(),'rv-team-permission-'));
 const unchanged=fixture.setup(project);
 const mapped=discoverGraph(project,fixture.goal,{id:'one',generation:'A'});
 let prompts=0;
 const run=coordinator({
   profiles:()=>profiles,core:{goal:goalLedger(db)},
   askInChat:async(_row,_title,_details,remember)=>{prompts++;return remember?'remember':'once';},
   operation:async m=>{
     if(m.action==='repository')return {checks:mapped.selection.checks};
     if(m.action==='auto-graph')return mapped;
     if(m.action==='chat-capabilities')return catalog(m.profile);
     assert.fail(m.action);
   }
 },(id,p)=>({id,name:p.name,generation:p.account}));
 const row=()=>({id:randomUUID(),project,selection:{readPaths:[],writePaths:[],newPaths:[],checks:[]}});
 const send=async(extra={})=>{
   const task=row(),requestId=randomUUID();
   const result=await run(task,{...input,id:task.id,action:'goal-submit',version:1,requestId,policy:'auto',...extra},
     async()=>({turn:{id:requestId,status:'complete'}}));
   assert.equal(result.conversation.turn.status,'complete');
 };
 const read=()=>run(row(),{action:'goal-permissions'});
 await send();
 const grant=await read();
 assert.equal(grant.recipient,'First + Google');
 assert.equal(grant.remaining,4);
 for(let i=0;i<4;i++)await send();
 assert.equal(prompts,1);
 assert.equal(await read(),null);
 await send();
 assert.equal(prompts,2);
 await send({effort:'high'});
 assert.equal(prompts,3);
 await run(row(),{action:'goal-revoke'});
 assert.equal(await read(),null);
 await send({effort:'high'});
 assert.equal(prompts,4);
 unchanged();
});
