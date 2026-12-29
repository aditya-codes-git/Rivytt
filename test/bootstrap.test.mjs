import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fork,spawnSync} from 'node:child_process';
import {browserProposal,emptyProject,starterSeeds,starterCheck,validateStarterProposal} from '../desktop/bootstrap.mjs';
import {applyFolder} from '../desktop/folder.mjs';
import {inspectProject} from '../desktop/project.mjs';

import {appFiles,starterProposal} from './bootstrap-fixture.mjs';
export function operation(message){return new Promise((resolveResult,reject)=>{const child=fork(resolve('desktop/operation.mjs'),[],{execArgv:[],windowsHide:true,stdio:['ignore','ignore','pipe','ipc']});const timer=setTimeout(()=>{child.kill();reject(Error('Operation deadline'));},180000);child.once('error',e=>{clearTimeout(timer);reject(e);});child.once('message',response=>{clearTimeout(timer);response.error?reject(Error(response.error)):resolveResult(response.result);});child.send(message);});}
function cli(args,expected=0){const r=spawnSync(process.execPath,args,{encoding:'utf8',timeout:180000,windowsHide:true});assert.equal(r.status,expected,r.stderr||r.stdout);return JSON.parse(r.stdout);}

test('empty-folder starter protects existing files and its independent checks',async()=>{
  const root=mkdtempSync(resolve('.desktop/bootstrap-guards-')),owner=join(root,'owner');mkdirSync(owner);
  assert.equal(emptyProject(owner),true);assert.equal(inspectProject(owner).empty,true);
  mkdirSync(join(owner,'empty-directory'));assert.equal(emptyProject(owner),true);
  writeFileSync(join(owner,'.env'),'owner private file');assert.equal(emptyProject(owner),false);
  await assert.rejects(operation({action:'draft',repository:owner,projects:root,bootstrap:true,goal:'Counter',proposal:starterProposal}),/empty folder/);
  assert.equal(readFileSync(join(owner,'.env'),'utf8'),'owner private file');
  assert.throws(()=>validateStarterProposal({...starterProposal,tasks:[{...starterProposal.tasks[0],edits:[]}]}),/must create/);
  const checks=join(root,'checks');mkdirSync(checks);writeFileSync(join(root,starterCheck),starterSeeds[starterCheck]);
  for(const [path,text] of Object.entries(appFiles))writeFileSync(join(root,path),text);
  const childEnv={...process.env};delete childEnv.NODE_TEST_CONTEXT;
  const check=()=>spawnSync(process.execPath,['--test',starterCheck],{cwd:root,encoding:'utf8',env:childEnv});
  assert.equal(check().status,0);writeFileSync(join(root,'app.js'),'this is invalid !!!');assert.notEqual(check().status,0);
  writeFileSync(join(root,'app.js'),"fetch('https://example.invalid');");assert.notEqual(check().status,0);
});

test('empty-folder app passes the complete private run, applies trusted checks and restores to empty',{timeout:180000},async()=>{
  const root=mkdtempSync(resolve('.desktop/bootstrap-lifecycle-')),owner=join(root,'owner');mkdirSync(owner);
  const draft=await operation({action:'draft',repository:owner,projects:root,bootstrap:true,goal:'Build an offline counter with Add one and persistence.',proposal:starterProposal});
  assert.equal(draft.browserApp,true);assert.deepEqual(readdirSync(owner),[]);
  const saved=JSON.parse(readFileSync(draft.file,'utf8'));assert.equal(saved.source,'imported');assert.deepEqual(saved.scope.checks,[starterCheck]);
  assert.equal(saved.plan.tasks[0].writePaths.includes(starterCheck),false);
  const submitted=await operation({action:'submit-draft',file:draft.file,directory:draft.directory}),state=submitted.directory;
  const call=(action,args=[],code=0)=>cli(['src/cli.ts','git',action,'--state',state,...args],code);
  assert.equal(call('work',[],3).state,'review_required');
  const packet=call('review',['--task','app']),receipt=join(root,'review.json');
  writeFileSync(receipt,JSON.stringify({task:'app',commit:packet.commit,packetHash:packet.packetHash,reviewer:'Independent starter fixture',verdict:'approved',notes:'Reviewed exact counter code, offline resources, structure checks, and click/persistence acceptance.'}));
  call('review',['--task','app','--receipt',receipt]);const gate=call('work',[],3);assert.equal(gate.state,'approval_required');
  call('approve',['--commit',gate.commit]);const published=call('work');
  assert.deepEqual(readdirSync(owner),[]);const applied=applyFolder(draft.directory,state,owner,published.commit);
  assert.equal(applied.files,5);assert.equal(existsSync(join(owner,'.git')),false);
  assert.equal(readFileSync(join(owner,starterCheck),'utf8'),starterSeeds[starterCheck]);assert.ok(inspectProject(owner).checks.includes(starterCheck));
  assert.equal(spawnSync(process.execPath,['--test',starterCheck],{cwd:owner,encoding:'utf8'}).status,0);
  applyFolder(draft.directory,state,owner,published.commit,true);assert.equal(emptyProject(owner),true);
  writeFileSync('.desktop/verification/bootstrap-lifecycle.json',JSON.stringify({passed:true,owner,state,commit:published.commit,ownerGitCreated:false,appliedFiles:5,restoredEmpty:true,proposal:'imported',draftFile:draft.file,browserBehavior:'separate native test'},null,2));
});

test('Google starter binds generated content to trusted paths and frozen checks',()=>{
  const input={html:'<html>',css:'body{}',js:'alert(1)',readme:'demo'};
  const proposal=browserProposal(input);
  validateStarterProposal(proposal);
  assert.deepEqual(proposal.tasks[0].edits.map(e=>e.path),['index.html','styles.css','app.js','README.md']);
  assert.deepEqual(proposal.tasks[0].checks,[starterCheck]);
  for(const bad of [{...input,checks:[]},{...input,js:null},{...input,js:'x'.repeat(8193)},{...input,readme:' '}])
    assert.throws(()=>browserProposal(bad),/four non-empty|8 KiB limit/);
});
