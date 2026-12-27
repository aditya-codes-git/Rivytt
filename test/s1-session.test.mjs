import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempSync} from 'node:fs';
import Conversations from '../desktop/conversations.cjs';
import workspace from '../desktop/workspace.cjs';

function setup(){
 const project=mkdtempSync(join(tmpdir(),'rivytt-s1-'));
 const store=new Conversations(join(project,'history.json')),row=store.create(project);
 const profiles={a:{name:'First',account:'fixture-a'},b:{name:'Second',account:'fixture-b'}};
 const requests=[],retired=[],ready=Promise.withResolvers(),reply=Promise.withResolvers();
 const services={conversations:store,profiles:()=>profiles,retireContext:id=>retired.push(id),operation:async request=>{
   requests.push(request);
   if(requests.length===1){ready.resolve();await reply.promise;}
   return {answer:'answer'};
 }};
 const api=workspace(services);
 const base={version:1,id:row.id},turnId=randomUUID();
 const ask={...base,action:'send',profile:'a',requestId:turnId,text:'original',mode:'ask'};
 const queue={...base,action:'queue',change:'add',profile:'a',revision:0,contextRevision:0,turnId,text:'Use UTC'};
 const reset={...base,action:'reset-thread',turnId};
 return {api,ask,queue,reset,reply,ready,row,profiles,requests,retired,services};
}

test('a queued correction survives reload, is single-use and cannot change recipient, revision or contents',async()=>{
 const {api,ask,queue,reset,reply,ready,row,profiles,requests,services}=setup();
 const first=api(ask);await ready.promise;
 await assert.rejects(api(reset),/preparing/);
 for(const change of [{profile:'b'},{turnId:randomUUID()},{contextRevision:2}])
   await assert.rejects(api({...queue,...change}),/different turn/);
 const [item]=(await api(queue)).queue;
 assert.equal(requests.length,1);
 reply.resolve();await first;
 await assert.rejects(api({...queue,revision:1}),/no longer/);
 const store=new Conversations(services.conversations.file),restored=workspace({...services,conversations:store});
 const send={...ask,requestId:item.id,text:item.text,correction:item.id};
 for(const change of [{profile:'b'},{text:'wrong'},{requestId:randomUUID()}])
   await assert.rejects(restored({...send,...change}),/correction/);
 profiles.a.account='replaced';
 await assert.rejects(restored(send),/different turn/);
 profiles.a.account='fixture-a';
 store.get(row.id).contextRevision=1;
 await assert.rejects(restored(send),/different turn/);
 store.get(row.id).contextRevision=0;
 assert.deepEqual((await restored(send)).queue,[]);
 await restored(send);
 assert.equal(requests.length,2);
 assert.equal(requests[1].messages.at(-1).text,item.text);
});

test('reset preserves local transcript while retiring the thread, history and correction authority',async()=>{
 const {api,ask,queue,reset,reply,ready,row,requests,retired}=setup();
 const first=api(ask);await ready.promise;
 const [item]=(await api(queue)).queue;reply.resolve();await first;
 await assert.rejects(api({...reset,turnId:randomUUID()}),/changed/);
 const result=await api(reset);
 assert.equal(result.messages.length,2);assert.deepEqual(retired,[row.id]);
 await assert.rejects(api(reset),/changed/);
 await assert.rejects(api({...ask,requestId:item.id,text:item.text,correction:item.id}),/different turn/);
 await api({...ask,requestId:randomUUID(),text:'fresh'});
 assert.deepEqual(requests[1].messages.map(m=>m.text),['fresh']);
 assert.notEqual(requests[0].contextGeneration,requests[1].contextGeneration);
 await api({...ask,requestId:randomUUID(),text:'other',profile:'b'});
 assert.deepEqual(requests[2].messages.map(m=>m.text),['other']);
});

test('removed account discards a late result and cannot replay generation',async()=>{
 const {api,ask,reply,ready,profiles,requests}=setup();
 const first=api(ask);await ready.promise;delete profiles.a;reply.resolve();
 const result=await first;
 assert.equal(result.messages.at(-1).status,'error');
 assert.match(result.messages.at(-1).text,/Account changed/);
 await api(ask);assert.equal(requests.length,1);
});

test('two profile IDs sharing an identity do not inherit each other’s new turns',async()=>{
 const {api,ask,reply,profiles,requests}=setup();
 profiles.b=profiles.a;reply.resolve();
 await api(ask);
 await api({...ask,profile:'b',text:'second only',requestId:randomUUID()});
 assert.deepEqual(requests[1].messages.map(m=>m.text),['second only']);
 assert.notEqual(requests[0].contextGeneration,requests[1].contextGeneration);
});
