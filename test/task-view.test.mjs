import test from 'node:test';
import assert from 'node:assert/strict';
import {plannedFiles,latestChecks,boardState} from '../desktop/ui/src/task-view.ts';

test('file overview counts unique proposed files without inventing diff statistics',()=>{
 const conversation={plan:{plan:{tasks:[{edits:[{path:'app.js',before:'old',after:'new'},{path:'new.js',before:null,after:'new'}]},{edits:[{path:'app.js',before:'new',after:'newer'},{path:'old.js',before:'old',after:null}]}]}}};
 assert.deepEqual(plannedFiles(conversation),[{path:'app.js',kind:'Edited'},{path:'new.js',kind:'New'},{path:'old.js',kind:'Deleted'}]);assert.deepEqual(plannedFiles(null),[]);
});

test('current check summary never recycles superseded passing evidence',()=>{
 const run={attempts:[{id:'old',task:'one',checks:[{id:'unit',status:'passed'}]},{id:'two',task:'two',checks:[{id:'syntax',status:'passed'}]},{id:'latest',task:'one',checks:[{id:'unit',status:'failed'}]}]};
 assert.deepEqual(latestChecks(run).map(check=>[check.task,check.id,check.status]),[['one','unit','failed'],['two','syntax','passed']]);run.attempts.push({id:'retry',task:'one'});assert.equal(latestChecks(run).some(check=>check.task==='one'),false);assert.deepEqual(latestChecks(null),[]);
});

test('board describes response status and never translates it into verified delivery',()=>{
 assert.equal(boardState({status:'ready'}),'ready');assert.equal(boardState({status:'stopped'}),'attention');assert.equal(boardState({status:'working'}),'working');assert.equal(boardState({status:'passed'}),'idle');assert.equal(boardState({}),'idle');
});

import {taskAttention,taskLabel} from '../desktop/ui/src/task-view.ts';
test('review and quota need attention, reply and published result stay distinct',()=>{
 const item={id:'a'},conversation={id:'a',turn:{status:'complete'}};
 const label=run=>taskLabel(taskAttention(item,conversation,run));
 assert.equal(label(null),'Reply ready');
 assert.equal(label({state:'blocked',coordinator:true}),'Needs you');
 assert.equal(label({state:'passed',git:{steps:[]}}),'Needs you');
 assert.equal(label({state:'passed',git:{published:'commit'}}),'Verified result published');
 assert.equal(label({state:'running',coordinator:true}),'Working');
});

test('recovery and unresolved questions outrank routine review, active tasks stay active',async()=>{
 const {rankAttention,taskLabel}=await import('../desktop/ui/src/task-view.ts');
 const rows=['Review plan','Checks','Recovery','Question','GitHub'].map(blocker=>({blocker,status:'ready'}));
 assert.deepEqual(rows.sort((a,b)=>rankAttention(a)-rankAttention(b)).map(taskLabel),['Recovery','Question','GitHub','Checks','Review plan']);
 assert.equal(boardState({blocker:'Checks',status:'working'}),'working');
 assert.equal(boardState({blocker:'Checks',status:'ready'}),'attention');
});
