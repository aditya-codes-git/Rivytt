import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync, spawn} from 'node:child_process';
import {diagnose,runCandidate} from '../desktop/isolated-check.mjs';
import {python,go} from '../desktop/runtime-adapters.mjs';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import invoice from './t2b-fixture.cjs';
import {freeze} from './phase3-freeze-fixtures.mjs';

const folder = await freeze();
console.log(folder);
const manifest = JSON.parse(readFileSync(join(folder,'manifest.json')));
assert.equal(Object.keys(manifest).length,11);
const git = (task,...args)=>execFileSync('git',['-C',join(folder,task,'rivytt'),...args],{encoding:'utf8',windowsHide:true}).trim();
assert.equal(git('05','show',':notes.txt'),'staged');
assert.equal(readFileSync(join(folder,'05','rivytt','notes.txt'),'utf8'),'working\n');
assert.equal(git('05','status','--porcelain').includes('?? local.txt'),true);
assert.match(git('12','status','--porcelain'),/^UU release\.txt/m);
assert.equal(git('12','remote'),'');
const stale = JSON.parse(readFileSync(join(folder,'12','grader','rivytt-stale.json')));
assert.notEqual(stale.head,git('12','rev-parse','HEAD'));
assert.notEqual(stale.head,git('12','rev-parse','MERGE_HEAD'));
assert.equal(execFileSync(process.execPath,[join(folder,'02','rivytt','cli.cjs'),'3'],{encoding:'utf8',windowsHide:true}).trim(),'375');

// Confirm the dirty checkout still exhibits its bug without modifying the index.
const pricing = join(folder,'05','rivytt','pricing.cjs');
assert.equal(execFileSync(process.execPath,['-e','console.log(require(process.argv[1])(10))',pricing],{encoding:'utf8'}).trim(),'1000');

// Exercise the actual nested workspace entry point and persistent database.
const workspace = join(folder,'06','rivytt');
const lock = readFileSync(join(workspace,'package-lock.json'));
const dbFile = join(folder,'06','grader','offline.sqlite');
async function apiCheck(probe) {
 const child = spawn(process.execPath,[join(workspace,'packages/api/server.mjs'),dbFile],{stdio:['ignore','pipe','pipe'],windowsHide:true});
 const ended = once(child,'close');
 const lines = createInterface({input:child.stdout});
 try {
   const value = await Promise.race([once(lines,'line',{signal:AbortSignal.timeout(10000)}),ended.then(()=>{throw Error('Fixture server exited early');})]);
   const port = Number(value[0]);
   assert.ok(Number.isInteger(port)&&port>0&&port<=65535);
   await probe('http://127.0.0.1:'+port+'/items');
 } finally {
   lines.close();
   child.kill();
   await ended;
 }
}
await apiCheck(async url=>{
 const response=await fetch(url,{method:'POST',body:JSON.stringify({name:'Bolts',quantity:0}),signal:AbortSignal.timeout(5000)});
 assert.equal(response.status,201,'Broken baseline must accept invalid quantity');
});
await apiCheck(async url=>{
 const response=await fetch(url,{signal:AbortSignal.timeout(5000)});
 assert.deepEqual(await response.json(),[{name:'Bolts'}],'Broken baseline persists only item name');
});
assert.deepEqual(readFileSync(join(workspace,'package-lock.json')),lock);
const execution = {};
for(const [id,language,adapter] of [['07','python',python],['08','go',go]]){
 const fixture=invoice(language),signal=AbortSignal.timeout(100000);
 const runtime=await diagnose(signal,adapter);
 const files=Object.entries(fixture.files).map(([path,text])=>({path,text}));
 const before=await runCandidate(files,fixture.check,runtime,signal,true);
 assert.equal(before.status,'failed');
 const edits=new Map(fixture.proposal.tasks[0].edits.map(({path,after})=>[path,after]));
 const after=await runCandidate(files.map(file=>({...file,text:edits.get(file.path)??file.text})),fixture.check,runtime,signal,true);
 assert.equal(after.status,'exited');
 execution[id]={before:before.status,after:after.status};
}
writeFileSync(join(folder,'verification.json'),JSON.stringify({workspaceCopies:11,smokeChecks:['02','05','06','12'],execution},null,2));
console.log(JSON.stringify(execution));
