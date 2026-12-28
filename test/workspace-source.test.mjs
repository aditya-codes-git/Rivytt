import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import Conversations from '../desktop/conversations.cjs';
import RunStore from '../desktop/store.cjs';
import workspace from '../desktop/workspace.cjs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';

test('standalone tasks retain their file boundary after reopening',async()=>{
  const file=join(mkdtempSync(join(tmpdir(),'rivytt-standalone-')),'tasks.json');
  const open=()=>workspace({conversations:new Conversations(file),profiles:()=>({}),
    chooseProject:async()=>assert.fail('Unexpected folder picker'),
    operation:async()=>assert.fail('Unexpected project or provider operation')});
  const create=open();
  const {conversation:{id},repository}=await create({action:'new',kind:'standalone'});
  assert.equal(repository,null);
  const reopen=open();
  assert.equal((await reopen({action:'get',id})).standalone,true);
  assert.equal(await reopen({action:'repository',id}),null);
  assert.equal((await reopen({action:'new',from:id})).conversation.standalone,true);
  for(const command of [
    {action:'source-control',command:'status'},
    {action:'context',selection:{}},
    {action:'send',mode:'plan',requestId:randomUUID(),text:'Edit a file'}
  ])await assert.rejects(reopen({id,...command}),/Open a project/);
  await assert.rejects(reopen({action:'new',from:id,kind:'git'}),/Choose one way/);
});

test('project cancellation and non-Git selection leave no new task',async()=>{
  const root=mkdtempSync(join(tmpdir(),'rivytt-picker-'));
  const conversations=new Conversations(join(root,'tasks.json'));
  const handle=workspace({conversations,chooseProject:async kind=>kind==='git'?root:null,
    operation:async()=>({root,kind:'folder',git:false})});
  assert.equal(await handle({action:'new',kind:'create'}),null);
  await assert.rejects(handle({action:'new',kind:'git'}),/Choose a Git repository/);
  assert.equal(conversations.rows.length,0);
});

test('Source Control pins the native project, exposes cancellation and invalidates only unsubmitted plans',async()=>{
  const root=mkdtempSync(resolve('.desktop/source-capability-')),project=join(root,'owner');mkdirSync(project);
  const conversations=new Conversations(join(root,'conversations.json')),calls=[];
  let confirm=false;
  const status={git:true,unborn:false,branch:'main',token:'fixture',files:[],remotes:[{name:'origin',push:'file:///fixture'}]};
  const controller=workspace({conversations,runStore:new RunStore(join(root,'history.json')),projects:root,profiles:()=>({}),chooseProject:async()=>project,confirm:async()=>confirm,
    operation:async message=>{calls.push(message);if(message.action==='repository')return {root:project,kind:'folder',files:[],checks:[]};if(message.action==='source-control')return {...status};throw new Error('Unexpected operation');}});
  const created=await controller({action:'new'}),id=created.conversation.id;
  assert.equal(created.conversation.folderMode,true);
  await controller({action:'source-control',id,command:'status',repository:'renderer-selected-path'});
  assert.equal(calls.at(-1).repository,project);
  const cancelled=await controller({action:'source-control',id,command:'push',token:'fixture',remote:'origin'});
  assert.equal(cancelled.cancelled,true);assert.equal(calls.filter(call=>call.input?.command==='push').length,0);
  const row=conversations.get(id);row.draft={plan:{tasks:[]},intents:{},questions:[]};row.revision=2;
  confirm=true;await controller({action:'source-control',id,command:'commit',token:'fixture',message:'Fixture'});
  assert.equal(row.draft,undefined);assert.equal(row.revision,3);assert.equal(row.projectKind,'git');
  row.folderRun=join(root,'private-folder');row.run={path:join(root,'run'),kind:'state'};
  const exposed=await controller({action:'get',id});assert.equal(Object.hasOwn(exposed,'folderRun'),false);assert.equal(Object.hasOwn(exposed,'project'),false);
});

test('a manual mutation locks its project until completion and always releases on failure',async()=>{
  const root=mkdtempSync(resolve('.desktop/source-lock-')),conversations=new Conversations(join(root,'conversations.json'));
  const row=conversations.create(root);let rejectOperation;
  const controller=workspace({conversations,runStore:new RunStore(join(root,'history.json')),profiles:()=>({}),projects:root,
    operation:()=>new Promise((resolveResult,reject)=>{rejectOperation=reject;})});
  const pending=controller({action:'source-control',id:row.id,command:'stage',token:'fixture',path:'file.txt'});
  await assert.rejects(controller({action:'context',id:row.id,selection:{}}),/still preparing/);
  await assert.rejects(controller({action:'source-control',id:row.id,command:'commit'}),/already running/);
  rejectOperation(new Error('Injected Git failure'));await assert.rejects(pending,/Injected/);
  const next=controller({action:'source-control',id:row.id,command:'status'});rejectOperation(new Error('Read operation reached'));await assert.rejects(next,/Read operation reached/);
});
