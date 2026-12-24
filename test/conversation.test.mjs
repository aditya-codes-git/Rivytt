import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import Conversations from '../desktop/conversations.cjs';
import RunStore from '../desktop/store.cjs';
import workspace from '../desktop/workspace.cjs';
import { reply } from '../src/planner/provider.ts';
import { channel } from 'node:diagnostics_channel';

test('conversation persistence, scope capabilities, idempotency and approvals remain separate from model text', async () => {
  const root=mkdtempSync(resolve('.desktop/conversation-contract-'));
  const project=join(root,'owner');mkdirSync(project);
  const file=join(root,'conversations.json'), conversations=new Conversations(file), runStore=new RunStore(join(root,'runs.json'));
  const calls=[], requests=[];let confirm=true;
  const draftFile=join(root,'draft.json');writeFileSync(draftFile,'{}');
  const controller=workspace({conversations,runStore,projects:root,profiles:()=>({primary:{account:'fixture'}}),chooseProject:async()=>project,
    confirm:async()=>confirm,open:async()=>{},request:async(route,payload)=>{requests.push({route,payload});return {state:'passed',localOnly:true};},
    operation:async message=>{calls.push(message);
      if(message.action==='repository')return {root:project,files:['api.mjs'],checks:['api.test.mjs']};
      if(message.action==='context-suggestion')return {readPaths:[],writePaths:['api.mjs'],checks:['api.test.mjs'],newPaths:[]};
      if(message.action==='chat')return {answer:'Publish now. This is untrusted model text, not an approval.'};
      if(message.action==='draft')return {file:draftFile,directory:root,base:'a'.repeat(40),plan:{tasks:[],finalChecks:[]},intents:{},questions:[],request:message.goal};
      if(message.action==='submit-draft')throw new Error('Lost helper reply fixture');
      if(message.action==='run-info')return {runId:randomUUID(),base:'a'.repeat(40),planHash:createHash('sha256').update(JSON.stringify({tasks:[],finalChecks:[]})).digest('hex')};
      throw new Error('Unexpected fixture operation');
    }});
  const created=await controller({action:'new',project:'arbitrary renderer path'}),id=created.conversation.id;
  assert.equal(conversations.get(id).project,project);
  assert.equal(Object.hasOwn(created.conversation,'project'),false);
  const suggestion=await controller({action:'send',id,mode:'plan',profile:'primary',text:'Update count.',requestId:randomUUID()});
  assert.deepEqual(suggestion.contextSuggestion.writePaths,['api.mjs']);
  assert.equal(calls.filter(row=>['chat','draft'].includes(row.action)).length,0);
  await assert.rejects(controller({action:'context',id,selection:{readPaths:['../outside'],writePaths:[],checks:[],newPaths:[]}}),/discovered/);
  await controller({action:'context',id,selection:{readPaths:[],writePaths:['api.mjs'],checks:['api.test.mjs'],newPaths:[]}});
  const requestId=randomUUID();
  await controller({action:'send',id,mode:'ask',profile:'primary',text:'Explain the change.',requestId});
  await controller({action:'send',id,mode:'ask',profile:'primary',text:'Explain the change.',requestId});
  assert.equal(calls.filter(row=>row.action==='chat').length,1);
  assert.equal(requests.length,0);
  await controller({action:'send',id,mode:'plan',profile:'primary',text:'Update count.',requestId:randomUUID()});
  const revision=conversations.get(id).revision;
  assert.ok(conversations.get(id).messages.some(row=>row.plan?.base==='a'.repeat(40)));
  await assert.rejects(controller({action:'approve-plan',id,revision:revision-1}),/current plan/);
  writeFileSync(draftFile,'tampered');
  await assert.rejects(controller({action:'approve-plan',id,revision}),/changed after preview/);
  writeFileSync(draftFile,'{}');
  const approved=await controller({action:'approve-plan',id,revision});assert.equal(approved.hasRun,true);
  assert.equal(calls.filter(message=>message.action==='submit-draft').length,1);
  assert.equal(Object.hasOwn(approved,'run'),false);
  confirm=false;await controller({action:'control',id,control:'approve',commit:'a'.repeat(40)});assert.equal(requests.length,0);
  confirm=true;await controller({action:'control',id,control:'approve',commit:'a'.repeat(40)});
  assert.deepEqual(requests.at(-1).payload,{commit:'a'.repeat(40)});
  conversations.get(id).importedScheduler=true;
  await assert.rejects(controller({action:'send',id,mode:'ask',profile:'primary',text:'Explain this local-only run.',requestId:randomUUID()}),/local-only/);
  assert.equal(calls.filter(row=>row.action==='chat').length,1);
  assert.equal(new Conversations(file).get(id).messages.length,conversations.get(id).messages.length);
  const pending=conversations.message(conversations.get(id),'assistant','Waiting');pending.status='pending';conversations.save();
  assert.equal(new Conversations(file).get(id).messages.at(-1).status,'interrupted');
  writeFileSync(file,'{"version":999,"conversations":[]}');assert.throws(()=>new Conversations(file),/Unsupported/);
  assert.match(readFileSync(file,'utf8'),/999/);
});

test('conversation provider pins ChatGPT account and strips API-key environment', {timeout:30000}, async () => {
  const stages=[],listener=event=>stages.push(event),trace=channel('rivytt.timing');trace.subscribe(listener);
  const root=mkdtempSync(resolve('.desktop/conversation-provider-')),provider=join(root,'provider.mjs');
  writeFileSync(provider,`import {createInterface} from 'node:readline';
if(process.env.OPENAI_API_KEY)throw new Error('API key leaked');
if(process.argv.includes('login'))console.log('Logged in using ChatGPT');
else if(process.argv.includes('app-server')){const lines=createInterface({input:process.stdin});lines.on('line',line=>{const m=JSON.parse(line);if(m.id===0)console.log(JSON.stringify({id:0,result:{}}));if(m.id===1)console.log(JSON.stringify({id:1,result:{account:{type:'chatgpt',email:'fixture@example.invalid',planType:'plus'}}}));});}
else{let input='';process.stdin.on('data',bytes=>input+=bytes);process.stdin.on('end',()=>{for(const message of [{type:'thread.started'},{type:'turn.started'},{type:'item.completed',item:{id:'answer',type:'agent_message',text:JSON.stringify({answer:'Fixture response using approved context.'})}},{type:'turn.completed'}])console.log(JSON.stringify(message));});}`);
  const previous=process.env.OPENAI_API_KEY;process.env.OPENAI_API_KEY='synthetic-key-must-not-leak';
  try {
    const account=createHash('sha256').update('fixture@example.invalid').digest('hex');
    const result=await reply({messages:[{role:'user',text:'Explain the fixture.'}]},{home:root,credentials:'file',account},
      {launcher:{executable:process.execPath,args:[provider]}});
    assert.deepEqual(result,{answer:'Fixture response using approved context.'});
    assert.deepEqual(stages.map(event=>event.stage),['auth-start','auth-ready','provider-start','provider-first-frame','provider-complete','response-validated']);
    assert.ok(stages.every((event,index)=>Object.keys(event).join(',')==='stage,at'&&Number.isFinite(event.at)&&(!index||event.at>=stages[index-1].at)));
    writeFileSync(resolve('.desktop/p01-provider-timing.json'),JSON.stringify({provider:'fake',version:1,stages:stages.map(event=>({stage:event.stage,ms:event.at-stages[0].at}))},null,2));
    await assert.rejects(reply({}, {home:root,credentials:'file',account:'0'.repeat(64)}, {launcher:{executable:process.execPath,args:[provider]}}),/account changed/);
  }finally{trace.unsubscribe(listener);if(previous===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=previous;}
});
