import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {previewRange} from '../desktop/context.mjs';
import supervise from '../desktop/core-supervisor.cjs';
import Conversations from '../desktop/conversations.cjs';
import workspace from '../desktop/workspace.cjs';
test('private editor pins two files, rejects stale previews and blocks changed checks at submission',{timeout:60000},async t=>{
 const root=mkdtempSync(join(tmpdir(),'editor-')),project=join(root,'owner'),projects=join(root,'private');
 mkdirSync(project);mkdirSync(projects);
 const core=supervise(process.execPath,root);t.after(()=>core.close());
 const conversations=new Conversations(join(root,'history.json')),row=conversations.create(project);
 const call=workspace({conversations,core,projects,confirm:async()=>true,operation:m=>core.execute(m)});
 const check='sum.test.cjs';
 writeFileSync(join(project,check),"require('node:assert').equal(require('./a.cjs')+require('./b.cjs'),4);");
 const edits=['a.cjs','b.cjs'].map(path=>{
  writeFileSync(join(project,path),'module.exports=1;');
  return {path,after:'module.exports=2;',fileHash:previewRange(project,{path,wholeFile:true}).fileHash};
 });
 const command={version:1,action:'local-draft',id:row.id,revision:0,edits,check};
 await assert.rejects(call({...command,version:undefined}));
 await assert.rejects(call({...command,edits:[{...edits[0],path:'../private'}]}));
 writeFileSync(join(project,'a.cjs'),'external');
 await assert.rejects(call(command),/changed/);
 assert.equal(readFileSync(join(project,'a.cjs'),'utf8'),'external');
 writeFileSync(join(project,'a.cjs'),'module.exports=1;');
 const result=await call(command);
 assert.equal(result.plan.plan.tasks[0].edits.length,2);
 const partial={...command,subset:true,revision:row.revision,edits:edits.slice(0,1)};
 await assert.rejects(call(partial),/current edits/);
 row.run={kind:'state',path:'fixture'};row.delivery={state:'complete'};
 await assert.rejects(call({...partial,check:'other.test.cjs'}),/current edits/);
 await assert.rejects(call({...partial,edits:[edits[0],edits[0]]}),/current edits/);
 writeFileSync(join(project,'b.cjs'),'external change in omitted file');
 await assert.rejects(call(partial),/changed/);
 assert.equal(conversations.rows.length,1);
 writeFileSync(join(project,'b.cjs'),'module.exports=1;');
 delete row.run;delete row.delivery;
 assert.equal(core.hosts.size,0);
 writeFileSync(join(project,check),'changed');
 await assert.rejects(call({action:'approve-plan',id:row.id,revision:row.revision}),/changed/);
 assert.equal(row.run,undefined);
 assert.equal(readFileSync(join(project,'b.cjs'),'utf8'),'module.exports=1;');
});

test('fresh advisory reviewer sees edits only, cannot approve and cannot replay a request',async()=>{
 const {createHash,randomUUID}=await import('node:crypto');
 const root=mkdtempSync(join(tmpdir(),'review-advisory-'));
 const conversations=new Conversations(join(root,'history.json')),row=conversations.create(root);
 const file=join(root,'draft.json');writeFileSync(file,'fixture');
 row.draft={file,hash:createHash('sha256').update('fixture').digest('hex'),plan:{tasks:[
   {edits:[{path:'sum.cjs',before:'exports.sum = add',after:'exports.total = add'}]},
   {edits:[{path:'view.cjs',before:'math.sum(a,b)',after:'math.sum(a,b,c)'}]}
 ]}};
 conversations.message(row,'user','private canary');
 let consent=false,calls=0;
 const profile={account:'reviewer',provider:'antigravity',name:'Review fixture'};
 const services={conversations,profiles:()=>({reviewer:profile}),confirm:async(_,detail)=>{
   assert.match(detail,/sum.cjs/);return consent;
 },operation:async request=>{
   calls++;
   assert.equal(request.native,false);assert.equal(request.sessionId,undefined);
   assert.ok(!JSON.stringify(request).includes('private canary'));
   assert.match(request.messages[0].text,/sum.cjs/);
   const changes=JSON.parse(request.messages[0].text.split('\n').at(-1));
   const [api,client]=changes;
   const used=/math\.(\w+)/.exec(client.after)[1];
   const exposed=source=>source.startsWith('exports.'+used+' =');
   assert.equal(exposed(api.before),true);
   return {answer:exposed(api.after)?'Compatible':'Regression in '+api.path+': '+client.path+' still calls '+used};
 }};
 const call=workspace(services);
 const command={version:1,action:'review-draft',requestId:randomUUID(),revision:row.revision,id:row.id,profile:'reviewer'};
 await call(command);assert.equal(calls,0);
 consent=true;
 assert.match((await call(command)).messages.at(-1).text,/Regression in sum.cjs: view.cjs still calls sum/);
 await call(command);assert.equal(calls,1);assert.equal(row.run,undefined);
 writeFileSync(file,'changed');await assert.rejects(call({...command,requestId:randomUUID()}),/current draft/);
 assert.equal(calls,1);
});

test('split review pins all tests and restart keeps worker edits private without duplicate dispatch',async()=>{
 const {pinSplit}=await import('../desktop/delegate.mjs');
 const {validateRepairBase}=await import('../desktop/repair.mjs');
 const root=mkdtempSync(join(tmpdir(),'lead-editor-')),project=join(root,'owner'),history=join(root,'history.json');
 mkdirSync(project);
 const selection={readPaths:[],newPaths:[],writePaths:['a.cjs','b.cjs'],checks:['a.test.cjs','b.test.cjs','integration.test.cjs']};
 for(const path of [...selection.writePaths,...selection.checks])writeFileSync(join(project,path),'module.exports=1;');
 const {grant}=pinSplit(project,selection,{id:'primary',generation:'one'},[]);
 const review={selection,repository:project,split:true,repairBase:grant.splitBase};
 validateRepairBase(review);
 writeFileSync(join(project,selection.checks[2]),'module.exports=2;');
 assert.throws(()=>validateRepairBase(review),/changed/);
 const archive=new Conversations(history),row=archive.create(project);
 const requestId=crypto.randomUUID(),text='Edit a and edit b';
 archive.message(row,'user',text,'text',requestId);
 archive.message(row,'assistant','Preparing').status='pending';
 row.leadCheckpoint={goal:text,parts:[{},{}],slots:[{task:'private output'},null]};
 archive.save();
 const conversations=new Conversations(history);
 let effects=0;
 const call=workspace({conversations,operation:()=>{effects++;},confirm:()=>{effects++;}});
 const view=await call({version:1,action:'send',mode:'split',id:row.id,profile:'primary',requestId,text});
 assert.equal(view.messages.at(-1).status,'interrupted');
 assert.equal(view.leadResume.verified,1);
 assert.ok(!JSON.stringify(view).includes('private output'));
 assert.equal(effects,0);
});
