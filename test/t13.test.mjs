import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import Conversations from '../desktop/conversations.cjs';
import workspace from '../desktop/workspace.cjs';
import supervise from '../desktop/core-supervisor.cjs';

const temp=()=>mkdtempSync(join(tmpdir(),'rivytt-t13-'));
const complete=(store,row,text)=>{
 const message=store.message(row,'assistant',text);
 message.status='complete';store.save();return message;
};
const send=(api,id,op,extra)=>api({version:1,action:'advanced-workspace',id,op,...extra});

test('workspaces fence stale artifacts and only expose their own sessions',async()=>{
 const root=temp(),file=join(root,'conversations.json'),store=new Conversations(file),project=temp();
 const first=store.create(project),second=store.create(project),outside=store.create(temp());
 const a=complete(store,first,'Checkpoint A <img src=x onerror=alert(1)>');
 first.contextGrant={recipient:{id:'private',generation:'never-copy'},ranges:[]};
 complete(store,first,'Checkpoint B');
 complete(store,second,'Other project task secret');
 complete(store,outside,'Outside task secret');
 const api=workspace({conversations:store,profiles:()=>({})});
 const view=await send(api,first.id,'view');
 const item=view.checkpoints.find(item=>item.id===a.id);
 assert.equal((await send(api,first.id,'artifact',{message:a.id,token:item.token})).text,a.text);
 const child=await send(api,first.id,'fork',{message:a.id,token:item.token});
 assert.equal(store.get(child.id).contextGrant,undefined);
 assert.equal(store.get(child.id).providerBinding,undefined);
 assert.equal(store.get(child.id).contextRequired,true);
 assert.equal(store.get(child.id).parent.checkpoint,a.id);
 const childView=await send(api,first.id,'view',{session:child.id});
 assert.equal(childView.messages.find(m=>m.role==='assistant').text,a.text);
 assert.ok(!JSON.stringify(childView).includes('Checkpoint B'));
 for(const foreign of [second.id,outside.id])await assert.rejects(send(api,foreign,'view',{session:child.id}),/does not belong/);
 await assert.rejects(send(api,second.id,'artifact',{message:a.id,token:item.token}),/changed/);
 a.text='Updated';store.save();
 await assert.rejects(send(api,first.id,'artifact',{message:a.id,token:item.token}),/changed/);
 await assert.rejects(send(api,first.id,'view',{path:'anything'}),/Unknown/);
 for(let i=0;i<5;i++)await send(api,first.id,'new');
 await assert.rejects(send(api,first.id,'new'),/fresh workspace/);
 const reopened=workspace({conversations:new Conversations(file),profiles:()=>({})});
 assert.equal((await send(reopened,first.id,'view',{session:child.id})).sessions.length,6);
});

test('side dispatch grants an empty scope, excludes the fork excerpt and checks the current head',async t=>{
 const dir=temp(),project=temp(),file=join(dir,'history.json'),store=new Conversations(file);
 const root=store.create(project);
 const reply=complete(store,root,'PARENT ONLY WORKSPACE MARKER');
 writeFileSync(join(project,'fixture.txt'),'OWNER SOURCE MARKER');
 const capture=join(dir,'provider-input');
 const profile={name:'Offline ChatGPT',provider:'codex',home:temp(),credentials:'file',
   account:createHash('sha256').update('fixture@example.invalid').digest('hex'),
   launcher:{executable:process.execPath,args:[resolve('test/p03-provider.mjs'),capture,'--t13','--hold-revocation']}};
 const core=supervise(process.execPath,dir);t.after(()=>core.close());
 let consent=false,approvals=0;
 const api=workspace({core,conversations:store,profiles:()=>({offline:profile}),projects:join(dir,'projects'),
   operation:(message,options)=>core.execute(message,options),confirm:async()=>{approvals++;return consent;}});
 const parent=await send(api,root.id,'view');
 const child=await send(api,root.id,'fork',{message:reply.id,token:parent.checkpoints[0].token});
 const view=await send(api,root.id,'view',{session:child.id});
 const fields={session:child.id,text:'Explain terminal lease duration.',profile:'offline',head:view.selected.head,requestId:randomUUID()};
 assert.deepEqual(await send(api,root.id,'send',fields),{cancelled:true});
 assert.equal(core.process,undefined);
 consent=true;
 assert.equal((await send(api,root.id,'send',fields)).status,'complete');
 const wire=readFileSync(capture,'utf8');
 assert.match(wire,/Explain terminal lease duration/);
 assert.doesNotMatch(wire,/PARENT ONLY|OWNER SOURCE/);
 await assert.rejects(send(api,root.id,'send',fields),/Discussion changed/);
 assert.equal(approvals,2);
 assert.equal(root.messages.length,1);
 const reopened=workspace({core,conversations:new Conversations(file),profiles:()=>({offline:profile})});
 const after=await send(reopened,root.id,'view',{session:child.id});
 const artifact=after.artifacts[0];
 assert.match((await send(reopened,root.id,'artifact',{session:child.id,message:artifact.id,token:artifact.token})).text,/Fixture workspace note/);
 const pending=send(api,root.id,'send',{...fields,text:'Hold while revoking the response',head:after.selected.head,requestId:randomUUID()});
 let turnId;
 for(let i=0;i<40&&!turnId;i++){
   turnId=(await send(api,root.id,'view',{session:child.id})).selected.turnId;
   if(!turnId)await delay(50);
 }
 assert.ok(turnId);
 await assert.rejects(send(api,root.id,'stop',{session:child.id,turnId:randomUUID()}),/ended/);
 await send(api,root.id,'stop',{session:child.id,turnId});
 assert.equal((await pending).status,'interrupted');
 assert.equal(root.messages.length,1);
});
