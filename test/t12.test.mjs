import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {assign,routeIdentity,routeMatch} from '../desktop/auto-graph.mjs';
import {CodexEvents} from '../src/codex-events.ts';
import {AntigravityEvents} from '../src/antigravity.ts';
import supervise from '../desktop/core-supervisor.cjs';
import workspace from '../desktop/workspace.cjs';
import Conversations from '../desktop/conversations.cjs';
import fixture from './t11-fixture.cjs';

const digest=text=>createHash('sha256').update(text).digest('hex');
test('only matched verified outcomes influence qualified assignments and pins win',()=>{
 const profiles={codex:{account:'A'},google:{account:'B',provider:'antigravity'}};
 const part={role:'service',request:'repair totals',runtime:'node',after:[],input:'frozen',bytes:60};
 const facts=Object.values(profiles).flatMap((profile,i)=>Array.from({length:3},()=>({
   key:routeMatch(profile,part),passed:true,ms:i?1000:18000,bytes:400
 })));
 const pick=(pinned,capacity=[],observations=facts,parts=[part])=>assign(parts,profiles,'codex',pinned,{},[],{capacity:new Set(capacity),observations});
 assert.equal(pick(false).owners[0],'google');
 assert.match(pick(false).reasons[0],/3 matched outcomes/);
 assert.equal(pick(true).owners[0],'codex');
 assert.equal(pick(false,[routeIdentity(profiles.google)]).owners[0],'codex');
 assert.throws(()=>pick(true,[routeIdentity(profiles.codex)]),/No eligible/);
 assert.equal(pick(false,[],facts,[{...part,input:'changed'}]).owners[0],'codex');
 profiles.google.capabilities={remainingCalls:0};
 assert.equal(pick(false).owners[0],'codex');
});

test('late output, nonterminal errors, and unconfirmed diagnostics never authorize a switch',()=>{
 for(const kind of ['denied','late','nonterminal']){
   const stream=new CodexEvents();
   const start=[{type:'thread.started'},{type:'turn.started'}];
   if(kind==='late')start.push({type:'item.completed',item:{id:'late',type:'agent_message',text:'{}'}});
   start.push({type:kind==='nonterminal'?'error':'turn.failed',error:{code:'usage_limit_reached'}});
   stream.push(Buffer.from(start.map(value=>JSON.stringify(value)).join('\n')));
   assert.equal(stream.finishText(1).blocked,'blocked_capacity');
   assert.equal(stream.capacityBeforeOutput,kind==='denied');
 }
 for(const late of [false,true]){
   const stream=new AntigravityEvents();
   const events=[{event:'init',init:{permission_mode:'strict'}}];
   if(late)events.push({event:'step_update',step_update:{step_type:'agent_response'}});
   events.push({event:'result',result:{status:'ERROR',error:{code:'RESOURCE_EXHAUSTED',message:'Quota unavailable'}}});
   stream.push(Buffer.from(events.map(value=>JSON.stringify(value)).join('\n')));
   assert.throws(()=>stream.finish(),error=>error.kind==='blocked_capacity'&&error.capacityBeforeOutput===!late);
 }
});

test('capacity recovery needs fresh consent, retains verified work, and dispatches exactly one alternate call',
 {skip:process.env.RIVYTT_CHECK_DOCKER!=='1',timeout:150000},async t=>{
 const directory=mkdtempSync(join(tmpdir(),'rivytt-t12-'));
 const project=mkdtempSync(join(tmpdir(),'rivytt-t12-project-'));
 const unchanged=fixture.setup(project),store=join(directory,'history.json'),capture=join(directory,'worker');
 const id=new Conversations(store).create(project).id;
 const profile=(provider,mode,email,extra=[])=>({provider,account:digest(email),name:provider==='codex'?'Fixture ChatGPT':'Fixture Google',
   credentials:'file',home:directory,launcher:{executable:process.execPath,args:[resolve('test/t12-peer.mjs'),capture,mode,...extra]}});
 const profiles={one:profile('codex','capacity','fixture@example.invalid'),two:profile('antigravity','ok','synthetic-google@example.invalid',['--google'])};
 const events=()=>readFileSync(capture+'.routes','utf8').trim().split('\n').map(JSON.parse);
 let core,allow=true,details;
 const open=()=>{
   core?.close();core=supervise(process.execPath,directory);
   return workspace({core,conversations:new Conversations(store),profiles:()=>profiles,projects:join(directory,'projects'),
     operation:(m,o)=>core.execute(m,o),confirm:async(_,text)=>{details=text;return allow;}});
 };
 t.after(()=>{core?.close();unchanged();});
 const submit=(pin)=>({id,version:1,action:'goal-submit',text:fixture.goal,requestId:randomUUID(),...(pin&&{pin})});
 let api=open();
 const initial=submit(),partial=await api(initial);
 assert.equal(partial.conversation.leadResume.verified,1);
 assert.equal(partial.conversation.plan,undefined);
 assert.equal(events().length,2);
 api=open();
 assert.match((await api(submit('one'))).reason,/pinned account/);
 allow=false;
 assert.match((await api(submit())).reason,/Canceled/);
 assert.match(details,/Resume after capacity loss/);
 assert.match(details,/analytics.py · Fixture Google/);
 assert.equal(events().length,2);
 assert.match((await api(initial)).reason,/already recorded/);
 assert.equal(events().length,2);
 allow=true;
 const resumed=await api(submit());
 assert.equal(resumed.conversation?.turn.status,'complete',resumed.reason||resumed.conversation?.messages.at(-1).text);
 assert.equal(resumed.conversation.turn.accountName,'Fixture Google');
 assert.equal(events().length,3);
 assert.equal(events().at(-1).provider,'antigravity');
 assert.equal(events().at(-1).path,'analytics.py');
 const [record]=await api({id,version:1,action:'goal-history'});
 assert.equal(record.steps.length,1);
 assert.ok(record.steps[0].outcome.requestBytes>0);
 assert.deepEqual(Object.fromEntries(resumed.conversation.plan.plan.tasks.flatMap(task=>task.edits.map(edit=>[edit.path,edit.after]))),fixture.accepted);
});
