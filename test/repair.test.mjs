import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {repair} from '../desktop/repair.mjs';
import {projectRepository,snapshotFolder} from '../desktop/folder.mjs';
import {executionContextGrant,guidedScope} from '../desktop/project.mjs';
import {parseScope,planningContext} from '../src/planner/draft.ts';

const check='date.test.cjs',path='date.cjs';
const owner='module.exports = year => false;\n';
const tests="require('node:test')('leap year',()=>{const assert=require('node:assert/strict'),leap=require('./date.cjs');assert.equal(leap(2024),true);assert.equal(leap(1900),false);assert.equal(leap(2000),true);});\n";
const wrong='module.exports = year => year % 4 === 0;\n';
const right='module.exports = year => year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);\n';
function fixture(){
 const root=mkdtempSync(join(tmpdir(),'rivytt-date-')),repository=join(root,'owner'),dir=join(root,'private');
 mkdirSync(repository);mkdirSync(dir);
 writeFileSync(join(repository,path),owner);writeFileSync(join(repository,check),tests);
 const selection={readPaths:[],writePaths:[path],newPaths:[],checks:[check],allowDelete:false};
 const recipient={id:'fixture',generation:'one'};
 const executionGrant=executionContextGrant(repository,selection,recipient);
 const repo=projectRepository(snapshotFolder(repository,dir)),scope=parseScope({...guidedScope(selection),quality:{requirements:['Correct leap years'],contractChecks:[check],frozenPaths:[],maxRepairs:2}},repo);
 const message={goal:'Fix leap year validation',repository,selection,recipient,executionGrant,profile:{provider:'codex'}};
 const context=planningContext(repo,message.goal,scope);
 return {dir,repo,scope,message,context,signal:AbortSignal.timeout(150000),progress:()=>{}};
}
function proposal(after){return {version:1,questions:[],tasks:[{id:'dates',goal:'Fix dates',acceptance:['Leap centuries'],dependsOn:[],readPaths:[path],checks:[check],edits:[{path,after}]}]};}
test('Docker date repair: wrong candidate, held-out boundary, fresh run, unchanged owner and repeated failure',{skip:process.env.RIVYTT_CHECK_DOCKER!=='1'},async()=>{
 const f=fixture(),requests=[];
 const result=await repair({...f,ask:async input=>{requests.push(input);return proposal(requests.length===1?wrong:right);}});
 assert.equal(requests.length,2);
 assert.equal(JSON.stringify(requests).includes('1900'),false);
 const checks=result.events.filter(e=>e.status);
 assert.deepEqual(checks.map(e=>e.status),['failed','failed','exited','exited']);
 assert.equal(new Set(checks.map(e=>e.candidate)).size,3);
 assert.equal(new Set(checks.map(e=>e.checkHash)).size,1);
 assert.equal(readFileSync(join(f.message.repository,path),'utf8'),owner);
 assert.equal(readFileSync(join(f.message.repository,check),'utf8'),tests);
 await assert.rejects(repair({...f,ask:async()=>proposal(wrong)}),/No progress/);
});

import {submitGit} from '../src/git/cli.ts';
import {applyFolder} from '../desktop/folder.mjs';
import {spawnSync} from 'node:child_process';
test('repair delivery: freeze evidence, review, publish privately, fence owner conflicts and restore',{skip:process.env.RIVYTT_CHECK_DOCKER!=='1',timeout:210000},async()=>{
 const f=fixture(),{repository}=f.message;
 const {draft}=await repair({...f,ask:async()=>proposal(right)});
 const state=join(f.dir,'run');
 submitGit(state,draft.repository,draft.plan,draft);
 function call(action,args=[],code=0){
   const r=spawnSync(process.execPath,['src/cli.ts','git',action,'--state',state,...args],{encoding:'utf8',timeout:80000,windowsHide:true});
   assert.equal(r.status,code,r.stderr||r.stdout);return JSON.parse(r.stdout);
 }
 assert.equal(call('work',[],3).state,'review_required');
 const packet=call('review',['--task','dates']),file=join(f.dir,'receipt.json');
 assert.match(packet.diff,/year % 400/);
 writeFileSync(file,JSON.stringify({task:'dates',commit:packet.commit,packetHash:packet.packetHash,reviewer:'Fixture regression',verdict:'approved',notes:'Independent fixture checks Gregorian century rules and reads the exact diff.'}));
 call('review',['--task','dates','--receipt',file]);
 const gate=call('work',[],3);assert.equal(gate.state,'approval_required');
 call('approve',['--commit',gate.commit]);const published=call('work');
 assert.equal(readFileSync(join(repository,path),'utf8'),owner);
 writeFileSync(join(repository,path),'concurrent owner edit');
 assert.throws(()=>applyFolder(f.dir,state,repository,published.commit));
 assert.equal(readFileSync(join(repository,path),'utf8'),'concurrent owner edit');
 writeFileSync(join(repository,path),owner);
 applyFolder(f.dir,state,repository,published.commit);
 assert.equal(readFileSync(join(repository,path),'utf8'),right);
 applyFolder(f.dir,state,repository,published.commit,true);
 assert.equal(readFileSync(join(repository,path),'utf8'),owner);
});

test('repair budget stops three distinct failures and rejects an intervening edit',{skip:process.env.RIVYTT_CHECK_DOCKER!=='1'},async()=>{
 const f=fixture();let calls=0;
 await assert.rejects(repair({...f,ask:async()=>proposal("throw Error('attempt "+(++calls)+"');\n")}),/budget exhausted/);
 assert.equal(calls,3);
 await assert.rejects(repair({...f,ask:async()=>{
   writeFileSync(join(f.message.repository,path),'concurrent change');
   return proposal(right);
 }}),/changed/);
 assert.equal(readFileSync(join(f.message.repository,path),'utf8'),'concurrent change');
});

for(const [name,version,needle,broken,fn,input,expected] of [
 ['ccount','2.0.1','count++','count+=2','ccount','abcabca',2],
 ['longest-streak','3.1.0','max = count','max = count + 1','longestStreak','abababcab',3]
]){
 test('local package regression with independent cases: '+name,{skip:process.env.RIVYTT_CHECK_DOCKER!=='1'},async()=>{
  const source=join('node_modules',name),manifest=JSON.parse(readFileSync(join(source,'package.json')));
  assert.equal(manifest.version,version);assert.equal(manifest.license,'MIT');
  const original=readFileSync(join(source,'index.js'),'utf8'),seeded=original.replace(needle,broken);
  assert.notEqual(original,seeded);
  const repository=mkdtempSync(join(tmpdir(),'rivytt-package-'));
  const file='index.mjs',testFile='behavior.test.mjs';
  writeFileSync(join(repository,file),seeded);
  writeFileSync(join(repository,'license'),readFileSync(join(source,'license')));
  writeFileSync(join(repository,testFile),[
    "import {"+fn+" as inspect} from './index.mjs';import assert from 'node:assert/strict';",
    "assert.equal(inspect('"+input+"','ab'),"+expected+");",
    "assert.equal(inspect('none','abc'),0);assert.equal(inspect('ααα','α'),3);",
    "assert.throws(()=>inspect('x',null),TypeError);",
    "for(let n=1;n<=31;n++)assert.equal(inspect('xy'.repeat(n),'xy'),n);"
  ].join('\n'));
  const selection={readPaths:[],writePaths:[file],newPaths:[],checks:[testFile],allowDelete:false},recipient={id:'local',generation:'one'};
  const repo=projectRepository(repository),scope=parseScope(guidedScope(selection),repo);
  const message={repository,selection,recipient,executionGrant:executionContextGrant(repository,selection,recipient),profile:{provider:'codex'},goal:'Restore matching behavior'};
  const {events}=await repair({message,repo,scope,context:planningContext(repo,message.goal,scope),progress:()=>{},signal:AbortSignal.timeout(45000),ask:async ctx=>{
    assert.ok(!JSON.stringify(ctx).includes(input));
    const response=proposal(original);
    Object.assign(response.tasks[0],{readPaths:[file],checks:[testFile],edits:[{path:file,after:original}]});
    return response;
  }});
  assert.deepEqual(events.filter(e=>e.status).map(e=>e.status),['failed','exited','exited']);
  assert.equal(readFileSync(join(repository,file),'utf8'),seeded);
 });
}

test('scope question stops before widening, approved repair uses dependency and new module',{skip:process.env.RIVYTT_CHECK_DOCKER!=='1'},async()=>{
 const f=fixture(),{repository,recipient}=f.message;
 writeFileSync(join(repository,'calendar.cjs'),'module.exports = 1;');
 writeFileSync(join(repository,'factor.cjs'),'module.exports = 4;');
 const selection={...f.message.selection,readPaths:['factor.cjs'],writePaths:['date.cjs','calendar.cjs'],newPaths:['helper.cjs']};
 const dir=join(f.dir,'expanded');mkdirSync(dir);
 const repo=projectRepository(snapshotFolder(repository,dir)),scope=parseScope(guidedScope(selection),repo);
 const args={...f,scope,repo,context:planningContext(repo,'Fix leap years',scope),message:{...f.message,selection,executionGrant:executionContextGrant(repository,selection,recipient)}};
 const paused=await repair({...args,ask:async()=>({version:1,tasks:[],questions:['May I edit calendar.cjs?']})});
 assert.equal(paused.draft.plan,null);
 const result=await repair({...args,ask:async()=>({version:1,questions:[],tasks:[{id:'calendar',goal:'Fix dates',acceptance:['calendar passes'],dependsOn:[],checks:[check],readPaths:scope.readPaths,edits:[
  {path,after:"module.exports=require('./calendar.cjs')"},
  {path:'calendar.cjs',after:"module.exports=require('./helper.cjs')"},
  {path:'helper.cjs',after:"module.exports=y=>y%require('./factor.cjs')===0&&(y%100!==0||y%400===0)"}
 ]}]})});
 assert.equal(result.events.at(-1).stage,'Fresh check');
 assert.equal(readFileSync(join(repository,path),'utf8'),owner);
 assert.throws(()=>readFileSync(join(repository,'helper.cjs')));
});

test('two package repair checks approved imports without executing lifecycle scripts',{skip:process.env.RIVYTT_CHECK_DOCKER!=='1'},async()=>{
 const f=fixture(),{repository,recipient}=f.message;
 const file='packages/site/label.cjs',dep='packages/common/value.cjs',spec='packages/site/label.test.cjs';
 for(const name of ['site','common']){
   const root=join(repository,'packages',name);
   mkdirSync(root,{recursive:true});
   writeFileSync(join(root,'package.json'),JSON.stringify({name,scripts:{test:'node --test',postinstall:'exit 1'}}));
 }
 const before="module.exports='wrong'";
 writeFileSync(join(repository,file),before);
 writeFileSync(join(repository,dep),"module.exports='Ready'");
 writeFileSync(join(repository,spec),"require('node:assert/strict').equal(require('./label.cjs'),'Ready!')");
 const selection={...f.message.selection,readPaths:[dep],writePaths:[file],checks:[spec]};
 const dir=join(f.dir,'packages');mkdirSync(dir);
 const repo=projectRepository(snapshotFolder(repository,dir)),scope=parseScope(guidedScope(selection),repo);
 const goal='Use shared value in label';
 const result=await repair({...f,scope,repo,context:planningContext(repo,goal,scope),
   message:{...f.message,goal,selection,executionGrant:executionContextGrant(repository,selection,recipient)},
   ask:async()=>({version:1,questions:[],tasks:[{id:'label',goal,acceptance:['label matches'],dependsOn:[],checks:[spec],readPaths:scope.readPaths,
    edits:[{path:file,after:"module.exports=require('../common/value.cjs')+'!'"}]}]})});
 assert.equal(result.events.at(-1).stage,'Fresh check');
 assert.equal(readFileSync(join(repository,file),'utf8'),before);
});
