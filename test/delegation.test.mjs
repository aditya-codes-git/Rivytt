import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import Conversations from '../desktop/conversations.cjs';
import workspace from '../desktop/workspace.cjs';
import {delegate,splitInputs} from '../desktop/delegate.mjs';
import {executionContextGrant,guidedScope} from '../desktop/project.mjs';
import {projectRepository} from '../desktop/folder.mjs';
import {parseScope,compileDraft} from '../src/planner/draft.ts';
test('queue persists, fences stale moves, edits and removes. Fork has no inherited capabilities',async()=>{
 const project=mkdtempSync(join(tmpdir(),'queue-')),file=join(project,'history.json');
 const conversations=new Conversations(file),call=workspace({conversations});
 const row=conversations.create(project),base={version:1,id:row.id,action:'queue'};
 const add=(revision,text)=>call({...base,revision,text,change:'add'});
 await add(0,'one');const item=(await add(1,'two')).queue[1].id;
 await assert.rejects(add(1,'stale'),/changed/);
 await call({...base,change:'up',revision:2,item});
 await call({...base,change:'edit',revision:3,item,text:'edited'});
 assert.equal(new Conversations(file).get(row.id).queue[0].text,'edited');
 await call({...base,revision:4,item,change:'cancel'});
 assert.equal(row.queue.length,1);
 row.providerBinding={private:true};row.executionGrant={private:true};
 const m=conversations.message(row,'assistant','finished');m.status='complete';m.recipientGeneration='private';
 const next=conversations.get((await call({version:1,action:'fork',id:row.id,checkpoint:m.id})).id);
 assert.equal(next.contextRequired,true);assert.equal(next.messages[0].text,'finished');
 assert.ok(!JSON.stringify(next).includes('private'));assert.equal(next.queue,undefined);
});
const selection={writePaths:['label.cjs','parser.cjs'],checks:['label.test.cjs','parser.test.cjs'],readPaths:[],newPaths:[]};
const goal='Edit label\nFix parser';
test('overlap and local-only requests never dispatch',async()=>{
 assert.throws(()=>splitInputs({...selection,writePaths:['label.cjs','label.cjs']},goal));
 await assert.rejects(delegate({localOnly:true},null,()=>assert.fail()),/unavailable/);
});
test('one or two workers see only assigned inputs, freeze changes and run both checks',{skip:process.env.RIVYTT_CHECK_DOCKER!=='1'},async()=>{
 const repository=mkdtempSync(join(tmpdir(),'split-')),recipient={id:'a',generation:'one'};
 for(const [i,path] of selection.writePaths.entries()){
   writeFileSync(join(repository,path),'module.exports = '+i+';\n');
   writeFileSync(join(repository,selection.checks[i]),"require('node:assert/strict').equal(require('./"+path+"'),"+(i+2)+");\n");
 }
 const repo=projectRepository(repository),scope=parseScope(guidedScope(selection),repo);
 const grant=executionContextGrant(repository,selection,recipient);
 const message={goal,repository,recipient,executionGrant:grant,profile:{account:'A'},selection};
 for(const account of ['A','B']){
   let n=0,max=0;const events=[],start=performance.now();
   const result=await delegate({...message,partner:{account}},repo,async(ctx,signal,profile)=>{
     n++;max=Math.max(max,n);
     const i=selection.writePaths.indexOf(ctx.sources[0].path),path=selection.writePaths[i];
     assert.equal(profile.account,i?account:'A');assert.equal(ctx.request,goal.split('\n')[i]);
     assert.ok(!JSON.stringify(ctx).includes(selection.writePaths[1-i]));
     await new Promise(r=>setTimeout(r,100));n--;
     return {version:1,questions:[],tasks:[{goal:ctx.request,acceptance:['Check output'],dependsOn:[],readPaths:[path],checks:[selection.checks[i]],edits:[{path,after:'module.exports = '+(i+2)+';\n'}]}]};
   },p=>compileDraft(repo,goal,scope,p,'delegated'),AbortSignal.timeout(30000),e=>events.push(e));
   assert.equal(max,account==='A'?1:2);assert.equal(result.draft.plan.tasks.length,2);
   assert.equal(events.filter(e=>e.status==='exited').length,2);assert.equal(events.at(-1).candidate,events.at(-2).candidate);
   console.log('slots',max,'ms',Math.round(performance.now()-start));
 }
});
test('mixed workers drain on account rejection or a stale base without fallback or integration',{skip:process.env.RIVYTT_CHECK_DOCKER!=='1'},async()=>{
 const repository=mkdtempSync(join(tmpdir(),'mixed-')),recipient={id:'a',generation:'one'};
 for(const path of [...selection.writePaths,...selection.checks])writeFileSync(join(repository,path),'module.exports = 1;\n');
 const repo=projectRepository(repository);
 const executionGrant=executionContextGrant(repository,selection,recipient);
 const message={goal,repository,recipient,executionGrant,profile:{account:'A',provider:'codex'},partner:{account:'B',provider:'antigravity'},selection};
 for(const stale of [false,true]){
   const calls=[];
   let drained=false;
   await assert.rejects(delegate(message,repo,async(ctx,signal,profile)=>{
     calls.push(profile.provider);
     if(profile.account==='B'){
       if(!stale)throw Error('Account expired');
       writeFileSync(join(repository,'label.cjs'),'owner edit');
       return {};
     }
     await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}));
     drained=true;
     signal.throwIfAborted();
   },()=>assert.fail('must not integrate'),AbortSignal.timeout(15000),()=>{}),stale?/inputs changed/:/Account expired/);
   assert.deepEqual(calls,['codex','antigravity']);
   assert.equal(drained,true);
 }
});

test('lead pairs one goal with disjoint local assignments and a pinned shared gate',async()=>{
 const {leadPlan}=await import('../desktop/delegate.mjs');
 const {validateExecutionContext}=await import('../desktop/project.mjs');
 const root=mkdtempSync(join(tmpdir(),'lead-')),recipient={id:'a',generation:'one'};
 for(const name of ['label','parser']){
   writeFileSync(join(root,name+'.cjs'),'module.exports=0;');
   writeFileSync(join(root,name+'.test.cjs'),"require('./"+name+".cjs')");
 }
 const gate=join(root,'integration.test.cjs');
 writeFileSync(gate,"require('./label.cjs');require('./parser.cjs')");
 const input='Fix parser and edit label';
 const {selection:plan,grant}=leadPlan(root,input,recipient);
 assert.deepEqual(plan.writePaths,['parser.cjs','label.cjs']);
 assert.deepEqual(plan.checks,['parser.test.cjs','label.test.cjs','integration.test.cjs']);
 assert.deepEqual(splitInputs(plan,input).map(p=>p.request),['Fix parser','edit label']);
 assert.throws(()=>leadPlan(root,'Fix label and change label',recipient));
 assert.equal(leadPlan(root,input,recipient,['parser.cjs']),null);
 validateExecutionContext(root,plan,grant,recipient);
 writeFileSync(gate,'changed');
 assert.throws(()=>validateExecutionContext(root,plan,grant,recipient),/changed/);
});

test('lead schedules two isolated slots and waits for both before a third proposal',{skip:process.env.RIVYTT_CHECK_DOCKER!=='1'},async()=>{
 const repository=mkdtempSync(join(tmpdir(),'three-')),recipient={id:'a',generation:'one'};
 const names=['price','tax','total'];
 for(const [i,name] of names.entries()){
   writeFileSync(join(repository,name+'.cjs'),'module.exports = 0;');
   writeFileSync(join(repository,name+'.test.cjs'),"require('node:assert/strict').equal(require('./"+name+".cjs'),"+[8,2,10][i]+");");
 }
 writeFileSync(join(repository,'integration.test.cjs'),"require('node:assert/strict').equal(require('./price.cjs')+require('./tax.cjs'),require('./total.cjs'));");
 const goal='Edit price\nEdit tax\nThen edit total';
 const {leadPlan}=await import('../desktop/delegate.mjs');
 const {selection,grant}=leadPlan(repository,goal,recipient);
 const repo=projectRepository(repository),scope=parseScope(guidedScope(selection),repo);
 const done=[],checks=[];
 const result=await delegate({repository,goal,recipient,selection,executionGrant:grant,profile:{account:'A'},partner:{account:'B'}},repo,async(ctx,signal,profile)=>{
   const path=ctx.sources[0].path,i=selection.writePaths.indexOf(path);
   assert.equal(profile.account,i===1?'B':'A');
   assert.equal(ctx.sources.length,1);
   if(i===2)assert.deepEqual(done.sort(),[0,1]);
   await new Promise(r=>setTimeout(r,10));done.push(i);
   return {version:1,questions:[],tasks:[{goal:ctx.request,acceptance:['correct output'],dependsOn:[],readPaths:[path],checks:[selection.checks[i]],edits:[{path,after:'module.exports = '+[8,2,10][i]+';'}]}]};
 },p=>compileDraft(repo,goal,scope,p,'delegated'),AbortSignal.timeout(90000),e=>{if(e.status==='exited')checks.push(e.candidate);});
 assert.deepEqual(result.draft.plan.tasks[2].dependsOn,['worker-1','worker-2']);
 assert.equal(checks.length,4);assert.equal(new Set(checks).size,1);
});
