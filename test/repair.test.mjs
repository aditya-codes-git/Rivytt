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
