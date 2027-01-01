import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {ledger} from '../desktop/core.mjs';
import {teamGrant} from '../desktop/agent-steps.cjs';
import {reviewResult,reviewCombined} from '../desktop/team-review.mjs';
import {prepareLead,runLead} from '../desktop/lead.mjs';
import {teamReceipt} from '../desktop/delivery.cjs';

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const workers=[{account:'A',provider:'codex'},{account:'B',provider:'antigravity'}];
const models=[{model:'worker-a'},{model:'worker-b'}];
const team={workers:models,reviewer:{index:0,model:'reviewer',effort:'high',rounds:2},repairs:[true,false],budget:5};
const files=[{path:'a.cjs',text:'A'},{path:'b.cjs',text:'B'}];
const pass={verdict:'pass',edits:[]};
const repair={verdict:'repair',edits:[{path:files[0].path,after:'better'}]};

test('review cannot change the test, bypass a failure, return tools, delete or expand scope',()=>{
 const packet={files,allowRepair:true,checksPassed:true};
 assert.deepEqual(reviewResult(pass,packet),[]);
 assert.deepEqual(reviewResult(repair,packet),repair.edits);
 for(const bad of [null,[],{...pass,command:'run'}, {...pass,edits:repair.edits},{verdict:'block',edits:[]},
   {...repair,edits:repair.edits.concat(repair.edits)},...[
     {path:'a.test.cjs',after:'test'},{path:'../a.cjs',after:'test'},{path:'a.cjs',after:null},
     {path:'a.cjs',after:'A'},{path:'a.cjs',after:'token="secret1secret2"'},
     {path:'a.cjs',after:'x'.repeat(8193)},{path:'a.cjs',after:'x',checks:[]},
   ].map(edit=>({verdict:'repair',edits:[edit]}))])assert.throws(()=>reviewResult(bad,packet));
 assert.throws(()=>reviewResult(pass,{...packet,checksPassed:false}),/override/);
 assert.throws(()=>reviewResult(repair,{...packet,allowRepair:false}),/limit/);
});

function journal(t){
 const core=ledger(mkdtempSync(join(tmpdir(),'rv-review-journal-')));
 t.after(()=>core.close());
 const grant=teamGrant(team,workers);
 core.apply({op:'goal-reserve',task:'t',id:'g',summary:{requestId:'g',budget:team.budget,teamGrant:grant},decision:'once',digest:'d'});
 return {record:step=>core.agentStep('t','g',step),history:()=>core.apply({op:'goal-history',task:'t'})[0]};
}
test('Core enforces reviewer identity, prerequisites, one repair and a single recheck',t=>{
 const {record,history}=journal(t);
 const start=(n,kind,account)=>({n,kind,account:hash(account),input:hash(n)});
 const a=start(1,'worker','A'),b=start(2,'worker','B'),review=start(15,'review','A');
 const finish=(lease,status='verified')=>record({...lease,outcome:{status}});
 assert.throws(()=>record(review),/Unverified/);
 assert.throws(()=>record(start(1,'worker','B')),/outside/);
 assert.throws(()=>record(start(1,'provider','A')),/stale/);
 record(a);record(b);
 assert.throws(()=>record(start(6,'repair-worker','B')),/outside/);
 finish(a);finish(b);
 assert.throws(()=>record({...review,account:hash('B')}),/unauthorized/);
 assert.throws(()=>record({...review,n:16}),/unauthorized/);
 record(review);assert.throws(()=>record(review));finish(review);
 assert.throws(()=>record({...review,n:16}),/unauthorized/);
 assert.equal(history().teamGrant,undefined);
 assert.deepEqual(history().steps.map(x=>x.kind),['worker','worker','review']);
});

test('a failing combination is repaired, retested and reviewed against the exact final files',async t=>{
 const {record,history}=journal(t);
 const parts=files.map(({path})=>({path,check:path+'.test.js',after:[],request:'fix',role:'module'}));
 const checks=[...parts.map(p=>p.check),'integration.test.js'];
 const original=[...checks.map(path=>({path,text:'private test'})),...files];
 const grant={splitBase:'frozen'},goal='Fix the combined flow';
 const lead=prepareLead(goal,parts,grant,workers[0],workers[0],null,workers,team);
 const calls=[],runs=[];
 const result=await runLead({
   message:{goal,lead,executionGrant:grant,profile:workers[0],partner:workers[0],team,workers,recordStep:record},
   parts,count:3,original,base:grant.splitBase,runtime:{},guard:()=>{},emit:()=>{},signal:new AbortController().signal,
   compile:proposal=>({plan:{tasks:proposal.tasks,finalChecks:checks}}),
   ask:async(packet,_,profile,model,review)=>{
     assert.doesNotMatch(JSON.stringify(packet),/private test|private log/);
     calls.push(model.model);
     if(review){
       assert.equal(profile,workers[0]);
       assert.equal(packet.allowRepair,!packet.checksPassed);
       return packet.checksPassed
         ? {...pass,finalReply:'Both modules now agree on the returned value.'}
         : {...repair,finalReply:'Intermediate candidate only.'};
     }
     const {readPaths,checks}=packet.scope;
     return {version:1,questions:[],tasks:[{readPaths,checks,dependsOn:[],edits:[{path:readPaths[0],after:'proposal'}]}]};
   }
 },async (inputs,path)=>{
   runs.push(path);
   const fail=path===checks[2]&&inputs[1].text!=='better';
   return {status:fail?'failed':'exited',counts:{fail:Number(fail)},output:'private log'};
 });
 assert.deepEqual(calls,['worker-a','worker-b','reviewer','reviewer']);
 assert.equal(result.draft.finalReply,'Both modules now agree on the returned value.');
 assert.equal(runs.length,9);
 assert.deepEqual(runs.slice(-3),checks);
 const receipt=history();
 assert.deepEqual(receipt.steps.map(s=>s.outcome.status),['verified','verified','corrected','verified']);
 const graph={plan:team,checks,lead,workers};
 const proof=teamReceipt({...result.draft,reviewProof:result.reviewProof},graph,receipt);
 assert.deepEqual(proof.corrected,['a.cjs']);
 assert.equal(proof.calls,4);
 assert.equal(proof.modules[0].model,'worker-a');
 assert.equal(proof.modules[1].check,checks[1]);
 assert.equal(proof.integration,checks[2]);
 assert.throws(()=>teamReceipt({...result.draft,reviewProof:{...result.reviewProof,provider:'other'}},graph,receipt),/does not match/);
 const swapped=structuredClone(receipt);
 swapped.steps[0].outcome.model='different';
 assert.throws(()=>teamReceipt({...result.draft,reviewProof:result.reviewProof},graph,swapped),/does not match/);
 result.draft.plan.tasks[0].edits[0].after='stale';
 assert.throws(()=>teamReceipt({...result.draft,reviewProof:result.reviewProof},graph,receipt),/does not match/);
});

test('stop on cancellation, unconfirmed leases, invalid rechecks and context overflow',async()=>{
 const initial={files,checks:3};
 for(const mode of ['abort','denied','unverified','stale','overflow','second']){
   const events=[],controller=new AbortController();
   let sent=0;
   const review=reviewCombined({team,workers,goal:'verify',emit:()=>{},
     guard:()=>{if(mode==='stale'&&sent)throw Error('context changed');},signal:controller.signal,
     recordStep:step=>{if(mode==='denied')throw Error('lease denied');events.push(step);},
     ask:async()=>{sent++;if(mode==='abort')controller.abort();return repair;}},
     mode==='overflow'?{files:[{path:'a',text:'x'.repeat(66000)}]}:initial,
     async()=>mode==='unverified'?{...initial,failed:{type:'integration'}}:initial);
   await assert.rejects(review);
   assert.equal(sent,['overflow','denied'].includes(mode)?0:mode==='second'?2:1);
   assert.equal(events.some(e=>e.outcome?.status==='verified'),false);
 }
});
