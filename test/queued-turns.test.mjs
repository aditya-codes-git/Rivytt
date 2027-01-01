import assert from 'node:assert/strict';
import {createHash, randomUUID} from 'node:crypto';
import {mkdtempSync, mkdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {once} from 'node:events';
import test from 'node:test';
import Conversations from '../desktop/conversations.cjs';
import workspace from '../desktop/workspace.cjs';
import {ledger} from '../desktop/core.mjs';
import supervise from '../desktop/core-supervisor.cjs';

async function until(read){
  for(let i=0;i<250;i++){const value=read();if(value)return value;await delay(10);}
  throw Error('Queue did not reach the expected state');
}

function harness(t){
  const root=mkdtempSync(join(tmpdir(),'rivytt-queue-test-')),project=join(root,'repo'),file=join(root,'chats.json');
  mkdirSync(project);
  let db=ledger(root),store=new Conversations(file),api;
  const row=store.create(project);
  const accounts={google:{provider:'antigravity',name:'Fixture Google',account:'google'},codex:{name:'Fixture Codex',account:'codex'}};
  const calls=[];
  const effectId=(action,id)=>createHash('sha256').update(JSON.stringify([row.id,action,id])).digest('hex');
  const core={goal:async input=>db.apply(input),async effect(task,action,run,key){
    const id=effectId(action,key);
    db.apply({op:'intent',task,action,id});db.apply({op:'dispatched',task,id});
    try{const result=await run();db.apply({op:'settled',task,id});return result;}
    catch(error){db.apply({op:'unknown',task,id});throw error;}
  }};
  const repository={root:project,kind:'folder',base:'fixture-revision',empty:true,dirty:false,checks:[]};
  let answer=async()=>({answer:'Fixture answer'}),sourceControl;
  const configure=()=>workspace({core,conversations:store,profiles:()=>accounts,operation:async(input,options)=>{
    if(input.action==='repository')return repository;
    if(input.action==='context-suggest')return {ranges:[]};
    if(input.action==='source-control')return sourceControl();
    assert.equal(input.action,'chat');calls.push(input);
    return answer(input,options);
  }});
  api=configure();
  const get=()=>store.get(row.id);
  const command=(action,fields={})=>api({action,version:1,id:row.id,...fields});
  t.after(()=>{api.closeGithub();db.close();rmSync(root,{recursive:true,force:true});});
  return {get,accounts,calls,core,command,effectId,save:()=>store.save(),setAnswer:fn=>{answer=fn;},
    sourceControl(fn){sourceControl=fn;return command('source-control',{id:store.create(project).id,command:'stage'});},
    reopen(){api.closeGithub();db.close();db=ledger(root);store=new Conversations(file);api=configure();void api.resumeDeliveries();},
    add:(profile,text,more={})=>command('queue-submit',{profile,text,revision:get().queueRevision||0,requestId:randomUUID(),...more}),
    update:(change,item)=>command('queue',{change,item,revision:get().queueRevision||0}),
    async permission(answer='once'){
      let view;
      for(let i=0;i<250;i++){
        view=await command('get');if(view.decision)break;await delay(10);
      }
      assert.ok(view.decision,JSON.stringify(view.queue));
      await command('delivery-decision',{decision:answer,nonce:view.decision.nonce});
      return view.decision;
    }};
}

test('queue acknowledges duplicate sends, rejects changed IDs and stale order, and pins both follow-ups',async t=>{
  const h=harness(t),release=Promise.withResolvers();
  h.setAnswer(async()=>h.calls.length===1?release.promise:{answer:'Fixture answer'});
  const first=h.command('goal-submit',{deliver:true,policy:'auto',pin:'google',text:'Discuss an offline recipe organizer with favorites.',requestId:randomUUID()});
  await until(()=>h.calls.length===1);
  const requestId=randomUUID(),left={profile:'google',text:'Keep recipes offline. Do not create files yet.',revision:0,requestId};
  await Promise.all([h.command('queue-submit',left),h.command('queue-submit',left)]);
  await assert.rejects(h.command('queue-submit',{...left,text:'Changed message'}),/different message/);
  await assert.rejects(h.add('codex','Out-of-order send.',{revision:0}),/Queue changed/);
  await h.add('codex','Discuss alternate layouts.');
  assert.deepEqual(h.get().queue.map(item=>item.target.profile),['google','codex']);
  assert.equal(h.calls.length,1);
  release.resolve({answer:'Initial answer'});await first;
  const approval=await h.permission();
  assert.match(approval.title,/Fixture Codex/);
  assert.match(approval.details,/Keep recipes offline/);
  await until(()=>!h.get().queue.length);
  assert.deepEqual(h.calls.map(call=>call.recipient.id),['google','google','codex']);
  assert.deepEqual(h.calls[2].handoff.items.map(item=>item.text),['Discuss an offline recipe organizer with favorites.','Keep recipes offline. Do not create files yet.']);
  assert.equal(h.get().messages.filter(message=>message.requestId===requestId).length,1);
  h.reopen();await delay(25);
  await h.command('queue-submit',left);
  assert.equal(h.calls.length,3);
  assert.equal(h.get().messages.filter(message=>message.requestId===requestId).length,1);
});

test('cancellation and account changes fence later turns and discard late output',async t=>{
  const h=harness(t),release=Promise.withResolvers();
  h.setAnswer(async()=>release.promise);
  const active=h.command('goal-submit',{deliver:true,pin:'google',text:'Discuss offline recipes.',requestId:randomUUID()});
  await until(()=>h.calls.length);
  await h.add('codex','Discuss the recipe layout.');
  await h.add('codex','Discuss recipe filters.');
  const [first,second]=h.get().queue;
  await h.update('cancel',first.id);
  h.accounts.codex={...h.accounts.codex,account:'signed-in-again'};
  h.accounts.google={...h.accounts.google,account:'signed-in-again'};
  await h.command('interrupt',{turnId:h.get().turn.id});
  release.resolve({answer:'Late output'});await active;
  await until(()=>h.get().queue[0]?.state==='held');
  assert.equal(h.get().queue[0].id,second.id);
  assert.match(h.get().queue[0].reason,/Account changed/);
  assert.equal(h.calls.length,1);
  assert.ok(h.get().messages.every(message=>message.text!=='Late output'));
});

test('capacity failure holds the front item and preserves FIFO',async t=>{
  const h=harness(t);
  h.setAnswer(async()=>{throw Error('Provider capacity exceeded');});
  await h.add('google','Discuss recipe ideas.');
  await h.add('google','Discuss recipe layout.');
  await until(()=>h.get().queue[0]?.state==='held');
  assert.equal(h.calls.length,1);
  assert.match(h.get().queue[0].reason,/capacity/);
  assert.equal(h.get().queue[1].state,'queued');
});

test('removing a queued approval fences its nonce and releases the next turn',async t=>{
  const h=harness(t);
  await h.command('goal-submit',{deliver:true,pin:'google',text:'Discuss recipe ideas.',requestId:randomUUID()});
  await h.add('codex','Discuss an alternate layout.');
  let decision;
  for(let i=0;i<250&&!decision;i++){decision=(await h.command('get')).decision;await delay(10);}
  assert.ok(decision);
  await h.add('google','Discuss recipe colors.');
  await h.update('cancel',h.get().queue[0].id);
  await assert.rejects(h.command('delivery-decision',{decision:'once',nonce:decision.nonce}),/expired/);
  await until(()=>!h.get().queue.length);
  assert.deepEqual(h.calls.map(call=>call.recipient.id),['google','google']);
});

test('a changed file selection requires queue approval before any new request',async t=>{
  const h=harness(t),release=Promise.withResolvers();
  h.setAnswer(async()=>h.calls.length===1?release.promise:{answer:'Fixture answer'});
  const active=h.command('goal-submit',{deliver:true,pin:'google',text:'Discuss recipe ideas.',requestId:randomUUID()});
  await until(()=>h.calls.length===1);
  await h.add('google','Discuss recipe colors.');
  h.get().selection={...h.get().selection,readPaths:['notes.md']};
  release.resolve({answer:'First answer'});await active;
  const approval=await h.permission('cancel');
  assert.match(approval.title,/Review queued message/);
  await until(()=>h.get().queue[0]?.state==='held');
  assert.equal(h.calls.length,1);
});

test('a project lock held by another chat wakes its queued follow-up when released',async t=>{
  const h=harness(t),entered=Promise.withResolvers(),release=Promise.withResolvers();
  const mutation=h.sourceControl(()=>{entered.resolve();return release.promise;});
  await Promise.race([entered.promise,mutation]);
  await h.add('google','Discuss recipe colors.');
  assert.equal(h.calls.length,0);
  release.resolve({git:true});await mutation;
  await until(()=>!h.get().queue.length);
  assert.equal(h.calls.length,1);
});

for(const phase of ['before reservation','after reservation','after acceptance'])test('restart '+phase,async t=>{
  const h=harness(t),release=Promise.withResolvers();
  h.setAnswer(async()=>release.promise);
  const active=h.command('goal-submit',{deliver:true,pin:'codex',text:'Discuss recipe ideas.',requestId:randomUUID()});
  await until(()=>h.calls.length);
  await h.add('google','Discuss the recipe layout.');
  // Interrupt a pending handoff before the real dispatch, then write the durable boundary under test.
  release.resolve({answer:'First answer'});await active;
  await h.permission('cancel');
  const item=await until(()=>h.get().queue.find(item=>item.state==='held'));
  item.state='sending';
  if(phase!=='before reservation')await h.core.goal({op:'goal-reserve',task:h.get().id,project:'fixture',id:item.id,digest:'fixture',summary:{},decision:'once'});
  if(phase==='after acceptance'){
    const task=h.get().id,id=h.effectId('chat',item.id);
    await h.core.goal({op:'intent',task,action:'chat',id});
    await h.core.goal({op:'dispatched',task,id});
  }
  h.save();h.reopen();
  if(phase==='before reservation'){
    await h.permission();await until(()=>!h.get().queue.length);
    assert.equal(h.calls.length,2);
  }else{
    await until(()=>['held','uncertain'].includes(h.get().queue[0]?.state));
    assert.equal(h.get().queue[0].state,phase==='after acceptance'?'uncertain':'held');
    assert.equal(h.calls.length,1);
  }
});

test('killed Core retains an unknown dispatch and rejects its late acknowledgement',{timeout:15000},async t=>{
  const root=mkdtempSync(join(tmpdir(),'rivytt-queue-core-'));
  const core=supervise(process.execPath,root);
  t.after(()=>core.close());
  const task=randomUUID(),id=randomUUID(),reservation={op:'goal-reserve',task,id,project:'fixture',scope:'fixture',digest:'fixture',summary:{},decision:'once'};
  await core.goal(reservation);
  let calls=0;
  await assert.rejects(core.effect(task,'chat',async()=>{
    calls++;
    const exited=once(core.process,'close');core.process.kill();await exited;
    return {answer:'Late reply'};
  },id),/Core/);
  let state;
  for(let i=0;i<50&&!state;i++){
    state=await core.goal({op:'goal-status',task,id}).catch(()=>undefined);
    if(!state)await delay(30);
  }
  assert.deepEqual(state,{goal:'uncertain',dispatch:'unknown'});
  assert.equal(await core.goal(reservation),'duplicate');
  await assert.rejects(core.effect(task,'chat',async()=>{calls++;},id),/effect/);
  assert.equal(calls,1);
});
