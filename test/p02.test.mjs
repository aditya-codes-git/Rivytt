import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {CodexSessionHost,provisionalAnswer} from '../src/planner/session-host.ts';
import Conversations from '../desktop/conversations.cjs';
import createWorkspace from '../desktop/workspace.cjs';
const account=createHash('sha256').update('fixture@example.invalid').digest('hex');
const profile={home:resolve('.desktop/p02'),account,credentials:'file'};
const context={project:'Safe fixture',sources:[],messages:[{role:'user',text:'Question'}]};
function host(mode='ok'){return new CodexSessionHost(profile,{executable:process.execPath,args:[resolve('test/p02-provider.mjs'),mode]});}

test('native host negotiates real controls, streams before completion and reuses its own thread',async()=>{
 const peer=host(),updates=[],stages=[];try{
  const request={...context,messages:[{role:'assistant',text:'Prior approved answer. '.repeat(32)},...context.messages]};
  const start=performance.now(),catalog=await peer.capabilities();
  assert.equal(catalog.transport,'codex-app-server');assert.deepEqual(catalog.models[0].efforts,['low','high']);
  const first=await peer.reply(request,{signal:new AbortController().signal,model:'fixture-model',effort:'low',update:text=>updates.push({text,ms:performance.now()-start})});
  const finished=performance.now()-start;assert.equal(first.session.continuity,'reconstructed');assert.ok(updates.some(value=>value.ms<finished));assert.ok(updates.every(value=>!value.text.includes('MUST NOT APPEAR')));
  stages.push({kind:'cold',totalMs:finished,firstTextMs:updates[0].ms,...first.session.transfer});
  const warm=performance.now();const second=await peer.reply(request,{signal:new AbortController().signal,model:'fixture-model',effort:'low',update:()=>{}});
  assert.equal(first.session.threadId,second.session.threadId);assert.equal(second.session.continuity,'warm');stages.push({kind:'warm',totalMs:performance.now()-warm,...second.session.transfer});
  assert.ok(second.session.transfer.savedBytes>0);
  assert.ok(second.session.transfer.sentBytes<first.session.transfer.sentBytes);
  assert.equal(first.session.transfer.calls+second.session.transfer.calls,2);
  const revised=await peer.reply(context,{signal:new AbortController().signal,model:'fixture-model',effort:'high',update:()=>{}});
  assert.equal(revised.session.continuity,'reconstructed');
  assert.notEqual(revised.session.threadId,second.session.threadId);
  const reset=await peer.reply({...context,historyPolicyKey:'new scope'},{signal:new AbortController().signal,model:'fixture-model',effort:'high',update:()=>{}});
  assert.notEqual(reset.session.threadId,revised.session.threadId);
  await assert.rejects(peer.reply(context,{signal:new AbortController().signal,model:'missing',update:()=>{}}),/unavailable/);
  await assert.rejects(peer.reply(context,{signal:new AbortController().signal,model:'fixture-model',effort:'xhigh',update:()=>{}}),/unavailable/);
  writeFileSync(resolve('.desktop/p02/replay-timing.json'),JSON.stringify({provider:'fake',stages},null,2));
 }finally{await peer.close();}
});

test('identity, expiry, policy, tool, disconnect and output failures close native turns without retry',async()=>{
 for(const mode of ['wrong','expired','changed','bad-policy','network-policy','tool','request','disconnect','flood','malformed','invalid-answer']){
  const peer=host(mode);try{await assert.rejects(peer.reply(context,{signal:new AbortController().signal,update:()=>{}}),undefined,mode);}finally{await peer.close();}
 }
 const peer=host('old');try{assert.equal((await peer.capabilities()).transport,'restricted-cli');}finally{await peer.close();}
 const missing=new CodexSessionHost(profile,{executable:resolve('.desktop/p02/no-such-cli.exe'),args:[]});try{assert.equal((await missing.capabilities()).transport,'restricted-cli');}finally{await missing.close();}
});

test('interrupt closes the native connection and never returns a late completion',async()=>{
 const peer=host('hold'),controller=new AbortController();let seen=false;
 try{await assert.rejects(peer.reply(context,{signal:controller.signal,update:()=>{if(!seen){seen=true;controller.abort();}}}),/interrupted/);assert.equal(seen,true);await assert.rejects(peer.capabilities(),/closed/);}finally{await peer.close();}
 assert.equal(provisionalAnswer('{"answer":"Line\\nnext\\u263a'),'Line\nnext☺');assert.equal(provisionalAnswer('{"answer":"prefix\\u26'),'prefix');
});

test('interrupt during account verification cannot dispatch a generation',async()=>{
 const peer=host('slow-auth'),controller=new AbortController();try{await peer.capabilities();setTimeout(()=>controller.abort(),20);await assert.rejects(peer.reply(context,{signal:controller.signal,update:()=>{throw Error('Unexpected output');}}),/interrupted/);}finally{await peer.close();}
});

test('both account types fence ignored cancellation, preserve history and reconstruct on reopen',async()=>{
 for(const provider of ['codex','antigravity']){
  const root=mkdtempSync(resolve('.desktop/p02/core-')),owner=join(root,'owner');mkdirSync(owner);
  const store=new Conversations(join(root,'conversations.json')),row=store.create(owner),id=randomUUID();let complete,progress;
  const workspace=createWorkspace({conversations:store,profiles:()=>({one:{provider,name:'Fixture account'}}),operation:async(_input,options)=>{progress=options.onProgress;return new Promise(resolve=>{complete=resolve;});}});
  const running=workspace({action:'send',id:row.id,profile:'one',mode:'ask',requestId:id,text:'First request'});
  await new Promise(resolve=>setImmediate(resolve));
  if(provider==='codex'){
   progress({session:{continuity:'warm',model:'fixture-model'}});
   assert.equal(row.turn.continuity,'warm');
   assert.equal(row.messages.at(-1).delivery.transfer,undefined);
  }
  progress({text:'Partial response'});assert.equal(row.turn.output,'live');
  await assert.rejects(workspace({action:'interrupt',id:row.id,turnId:randomUUID()}),/no longer active/);
  const stopStarted=performance.now();await workspace({action:'interrupt',id:row.id,turnId:id});assert.ok(performance.now()-stopStarted<250,'Local stop fence exceeded 250 ms');progress({text:'STALE'});complete({answer:'LATE SUCCESS'});
  await running;assert.equal(row.messages.at(-1).status,'interrupted');assert.ok(!row.messages.at(-1).text.includes('LATE'));assert.equal(row.turn.status,'interrupted');
  const reopened=new Conversations(store.file).get(row.id);assert.equal(reopened.turn.continuity,'reconstructed');assert.equal(reopened.messages[0].text,'First request');
 }
});
