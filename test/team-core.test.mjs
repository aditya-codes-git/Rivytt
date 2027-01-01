import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {coordinator} from '../desktop/goals.cjs';
import {teamReceipt} from '../desktop/delivery.cjs';
import supervise from '../desktop/core-supervisor.cjs';
import {goal,projectFixture,fixtureProfiles} from './team-fixture.mjs';

for(const fault of ['integration','unit','unsafe','unit-suite']){
 test('Core with offline subscription peers, real Docker and '+fault+' fault',
   {skip:process.env.RIVYTT_CHECK_DOCKER!=='1',timeout:210000},async t=>{
   const directory=mkdtempSync(join(tmpdir(),'rv-team-core-')),project=join(directory,'checkout');
   const unitSuite=fault==='unit-suite';
   const unchanged=projectFixture(project,{unitSuite});
   const profiles=fixtureProfiles(directory,['codex','antigravity'],fault);
   const core=supervise(process.execPath,directory);
   t.after(()=>{core.close();unchanged();});
   const row={id:randomUUID(),project,selection:{readPaths:[],writePaths:[],newPaths:[],checks:[]}};
   const requestId=randomUUID(),operation=m=>core.execute(m,{});
   let prompts=0;
   const run=coordinator({core,profiles:()=>profiles,operation,askInChat:async(_,title,detail)=>{
     prompts++;assert.match(detail,/gpt-6.3-astra high/);
     assert.equal(detail.includes('No separate integration test'),unitSuite);
     return 'once';
   }},(id,p)=>({id,name:p.name,generation:p.account}));
   const history=async()=> (await core.goal({op:'goal-history',task:row.id}))[0];
   const send=()=>run(row,{version:1,id:row.id,action:'goal-submit',text:goal,lead:'codex',requestId,
     policy:'auto',deliver:true,model:'gpt-6.2-sol',effort:'medium'},async(_,resolved,guard)=>{
     const {graph,recipient,proposed}=resolved;
     guard();
     const result=await operation({action:'draft',projects:join(directory,'projects'),traceId:requestId,
       repository:project,agentTask:row.id,profile:profiles.codex,partner:profiles.codex,recipient,
       selection:proposed.selection,executionGrant:proposed.grant,workers:graph.workers,
       team:graph.plan,lead:graph.lead,goal,excluded:[]});
     guard();
     const receipt=teamReceipt(result,graph,await history());
     assert.equal(receipt.accounts,2);
     assert.equal(receipt.repairs,fault==='unit'?1:0);
     assert.deepEqual(receipt.corrected,fault==='integration'?['ui.cjs']:[]);
     assert.equal(receipt.moduleChecksOnly,unitSuite);
     assert.equal(receipt.checks,unitSuite?2:3);
     assert.equal(receipt.calls,unitSuite?3:4);
     return {turn:{id:requestId,status:'complete'}};
   });
   if(fault==='unsafe')await assert.rejects(send(),/authorized scope/);
   else assert.equal((await send()).conversation.turn.status,'complete');
   assert.match((await send()).reason,/already recorded/);
   assert.equal(prompts,1);
   const record=await history();
   assert.equal(record.state,fault==='unsafe'?'uncertain':'complete');
   const calls=readFileSync(join(directory,'requests.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
   assert.equal(calls.length,fault==='unsafe'||unitSuite?3:4);
   assert.equal(calls.length,record.steps.length);
   assert.equal(record.steps.at(-1).outcome.status,fault==='unsafe'?'failed':'verified');
 });
}
