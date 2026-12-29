import {mkdirSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import supervise from '../desktop/core-supervisor.cjs';
const root=mkdtempSync(join(tmpdir(),'rv-phase1-index-'));
const core=supervise(process.execPath,root);
const repo=join(root,'fixture');
const measure=async input=>{
 const start=performance.now();
 const result=await core.execute(input);
 return [result,Math.round(performance.now()-start)];
};
try{
 const symbols=['refreshCatalogCache','sortLibraryTitles','calculateMedianScore','validateMeetingDate','scheduleWeeklyDigest','normalizeDeliveryAddress','exportAttendanceCsv','resizeProfileImage','syncOrderStatus','computeRewardPoints'];
 const queries=['Where is the catalog cache refreshed?','Sort library titles','Find median score calculation','How is a meeting date validated?','Weekly digest scheduling','Delivery address normalization','Export attendance CSV','Resizing the profile image','Sync order status','Compute reward points'];
 mkdirSync(repo);
 for(let i=0;i<100;i++)writeFileSync(join(repo,'mod'+i+'.ts'),'export function '+(symbols[i]||'placeholder'+i)+'(){}');
 const ranks=[],times=[];
 for(const [i,query] of queries.entries()){
   const [result,ms]=await measure({action:'context-suggest',repository:repo,query,recipient:{id:'a',generation:'a'}});
   times.push(ms);ranks.push(result.ranges.findIndex(r=>r.path==='mod'+i+'.ts')+1);
 }
 const large=join(root,'large');
 mkdirSync(large);
 for(let i=0;i<100;i++){
   const dir=join(large,'group-'+i);
   mkdirSync(dir);
   for(let j=0;j<100;j++)writeFileSync(join(dir,'source-'+j+'.cjs'),'module.exports = '+(i*100+j)+';\n');
 }
 execFileSync('git',['init','--quiet',large],{windowsHide:true});
 const samples=[];
 for(let i=0;i<20;i++){
   const [result,ms]=await measure({action:'context-index',repository:large,query:'group-50/source-12.cjs'});
   assert.equal(result.total,10000);assert.equal(result.matching,1);
   samples.push(ms);
 }
 const p95=a=>a.toSorted((a,b)=>a-b)[Math.ceil(a.length*.95)-1];
 console.log({ranks,queryP95:p95(times),samples,p95:p95(samples)});
 assert.ok(ranks.filter(n=>n>0&&n<=5).length>=9);
 assert.ok(p95(samples)<=1000);
}finally{
 const child=core.process;
 const done=child&&child.exitCode===null?new Promise(resolve=>child.once('exit',resolve)):Promise.resolve();
 core.close();
 await done;
 rmSync(root,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
