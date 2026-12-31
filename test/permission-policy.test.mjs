import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import workspace from '../desktop/workspace.cjs';
import Conversations from '../desktop/conversations.cjs';
import permissions from '../desktop/permission-policy.cjs';
import {validateCommand} from '../desktop/commands.cjs';
import {ledger} from '../desktop/core.mjs';

function setup(t){
 const root=mkdtempSync(join(tmpdir(),'rv-permissions-')),project=join(root,'project');
 mkdirSync(project);
 const conversations=new Conversations(join(root,'conversations.json'));
 const row=conversations.create(project),other=conversations.create(project);
 const state={confirm:true,calls:[],prompts:[],profiles:{}};
 const store=ledger(root);t.after(()=>store.close());
 const api=workspace({conversations,profiles:()=>state.profiles,onChange:()=>{},
  confirm:async(...args)=>{state.prompts.push(args);return state.confirm;},
  core:{goal:async input=>store.apply(input),execute:async input=>{state.calls.push(input);return {ok:true};}},
  operation:async input=>{
    state.calls.push(input);
    if(input.action==='chat')return {answer:'Fixture response.'};
    return {};
  }});
 t.after(()=>api.closeGithub());
 const command=(action,data={})=>api({version:1,id:row.id,action,...data});
 return {row,other,state,conversations,command};
}

test('permission mode schema rejects unknown modes and renderer policy overrides',()=>{
 assert.throws(()=>validateCommand({version:1,action:'permissions-set',id:'task',mode:'unsafe'}));
 assert.throws(()=>validateCommand({version:1,action:'permissions-set',id:'task',mode:'bypass',approved:true}));
});

test('project settings persist, propagate, require elevated consent and reject active changes',async t=>{
 const f=setup(t);
 f.state.confirm=false;
 assert.equal((await f.command('permissions-set',{mode:'bypass'})).permissionMode,'auto');
 assert.equal(f.row.permissionPolicy,undefined);
 f.state.confirm=true;
 await f.command('permissions-set',{mode:'full'});
 assert.equal(f.other.permissionPolicy.mode,'full');
 const restored=new Conversations(f.conversations.file);
 assert.equal(permissions.projectMode(restored,restored.get(f.row.id)),'full');
 const newTask=f.conversations.create(f.row.project);
 assert.equal((await f.command('get',{id:newTask.id})).permissionMode,'full');
 f.other.delivery={state:'running'};
 await assert.rejects(f.command('permissions-set',{mode:'bypass'}),/Stop active/);
 assert.equal(f.row.permissionPolicy.mode,'full');
});

test('Ask denies terminal execution, ignores spoofed policy and allows exactly one approved action',async t=>{
 const f=setup(t);
 await f.command('permissions-set',{mode:'ask'});
 const key=randomUUID();
 const first=f.command('term-write',{key,data:'echo fixture\n'});
 const view=await f.command('get');
 assert.ok(view.decision);
 assert.equal(f.state.calls.length,0);
 await assert.rejects(f.command('permissions-set',{mode:'bypass'}),/Stop active/);
 await f.command('delivery-decision',{nonce:view.decision.nonce,decision:'cancel'});
 await assert.rejects(first,/Action denied/);
 assert.equal(f.state.calls.length,0);
 const second=f.command('term-write',{key,data:'echo fixture\n'});
 const next=await f.command('get');
 await f.command('delivery-decision',{nonce:next.decision.nonce,decision:'once'});
 await second;
 assert.equal(f.state.calls.length,1);
 assert.equal(f.state.calls[0].action,'term-write');
});

test('Full allows local confirmation, asks for external actions, and Bypass skips confirmations',async()=>{
 const prompts=[];
 const gate=permissions.enforcement(async(...args)=>{prompts.push(args);return false;});
 assert.equal(await gate.run({mode:'full',input:{action:'term-open'}},()=>gate.confirm('Start an isolated terminal?','fixture')),true);
 assert.equal(await gate.run({mode:'full',input:{action:'source-control',command:'push'}},()=>gate.confirm('Push this branch?','fixture')),false);
 assert.equal(await gate.run({mode:'full',input:{action:'goal-submit'}},()=>gate.confirm('Download pinned dependency?','fixture')),false);
 assert.equal(await gate.run({mode:'bypass',input:{action:'source-control',command:'push'}},()=>gate.confirm('Push this branch?','fixture')),true);
 assert.equal(prompts.length,2);
});

test('a local Ask approval cannot suppress a later expanded-scope confirmation',async()=>{
 const gate=permissions.enforcement(async()=>false);
 assert.equal(await gate.run({mode:'ask',approved:true,input:{action:'term-open'}},
  ()=>gate.confirm('Start an isolated terminal?','fixture')),true);
 assert.equal(await gate.run({mode:'ask',approved:true,input:{action:'goal-submit'}},
  ()=>gate.confirm('Download dependencies?','fixture')),false);
 assert.equal(await gate.run({mode:'ask',approved:true,input:{action:'source-control',command:'push'}},
  ()=>gate.confirm('Push this branch?','fixture')),false);
 for(const op of ['fix','stage','checkpoint','install','discard'])assert.ok(permissions.mutates({action:'dev',op}));
});

test('concurrent confirmation contexts keep their own policy',async()=>{
 const gate=permissions.enforcement(async()=>false);
 const results=await Promise.all([
  gate.run({mode:'bypass',input:{action:'term-open'}},async()=>{await Promise.resolve();return gate.confirm('Start?','fixture');}),
  gate.run({mode:'ask',input:{action:'term-open'}},async()=>{await Promise.resolve();return gate.confirm('Start?','fixture');})
 ]);
 assert.deepEqual(results,[true,false]);
});

test('stored Ask policy overrides a forged automatic goal policy before provider dispatch',async t=>{
 const f=setup(t);
 f.state.profiles.fixture={provider:'codex',name:'Fixture account',account:'fixture'};
 await f.command('permissions-set',{mode:'ask'});
 const pending=f.command('goal-submit',{deliver:true,policy:'auto',requestId:randomUUID(),text:'What is a leap year?',pin:'fixture'});
 let prompt;
 for(let i=0;i<100&&!prompt;i++){
   prompt=(await f.command('get')).decision;
   if(!prompt)await new Promise(resolve=>setTimeout(resolve,5));
 }
 assert.ok(prompt);
 assert.equal(f.state.calls.length,0);
 await f.command('delivery-decision',{nonce:prompt.nonce,decision:'cancel'});
 assert.match((await pending).reason,/Canceled/);
 assert.equal(f.state.calls.length,0);
 assert.throws(()=>validateCommand({version:1,id:f.row.id,action:'goal-submit',requestId:randomUUID(),text:'What is a leap year?',permissionMode:'bypass'}),/Unknown command field/);
});
