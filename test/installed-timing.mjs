import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

// Accept only installed smoke results. Export timing deltas, never conversation content.
const results=[];
for(const dir of process.argv.slice(2)){
 const fixture=JSON.parse(readFileSync(join(dir,'result.json'),'utf8'));
 assert.ok(fixture.packaged&&fixture.passed&&fixture.realAccountsUsed===false);
 const pairs=[['send','acknowledged-frame',100],['partial-received','partial-response-frame',100],
   ['stop-requested','stop-confirmed',250],['response-received','response-frame',null]];
 const groups=Map.groupBy(fixture.timings,row=>row.requestId);
 assert.equal(groups.size,fixture.userTurns);
 for(const [from,to,target] of pairs){
   const samples=[];
   for(const group of groups.values()){
     const at=name=>group.find(r=>r.stage===name)?.ms;
     const first=from==='send'?0:at(from),last=at(to);
     if(first===undefined&&last===undefined)continue;
     assert.ok(Number.isFinite(first)&&Number.isFinite(last)&&last>=first,to+' missing or reversed');
     samples.push(Math.round((last-first)*100)/100);
   }
   assert.ok(samples.length>0,to+' missing');
   results.push({scale:dir.match(/scale-(\d+)-/)?.[1],to,samples,max:Math.max(...samples),target});
 }
}
assert.ok(results.length>0);
console.log(JSON.stringify(results,null,2));
if(results.some(r=>r.target!==null&&r.max>=r.target))process.exitCode=1;
