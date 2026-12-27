import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,symlinkSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {nodePlan,verifyRecipe} from '../desktop/node-recipe.mjs';
import {webSeeds} from '../desktop/node-web.mjs';
import {guidedScope} from '../desktop/project.mjs';
import {projectRepository,snapshotFolder} from '../desktop/folder.mjs';
import {parseScope,planningContext} from '../src/planner/draft.ts';
import {repair} from '../desktop/repair.mjs';
import Conversations from '../desktop/conversations.cjs';
import workspace from '../desktop/workspace.cjs';

const recipient={id:'test',generation:'one'},goal='Fix fare rounding';
const file='packages/site/fare.cjs',check='packages/site/fare.test.cjs',rates='packages/shared/rates.cjs';
function fixture(){
 const root=mkdtempSync(join(tmpdir(),'s2-fixture-')),repository=join(root,'project');
 const put=(path,text)=>writeFileSync(join(repository,path),typeof text==='string'?text:JSON.stringify(text));
 const manifest={name:'travel',version:'1.0.0',workspaces:['packages/*'],engines:{node:'>=22'}};
 const lock={lockfileVersion:3,packages:{'':{name:'travel',version:'1.0.0'}}};
 for(const name of ['site','shared']){
   const path='packages/'+name;
   mkdirSync(join(repository,path),{recursive:true});
   put(path+'/package.json',lock.packages[path]={name,version:'1.0.0'});
   lock.packages['node_modules/'+name]={resolved:path,link:true};
 }
 put('package.json',manifest);put('package-lock.json',lock);
 put(rates,'module.exports=0.25;');
 put(file,"const rate=require('../shared/rates.cjs');module.exports=n=>Math.floor(n*rate);");
 put(check,"require('node:test')('round half up',()=>require('node:assert/strict').equal(require('./fare.cjs')(10),3));");
 put('.env','PRIVATE_CANARY');put('unused.cjs','// PRIVATE_CANARY');
 return {repository,root,put,manifest,lock};
}
test('offline recipe limits the graph, rejects unapproved dependencies, runtime, scripts and stale metadata',()=>{
 const {repository,put,manifest,lock}=fixture();
 const discover=()=>nodePlan(repository,goal,recipient);
 const {recipe,selection}=discover();
 assert.deepEqual(selection.writePaths,[file]);assert.deepEqual(selection.readPaths,[rates]);
 assert.deepEqual(selection.checks,[check]);assert.equal(recipe.packages.length,3);
 assert.throws(()=>nodePlan(repository,goal,recipient,[rates]),/excluded/);
 for(const patch of [{scripts:{preinstall:'never run'}},{dependencies:{a:'1'}},{engines:{node:'>=25'}},{packageManager:'pnpm@9'}]){
  put('package.json',{...manifest,...patch});assert.throws(discover,/lifecycle|External|toolchain/);
 }
 put('package.json',manifest);
 put('package-lock.json',{...lock,packages:{...lock.packages,'node_modules/network':{resolved:'https://example.invalid/pkg'}}});
 assert.throws(discover,/Unapproved/);
 put('package-lock.json',lock);put(check,'//changed\n'+readFileSync(join(repository,check),'utf8'));
 assert.throws(()=>verifyRecipe({repository,goal,recipient,selection},recipe),/changed/);
});
test('junctions and a dirty Git owner cannot expand discovery',()=>{
 const {repository,root,put}=fixture();
 const outside=join(root,'other');mkdirSync(outside);writeFileSync(join(outside,'module.cjs'),'// PRIVATE_CANARY');
 symlinkSync(outside,join(repository,'alias'),'junction');put(file,"module.exports=require('../../alias/module.cjs')");
 assert.throws(()=>nodePlan(repository,goal,recipient),/missing|excluded/);
 const clean=fixture();
 const git=(...args)=>execFileSync('git',['-C',clean.repository,...args],{windowsHide:true,stdio:'pipe'});
 git('init','-q');git('add','package.json','package-lock.json','packages','unused.cjs');
 git('-c','user.name=Test','-c','user.email=fixture@example.invalid','commit','-qm','seed');
 clean.put(file,'// unsaved work');assert.throws(()=>nodePlan(clean.repository,goal,recipient),/clean/);
 assert.equal(readFileSync(join(clean.repository,file),'utf8'),'// unsaved work');
});
test('denied review stores no grant or messages and dispatches no provider',async()=>{
 const {repository,root}=fixture(),conversations=new Conversations(join(root,'history.json')),row=conversations.create(repository);
 let calls=0;
 const api=workspace({conversations,profiles:()=>({test:{account:'fixture'}}),confirm:async(_,detail)=>{
   assert.match(detail,/rates.cjs/);assert.match(detail,/No downloads/);return false;
 },operation:async m=>{
   assert.equal(m.action,'node-discovery');calls++;return nodePlan(repository,m.goal,m.recipient);
 }});
 await api({version:1,action:'send',id:row.id,profile:'test',mode:'node',text:goal,requestId:crypto.randomUUID()});
 assert.equal(calls,1);assert.equal(row.executionGrant,undefined);assert.equal(row.messages.length,0);
});
test('held-out fare workspace freezes dependency, checks independent rounding and preserves owner',{skip:process.env.RIVYTT_CHECK_DOCKER!=='1'},async()=>{
 const {root,repository}=fixture(),dir=join(root,'private');mkdirSync(dir);
 const {recipe,selection,grant}=nodePlan(repository,goal,recipient);
 const repo=projectRepository(snapshotFolder(repository,dir)),scope=parseScope(guidedScope(selection),repo);
 const message={repository,recipe,selection,executionGrant:grant,goal,recipient,profile:{provider:'codex'}};
 const result=await repair({message,repo,scope,context:planningContext(repo,goal,scope),progress:()=>{},signal:AbortSignal.timeout(60000),ask:async input=>{
   assert.ok(!JSON.stringify(input).includes('PRIVATE_CANARY'));
   assert.equal(input.sources.length,2);
   return {version:1,questions:[],tasks:[{id:'fare',goal,acceptance:['round half up'],checks:[check],readPaths:scope.readPaths,dependsOn:[],edits:[{path:file,after:repo.read(file).text.replace('floor','round')}]}]};
 }});
 assert.deepEqual(result.events.filter(e=>e.status).map(e=>e.status),['failed','exited','exited']);
 assert.match(readFileSync(join(repository,file),'utf8'),/floor/);
});
