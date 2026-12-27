import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {resolve} from 'node:path';
import {mkdtempSync,mkdirSync,readdirSync} from 'node:fs';
import {ledger} from '../desktop/core.mjs';
import goals from '../desktop/goals.cjs';
import workspace from '../desktop/workspace.cjs';
import Conversations from '../desktop/conversations.cjs';

test('intent boundaries across independent requests',()=>{
 const examples={
   ask:['Where are the icons loaded?', 'Explain my caching strategy without editing files.', 'Just discuss the fix, no code.', 'Fix the code? Do not change anything.', 'Review this build.'],
   plan:['Give me an implementation roadmap','Propose a migration plan without edits','Outline how to add a calendar.','Plan only: fix login.'],
   change:['Implement a keyboard shortcut','Add sorting to the price list','Build an offline HTML game','Repair the totals in checkout'],
   blocked:['Delete it','Remove everything old','Fix this','Make it better','Push to production','No cloud. Explain this.','Use local only to inspect this project.']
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
   approveGoal:async(...args)=>{reviews.push(args);return state.answer;},
   operation:async input=>{
     if(input.action==='repository')return {empty:true};
     if(input.action==='context-suggest')return {ranges:[]};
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
 await f.send('Why?');assert.equal(f.reviews.length,2);
 await f.cmd('goal-revoke');await f.send('Explain again');assert.equal(f.reviews.length,3);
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
