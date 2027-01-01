import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {resolve} from 'node:path';
import {mkdtempSync,mkdirSync,readdirSync} from 'node:fs';
import {ledger} from '../desktop/core.mjs';
import goals from '../desktop/goals.cjs';
import workspace from '../desktop/workspace.cjs';
import Conversations from '../desktop/conversations.cjs';
import {modelStore,verify} from '../desktop/voice-model.cjs';
import {writeFileSync} from 'node:fs';
import {suggestRanges,indexedSuggestions,approveContext,validateContext} from '../desktop/context.mjs';
import {discoverAgent,discoverBrowserEdit,inspectProject,suggestContext,executionContextGrant,validateExecutionContext} from '../desktop/project.mjs';
import {starterCheck,starterSeeds} from '../desktop/bootstrap.mjs';
import {todoGoal} from './phase2-fixture.mjs';

test('intent boundaries across independent requests',()=>{
 const examples={
   ask:['Where are the icons loaded?', 'Which years are leap years? Reply with only comma-separated years.', 'Explain my caching strategy without editing files.', 'Just discuss the fix, no code.', 'Fix the code? Do not change anything.', 'Review this build.'],
   plan:['Give me an implementation roadmap','Propose a migration plan without edits','Outline how to add a calendar.','Plan only: fix login.'],
   change:[todoGoal,'Could you build a task list that runs without installing anything?', 'Build a complete personal expense tracker from scratch. Edit and delete expenses. Filter expenses by category and date range. It should run locally without an API key or external account.', 'Implement a keyboard shortcut','Add sorting to the price list','Build an offline HTML game','Repair the totals in checkout'],
   blocked:['Build an app to edit and delete expenses.js','Build an app and delete my files','Build a to-do app. Delete tasks.js.','Build a to-do app. Delete tasks and project files.', 'Delete it','Remove everything old','Fix this','Make it better','Push to production','No cloud. Explain this.','Use local only to inspect this project.']
 };
 for(const [kind,phrases] of Object.entries(examples))for(const phrase of phrases)assert.equal(goals.classify(phrase).intent,kind,phrase);
});

function setup(t,keys=['codex','antigravity']){
 mkdirSync('.desktop',{recursive:true});
 const dir=mkdtempSync(resolve('.desktop/auto-')),project=resolve(dir,'example');
 mkdirSync(project);
 const profiles=Object.fromEntries(keys.map(k=>[k,{name:k,provider:k,account:'fixture-'+k}]));
 const conversations=new Conversations(resolve(dir,'history.json')),row=conversations.create(project);
 const calls=[],reviews=[];
 const state={answer:'once',store:ledger(dir)};
 t.after(()=>state.store.close());
 const api=workspace({conversations,profiles:()=>profiles,core:{goal:async input=>state.store.apply(input),effect:async(_t,_a,run)=>run()},
   confirm:async(title,detail)=>{if(state.reviewGraph)return state.reviewGraph(title,detail);state.downloads=(state.downloads||0)+1;return state.download===true;},
   approveGoal:async(...args)=>{reviews.push(args);return state.answer;},
   operation:async input=>{
     if(input.action==='auto-graph')return (await import('../desktop/auto-graph.mjs')).discoverGraph(project,input.goal,input.recipient,input.excluded);
     if(input.action==='agent-discovery'){
       const match=discoverAgent(project,input.goal,input.recipient,input.excluded);
       if(match&&state.cold)match.prepare=true;
       return match;
     }
     if(input.action==='prepare-wheel'){state.prepared=true;return true;}
     if(input.action==='repository')return inspectProject(project);
     if(input.action==='context-suggest')return indexedSuggestions(project,input.query,input.excluded,input.recipient,undefined,input.previous);
     if(input.action==='browser-edit-discovery')return discoverBrowserEdit(project,input.recipient,input.excluded);
     if(input.action==='context-approve')return approveContext(project,input.input,input.recipient,input.revision);
     if(input.action==='context-suggestion')return suggestContext(project,input.goal,input.excluded);
     if(input.action==='context-execution-approve')return executionContextGrant(project,input.selection,input.recipient);
     calls.push(input);
     if(input.action==='draft')return {questions:['Specify a page title.']};
     assert.equal(input.action,'chat');return {answer:'A useful answer.'};
   }});
 const cmd=(action,args={})=>api({version:1,id:row.id,action,...args});
 const send=(text,requestId=randomUUID(),pin)=>cmd('goal-submit',{text,requestId,pin});
 return {project,row,profiles,state,dir,send,cmd,calls,reviews};
}
test('Auto preview, pin, read-only plan and cancel never leak legacy selections',async t=>{
 const f=setup(t);
 f.row.selection.readPaths=['old.py'];
 const preview=await f.cmd('goal-preview',{text:'Explain sorting'});
 assert.equal(preview.intent,'ask');assert.equal(f.calls.length,0);
 await f.send('Outline the work',randomUUID(),'antigravity');
 assert.equal(f.calls[0].profile.provider,'antigravity');
 assert.equal(f.calls[0].action,'chat');assert.deepEqual(f.calls[0].selection.readPaths,[]);
 assert.match(f.calls[0].brief.instruction,/plan/);
 f.state.answer='cancel';
 await f.send('Explain this design');
 await f.send('Delete all files');await f.send('Can you help?',randomUUID(),'missing');
 assert.equal(f.calls.length,1);assert.deepEqual(readdirSync(f.project),[]);
});
test('fresh intent set after classifier freeze',()=>{
 for(const [expected,requests] of Object.entries({
   ask:['Why is the total wrong?','Summarize the codebase','Explain the header. No changes.'],
   plan:['Outline an accessible menu','Plan a pricing calculator','Propose steps for replacing the cache'],
   change:['Create a weather page','Refactor the receipt parser','Update the shopping basket'],
   blocked:['Wipe the workspace','Discard the current branch','Do it']
 }))for(const text of requests)assert.equal(goals.classify(text).intent,expected,text);
});
test('model setup rejects corrupt bytes and removes only its own file',async()=>{
 const root=mkdtempSync(resolve('.desktop/model-test-')),store=modelStore(root);
 assert.equal(await store.load(),null);
 assert.throws(()=>verify(Buffer.from('untrusted')),/verification/);
 writeFileSync(resolve(root,'whisper-tiny.en.bin'),'broken');
 await assert.rejects(store.load(),/verification/);
 await store.remove();assert.equal(await store.load(),null);
});
test('local suggestion narrows disclosure, denial dispatches nothing and drift needs a fresh grant',async t=>{
 const f=setup(t);
 writeFileSync(resolve(f.project,'filter.js'),'export const filter=()=>1;');
 writeFileSync(resolve(f.project,'private.js'),'export const filter=()=>2;');
 f.row.contextExcluded=['private.js'];
 f.state.answer='cancel';await f.send('Explain the filter');
 assert.equal(f.calls.length,0);
 f.state.answer='remember';await f.send('Explain the filter');
 const {contextManifest,recipient}=f.calls[0];
 assert.deepEqual(contextManifest.ranges.map(r=>r.path),['filter.js']);
 validateContext(f.project,contextManifest,recipient);
 writeFileSync(resolve(f.project,'filter.js'),'export const filter=()=>3;');
 assert.throws(()=>validateContext(f.project,contextManifest,recipient));
 f.state.answer='cancel';await f.send('Explain the filter');
 assert.equal(f.reviews.length,3);assert.equal(f.calls.length,1);
});
test('a folder overview finds local sources and waits for approval before using a provider',async t=>{
 const f=setup(t);
 const question='check what this folder has and then tell me what is it and how does it work?';
 const send=()=>f.send(question,randomUUID(),'antigravity');
 assert.equal(goals.classify(question.slice(0,-1)).intent,'ask');
 assert.match((await send()).reason,/No eligible project sources/);
 assert.equal(f.calls.length,0);
 assert.equal(f.reviews.length,0);
 writeFileSync(resolve(f.project,'README.md'),'# Offline to-do list');
 writeFileSync(resolve(f.project,'index.html'),'<script src="app.js" defer></script>');
 writeFileSync(resolve(f.project,'app.js'),'const tasks = [];');
 writeFileSync(resolve(f.project,'.env'),'LOCAL_ONLY=1');
 writeFileSync(resolve(f.project,'private.js'),'const hidden = true;');
 f.row.contextExcluded=['private.js'];
 f.state.answer='cancel';
 await send();
 assert.equal(f.calls.length,0);
 assert.match(f.reviews[0][1],/README\.md/);
 f.state.answer='once';
 await send();
 assert.equal(f.calls.length,1);
 const {contextManifest,recipient}=f.calls[0];
 assert.equal(recipient.id,'antigravity');
 assert.deepEqual(contextManifest.ranges.map(r=>r.path).sort(),['README.md','app.js','index.html']);
 assert.equal(validateContext(f.project,contextManifest,recipient).sources.length,3);
 f.row.contextRequired=true;
 assert.match((await send()).reason,/Approve project sources/);
 assert.equal(f.calls.length,1);
});
test('an existing Node source and test can be approved together without a file picker',async t=>{
 const f=setup(t);
 writeFileSync(resolve(f.project,'price.cjs'),'module.exports = () => 2');
 writeFileSync(resolve(f.project,'price.test.cjs'),"require('./price.cjs');require('node:test')('price',()=>{});");
 await f.send('Fix price.cjs rounding');
 assert.equal(f.reviews.length,1);
 const action=f.calls[0];assert.equal(action.action,'draft');
 assert.deepEqual(action.selection.writePaths,['price.cjs']);
 assert.deepEqual(action.selection.checks,['price.test.cjs']);
 validateExecutionContext(f.project,action.selection,action.executionGrant,action.recipient);
});
test('absent, single and dual accounts, pending confirmation and supported browser change',async t=>{
 for(const keys of [[],['antigravity'],['codex'],['codex','antigravity']]){
   const f=setup(t,keys);
   await f.send('What is the objective?');
   assert.equal(f.calls[0]?.profile.provider,keys[0]);
   if(!keys.length)continue;
   await f.send('Build a browser game');
   assert.equal(f.calls[1].action,'draft');assert.ok(f.calls[1].bootstrap);
   assert.deepEqual(readdirSync(f.project),[]);
 }
});
test('one project rule reserves five submissions, supports revocation, never resends across restart',async t=>{
 const f=setup(t);f.state.answer='remember';
 const id=randomUUID();
 await f.send('Explain this module',id);
 f.state.store.close();f.state.store=ledger(f.dir);
 await f.send('Explain this module',id);
 assert.equal(f.calls.length,1);
 await assert.rejects(f.send('Explain something different',id),/ID/);
 for(let i=0;i<4;i++)await f.send('Explain step '+i);
 assert.equal(f.reviews.length,1);
 assert.equal(await f.cmd('goal-permissions'),null);
 await f.send('Why?');assert.equal(f.reviews.length,2);
 const permission=await f.cmd('goal-permissions');assert.equal(permission.remaining,4);
 await f.cmd('goal-revoke');assert.equal(await f.cmd('goal-permissions'),null);await f.send('Explain again');assert.equal(f.reviews.length,3);
 f.profiles.codex.account='replacement';
 await f.send('What changed?');assert.equal(f.reviews.length,4);
 assert.equal((await f.cmd('goal-history')).length,8);
});
test('changed identity during approval, simultaneous sends and unknown completion fail closed',async t=>{
 const f=setup(t);const deferred=Promise.withResolvers();
 f.state.answer=deferred.promise;
 const send=f.send('Explain this');
 await assert.rejects(f.send('Explain this'),/reviewed/);
 f.profiles.codex.account='changed';deferred.resolve('once');
 await assert.rejects(send,/scope changed/);assert.equal(f.calls.length,0);
 f.state.store.apply({op:'goal-reserve',task:f.row.id,id:'prior',digest:'digest',decision:'once',summary:{}});
 f.state.store.close();f.state.store=ledger(f.dir);
 assert.equal((await f.cmd('goal-history'))[0].state,'uncertain');
});

test('Auto never saves a wheel download grant or contacts a worker after download refusal',async t=>{
 const f=setup(t,['codex']);
 const fixture=(await import('./t2b-fixture.cjs')).default('python',true);
 const unchanged=fixture.setup(f.project);
 f.state.cold=true;
 f.state.answer='remember';
 assert.match((await f.send(fixture.goal)).reason,/declined/);
 assert.match((await f.send(fixture.goal)).reason,/declined/);
 assert.equal(f.state.downloads,2);
 assert.equal(f.state.prepared,undefined);
 assert.equal(f.calls.length,0);
 f.state.download=true;
 await f.send(fixture.goal);
 assert.equal(f.state.prepared,true);
 assert.equal(f.calls.length,1);
 unchanged();
});

test('Auto shows cross-account handoffs and stops if a recipient or its capacity changes in review',async t=>{
 const f=setup(t);
 const fixture=(await import('./t3-fixture.cjs')).default;
 const unchanged=fixture.setup(f.project);
 f.profiles.codex.capabilities={roles:['ui']};
 f.profiles.antigravity.capabilities={roles:['service']};
 const goal=fixture.goal.replace(' and ',' then ');
 f.state.reviewGraph=(title,detail)=>{
   assert.match(detail,/Receive verified edits from ui.cjs/);
   assert.match(detail,/antigravity/);
   return false;
 };
 assert.match((await f.send(goal)).reason,/Canceled/);
 f.state.reviewGraph=()=>{f.profiles.antigravity.account='new';return true;};
 await assert.rejects(f.send(goal),/Worker changed/);
 f.state.reviewGraph=()=>{f.profiles.antigravity.capabilities.remainingCalls=0;return true;};
 await assert.rejects(f.send(goal),/Worker changed/);
 assert.equal(f.calls.length,0);
 unchanged();
});

test('desktop Auto sends prompt only once and keeps new file disclosure in chat',async t=>{
 const f=setup(t);
 const submit=(text,requestId=randomUUID())=>f.cmd('goal-submit',{text,requestId,deliver:true,pin:'antigravity'});
 const id=randomUUID();
 await submit('Explain sorting',id);
 await submit('Explain sorting',id);
 assert.equal(f.calls.length,1);assert.equal(f.reviews.length,0);
 writeFileSync(resolve(f.project,'checkout.js'),'export function checkout(){return 7}');
 const pending=submit('Explain the checkout function in this project');
 let decision;
 for(let i=0;i<100&&!decision;i++){
   await new Promise(resolve=>setTimeout(resolve,10));
   decision=(await f.cmd('get')).decision;
 }
 assert.ok(decision);
 assert.match(decision.details,/checkout.js/);
 assert.equal(f.calls.length,1);
 await assert.rejects(f.cmd('delivery-decision',{nonce:randomUUID(),decision:'once'}),/expired/);
 await f.cmd('delivery-decision',{nonce:decision.nonce,decision:'cancel'});
 assert.match((await pending).reason,/Canceled/);
 await assert.rejects(f.cmd('delivery-decision',{nonce:decision.nonce,decision:'once'}),/expired/);
 assert.equal(f.calls.length,1);
});

test('Ask always waits for an inline decision and cancellation spends nothing',async t=>{
 const f=setup(t);
 const pending=f.cmd('goal-submit',{text:'Explain sorting',requestId:randomUUID(),policy:'ask',deliver:true});
 let prompt;
 for(let i=0;i<100&&!prompt;i++){
   await new Promise(resolve=>setTimeout(resolve,10));
   prompt=(await f.cmd('get')).decision;
 }
 assert.equal(prompt.remember,false);
 await f.cmd('delivery-decision',{nonce:prompt.nonce,decision:'cancel'});
 assert.match((await pending).reason,/Canceled/);
 assert.equal(f.calls.length,0);
});

test('Full access sends bounded folder context to the selected account without an extra decision',async t=>{
 const f=setup(t);
 writeFileSync(resolve(f.project,'README.md'),'# Offline to-do list');
 writeFileSync(resolve(f.project,'.env'),'LOCAL_ONLY=1');
 await f.cmd('permissions-set',{mode:'full'});
 const pending=f.cmd('goal-submit',{text:'Check what this folder has and explain how it works',requestId:randomUUID(),
   lead:'antigravity',deliver:true,model:'gemini-4-hydrogen',effort:'medium'});
 await Promise.race([pending,(async()=>{
   for(let i=0;i<100&&!f.calls.length;i++){
     const {decision}=await f.cmd('get');
     if(decision){
       await f.cmd('delivery-decision',{nonce:decision.nonce,decision:'cancel'});
       assert.fail('Full access requested another decision');
     }
     await new Promise(resolve=>setTimeout(resolve,5));
   }
 })()]);
 await pending;
 assert.equal(f.calls.length,1);
 const {contextManifest,recipient,model,effort}=f.calls[0];
 assert.equal(recipient.id,'antigravity');
 assert.equal(model,'gemini-4-hydrogen');
 assert.equal(effort,'medium');
 assert.deepEqual(validateContext(f.project,contextManifest,recipient).sources.map(source=>source.path),['README.md']);
});

test('a folder discussion keeps its source scope, then routes the requested browser edit to a private draft',async t=>{
 const f=setup(t);
 const edit='the current todolist is in light mode make a button at the top right which can make it switch between dark and light mode and keep the dark mode colors to be black grey and around that only dont introduce dark blue and all those sorts of colors please';
 for(const [path,text] of Object.entries({'README.md':'# Offline to-do list with localStorage','index.html':'<script src="app.js"></script>',
   'app.js':'const items = [];','styles.css':'body { color: black; }','.env':'LOCAL_ONLY=1'}))
   writeFileSync(resolve(f.project,path),text);
 mkdirSync(resolve(f.project,'checks'));
 writeFileSync(resolve(f.project,starterCheck),starterSeeds[starterCheck]);
 await f.cmd('permissions-set',{mode:'full'});
 const send=text=>f.cmd('goal-submit',{text,requestId:randomUUID(),lead:'antigravity',deliver:true});
 await send('Check what this folder has and explain how it works.');
 await send('How does it persist them?');
 assert.equal(f.calls[1].action,'chat');
 assert.equal(f.calls[1].contextGeneration,f.calls[0].contextGeneration);
 assert.equal(f.calls[1].messages.length,3);
 assert.equal(f.calls[1].contextManifest.ranges.length,3);
 await send(edit);
 assert.equal(f.calls[2].action,'draft');
 assert.equal(f.calls[2].goal,edit);
 assert.equal(f.calls[2].browserEdit,true);
 assert.deepEqual(f.calls[2].selection.writePaths,['index.html','styles.css','app.js']);
 assert.deepEqual(f.calls[2].selection.checks,[starterCheck]);
 assert.equal(goals.classify('Add dark mode but do not edit any files.').intent,'ask');
 assert.equal(goals.classify('Add dark mode but do not use cloud providers.').intent,'blocked');
 assert.ok(discoverBrowserEdit(f.project,f.calls[2].recipient));
 writeFileSync(resolve(f.project,starterCheck),starterSeeds[starterCheck]+'\n// Changed test');
 assert.equal(discoverBrowserEdit(f.project,f.calls[2].recipient),null);
});

test('a changed or excluded source never reuses a prior disclosure',async t=>{
 const f=setup(t),path=resolve(f.project,'app.js');
 writeFileSync(path,'export const oldValue = 1;');
 const recipient={id:'antigravity',generation:'fixture'};
 const ranges=suggestRanges(f.project,'Explain this app').ranges;
 const previous=approveContext(f.project,{ranges},recipient,1);
 writeFileSync(path,'export const newValue = 2;');
 const fresh=await indexedSuggestions(f.project,'How does it work?',[],recipient,undefined,previous);
 assert.match(fresh.ranges[0].text,/newValue/);
 assert.notEqual(fresh.ranges[0].fileHash,previous.ranges[0].fileHash);
 assert.equal((await indexedSuggestions(f.project,'How does it work?',['app.js'],recipient,undefined,previous)).ranges.length,0);
 writeFileSync(resolve(f.project,'.rivyttignore'),'private.js\n');
 const changedPolicy=await indexedSuggestions(f.project,'Explain this app',[],recipient);
 assert.notEqual(changedPolicy.binding.policyHash,fresh.binding.policyHash);
});
