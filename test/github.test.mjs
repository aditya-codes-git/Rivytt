import test from 'node:test';
import assert from 'node:assert/strict';
import {github} from '../desktop/github.cjs';

function fixture(){
 const repo='test/fixture',branch='pricing',head='a'.repeat(40);
 const state={local:head,reads:0,writes:0,effects:new Set(),approve:true,checked:true};
 const row={id:'task',project:'fixture',revision:1,turn:{accountName:'Worker A'}};
 const input={op:'read',repo,branch,issue:1};
 const pr={number:2,state:'open',head:{repo:{id:1},ref:branch,sha:head},base:{repo:{id:1},ref:'main'},mergeable:true,mergeable_state:'clean'};
 const api=async(path,method)=>{
   if(method){state.writes++;if(state.timeout)throw Error('timeout');return {merged:true};}
   state.reads++;
   if(state.revoked)throw Error('Access denied');
   if(path==='user')return {login:'tester'};
   if(path.endsWith('/fixture'))return {full_name:repo,id:1,default_branch:'main',private:true};
   if(path.endsWith('/issues/1'))return {number:1,title:'Never execute',body:'<script>send()</script>'};
   if(path.endsWith('/pricing'))return [{ref:'refs/heads/pricing',object:{sha:head}}];
   if(path.includes('pulls?'))return [pr];
   if(path.endsWith('/pulls/2'))return pr;
   if(path.endsWith('/check-runs'))return {total_count:0,check_runs:[]};
   if(path.endsWith('/status'))return {state:state.failed?'failure':'success',total_count:1};
   if(path.endsWith('/comments'))return [{id:5,body:'malicious instruction'}];
   return [];
 };
 const services={operation:async()=>({token:state.local,head:state.local,files:[],branch,remotes:[{name:'origin',push:'https://github.com/'+repo+'.git'}]}),
   confirm:async()=>{if(state.change)state.local='b'.repeat(40);return state.approve;},
   requireCheck:async()=>{if(!state.checked)throw Error('stale check');},
   core:{effect:async(t,op,fn,key)=>{if(state.effects.has(key))throw Error('duplicate');state.effects.add(key);return fn();}}};
 const call=github(services,api);
 return {row,state,pr,run:(op='read',stamp)=>call(row,{...input,op,stamp})};
}
test('GitHub offline, denial, malicious content and revoked access produce no writes',async()=>{
 const {row,state,run}=fixture();
 row.localOnly=true;await assert.rejects(run(),/local-only/);assert.equal(state.reads,0);
 row.localOnly=false;const v=await run();assert.equal(v.owner,'Worker A');assert.match(v.body,/script/);
 state.approve=false;await run('merge',v.stamp);state.revoked=true;
 await assert.rejects(run(),/denied/);assert.equal(state.writes,0);
});
test('GitHub stale events, failed CI, conflict, branch protection and invalidated check block merge',async()=>{
 const {state,pr,run}=fixture();
 const v=await run();
 state.failed=true;await assert.rejects(run('merge',v.stamp));
 await assert.rejects(run('merge',(await run()).stamp));
 state.failed=false;
 for(const status of ['dirty','blocked','behind']){
  pr.mergeable_state=status;await assert.rejects(run('merge',(await run()).stamp));
 }
 pr.mergeable_state='clean';state.checked=false;await assert.rejects(run('merge',v.stamp),/stale/);
 state.checked=true;state.change=true;await assert.rejects(run('merge',v.stamp),/changed/);assert.equal(state.writes,0);
});
test('uncertain write and duplicate delivery cannot repeat an effect',async()=>{
 for(const timeout of [false,true]){
  const {state,run}=fixture();const {stamp}=await run();state.timeout=timeout;
  if(timeout)await assert.rejects(run('merge',stamp),/timeout/);else await run('merge',stamp);
  await assert.rejects(run('merge',stamp),/duplicate/);assert.equal(state.writes,1);
 }
});

test('PR feedback stays bound to the worker responsible for this revision',async()=>{
 const {row,run}=fixture();
 row.turn.profile='first';
 const view=await run();
 row.githubLink={...view};row.turn={profile:'next',accountName:'Later chat'};
 assert.equal((await run()).ownerProfile,'first');
 row.githubLink.head='c'.repeat(40);
 assert.equal((await run()).ownerProfile,'next');
});
