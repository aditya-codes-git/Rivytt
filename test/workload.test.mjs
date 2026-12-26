import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {suggestedMode} from '../desktop/ui/src/mode.ts';
import supervise from '../desktop/core-supervisor.cjs';
import sync from '../desktop/transcript.cjs';
import Conversations from '../desktop/conversations.cjs';
import workspace from '../desktop/workspace.cjs';

test('mode suggestions only describe relevant supported actions',()=>{
 assert.equal(suggestedMode('Fix a failing test',false).id,'repair');
 assert.equal(suggestedMode('Change label and fix parser',false).id,'split');
 assert.equal(suggestedMode('Explain the failing test',false).id,'ask');
 assert.equal(suggestedMode('Create a JSON API',true).id,'http');
 assert.equal(suggestedMode('Build a task list',true).id,'vite');
 assert.equal(suggestedMode('Build an iOS application',true),null);
});
test('long transcript never duplicates settled entries and repairs prefix changes',()=>{
 const messages=Array.from({length:1000},(_,id)=>({id,text:'line '.repeat(100),status:'complete'}));
 const view={sourceEpoch:'one',id:'task',messages};
 const cursor=sync(view).cursor;
 const start=performance.now();
 for(let i=0;i<100;i++){
   const pending={id:1000,status:'pending',text:String(i)};
   const tail=sync({...view,messages:[...messages,pending]},cursor);
   assert.equal(tail.offset,1000);
   assert.deepEqual(tail.conversation.messages,[pending]);
 }
 console.log('100 transcript updates ms',Math.round(performance.now()-start));
 messages[501].text='correction';
 assert.equal(sync(view,cursor).offset,0);
});
test('cancel 10k discovery, then service both projects without returning stale context',{timeout:90000},async t=>{
 const base=resolve('.desktop');mkdirSync(base,{recursive:true});
 const root=mkdtempSync(join(base,'r5-')),tiny=join(root,'tiny');mkdirSync(tiny);
 const existing=join(base,'p03-completion','scale-10000');
 let large=existing;
 try{assert.equal(readdirSync(existing).length,10000);}catch{
   large=join(root,'large');mkdirSync(large);
   for(let i=0;i<10000;i++)writeFileSync(join(large,i+'.js'),'export default 1;');
 }
 writeFileSync(join(tiny,'small.js'),'export default 1;');
 const conversations=new Conversations(join(root,'history.json')),a=conversations.create(large),b=conversations.create(tiny);
 const core=supervise(process.execPath,root);t.after(()=>core.close());
 const call=workspace({conversations,core,operation:(m,o)=>core.execute(m,o)});
 const index=id=>({version:1,action:'context-index',id,requestId:randomUUID(),query:''});
 const lookup=index(a.id);
 const rejected=assert.rejects(call(lookup),/cancel|interrupt|stopped/i);
 await delay(180);
 const start=performance.now();
 await call({version:1,id:a.id,requestId:lookup.requestId,action:'context-cancel'});
 const fence=performance.now()-start;
 await rejected;
 const [largeIndex,smallIndex]=await Promise.all([call(index(a.id)),call(index(b.id))]);
 assert.equal(largeIndex.total,10000);assert.equal(largeIndex.files.length,100);
 assert.equal(smallIndex.total,1);assert.equal(smallIndex.files[0].path,'small.js');
 assert.equal(core.hosts.size,0);
 console.log('fence, discovery ms',Math.round(fence),Math.round(largeIndex.durationMs));
});

test('admission rotates waiting projects, maintains FIFO, cancels and does not queue duplicate spend',async()=>{
 const {default:admission}=await import('../desktop/admission.cjs');
 const take=admission(),done=await take('project A',true);
 const order=[],cancel=new AbortController();
 const waiting=['A','A','B','B','A','B'].map((project,i)=>take('project '+project,true).then(release=>{order.push(i);release();}));
 const dropped=take('project C',false,cancel.signal);
 await assert.rejects(take('project B',false),/Another/);
 cancel.abort();await assert.rejects(dropped,/interrupted/);
 done();await Promise.all(waiting);
 assert.deepEqual(order,[2,0,3,1,5,4]);
 const finish=await take('project A',false);finish();
});
