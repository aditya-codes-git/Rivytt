// Isolated local soak. A preview run cannot satisfy the two-hour gate.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {cpus,release,totalmem,tmpdir} from 'node:os';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,writeFileSync,renameSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import supervise from '../desktop/core-supervisor.cjs';
import diagnostics from '../desktop/diagnostics.cjs';

const minutes=Number(process.argv[2]||120);
if(!Number.isFinite(minutes)||minutes<=0||minutes>480)throw Error('Choose a positive soak length up to 480 minutes.');
const full=minutes>=120,docker=process.env.RIVYTT_CHECK_DOCKER==='1',root=mkdtempSync(join(tmpdir(),'rivytt-t14-soak-'));
const large=join(root,'large'),small=join(root,'small'),home=join(root,'login-profiles','fixture');
for(const path of [large,small,home])mkdirSync(path,{recursive:true});
const file=join(root,'result.json'),inputFile=join(root,'offline-input');
const revision=spawnSync('git',['rev-parse','HEAD'],{encoding:'utf8',windowsHide:true}).stdout?.trim();
const artifact=join(small,'approved.txt'),approved='Approved output fixture v1.\n';
const sentinel='T14_SYNTHETIC_PRIVATE_c5d2554b';
writeFileSync(artifact,approved);
writeFileSync(join(small,'.env'),'TOKEN='+sentinel+'\n');
for(let folder=0;folder<100;folder++){
 const group=join(large,'group-'+folder);
 mkdirSync(group);
 for(let index=0;index<100;index++)writeFileSync(join(group,'source-'+index+'.cjs'),'module.exports = '+Number(folder*100+index)+';\n');
}
const git=spawnSync('git',['-c','init.defaultBranch=soak','init','--quiet',large],{windowsHide:true});
assert.equal(git.status,0);
const profile={provider:'codex',name:'Offline soak peer',credentials:'file',home,
 account:createHash('sha256').update('fixture@example.invalid').digest('hex'),
 launcher:{executable:process.execPath,args:[resolve('test/p03-provider.mjs'),inputFile,'--t13','--hold-revocation']}};
const budgets={controlP95Ms:100,largeDiscoveryMs:1000,retainedCoreGrowthBytes:64*1024*1024};
const sourceFiles=['desktop/core.mjs','desktop/core-supervisor.cjs','desktop/core-operations.cjs','desktop/check-leases.mjs','desktop/isolated-check.mjs','desktop/context.mjs','desktop/operation.mjs'];
const sourceDigest=createHash('sha256').update(sourceFiles.map(path=>readFileSync(path)).join('\n')).digest('hex');
const counters={calls:0,interrupted:0,duplicateEffects:0,lostEdits:0,orphanLeases:0,leakedSecrets:0,coreCrashes:0,recoveredLeases:0};
const evidence={status:'baseline',full,minutes,docker,revision,sourceDigest,machine:{node:process.version,os:release(),
 cpu:cpus()[0].model,cores:cpus().length,memoryBytes:totalmem()},dataset:{projects:2,largeFiles:10000},budgets,counters,samples:[]};
function save(){writeFileSync(file+'.tmp',JSON.stringify(evidence,null,2));renameSync(file+'.tmp',file);}
const p95=values=>values.length?[...values].sort((a,b)=>a-b)[Math.ceil(values.length*.95)-1]:null;
let core=supervise(process.execPath,root);
const start=performance.now();
function args(text){return {action:'chat',traceId:randomUUID(),name:'Synthetic task',
 messages:[{role:'user',text}],profile,native:false,repository:small};}
function calls(){return existsSync(inputFile+'.calls')?readFileSync(inputFile+'.calls','utf8').split('\n').filter(Boolean).length:0;}
async function timed(run){const before=performance.now();await run();return Math.round(performance.now()-before);}
async function ready(){
 const end=Date.now()+10000;
 for(;;){
   try{await core.inspect('fixture');return;}
   catch(error){if(Date.now()>=end)throw error;await delay(150);}
 }
}
function memory(){
 if(process.platform!=='win32')return null;
 const pid=core.process?.pid;
 if(!pid)return null;
 const result=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command','(Get-Process -Id '+pid+').WorkingSet64'],{encoding:'utf8',windowsHide:true,timeout:4000});
 const bytes=Number(result.stdout?.trim());return result.status===0&&bytes>0?bytes:null;
}
async function checkLocal(){
 const index=await core.execute({action:'context-index',repository:large,query:'group-50/source-12.cjs'},{signal:AbortSignal.timeout(15000)});
 assert.equal(index.total,10000);assert.equal(index.matching,1);
}
async function warmDiscovery(){
 const index=await core.execute({action:'context-index',repository:small},{signal:AbortSignal.timeout(10000)});
 assert.equal(index.total,1);
}
const log=diagnostics(root);
save();console.log(file);
try{
 await ready();
 const coldDiscoveryMs=await timed(checkLocal);
 const control=[];
 for(let i=0;i<24;i++)control.push(await timed(()=>core.inspect('fixture')));
 evidence.baseline={controlP95Ms:p95(control),coldDiscoveryMs,largeDiscoveryMs:await timed(checkLocal),coreBytes:memory()};
 assert.ok(evidence.baseline.coreBytes,'Core working set unavailable.');
 evidence.status='running';evidence.startedAt=new Date().toISOString();save();
 const deadline=performance.now()+minutes*60000;
 for(let cycle=0;cycle===0||performance.now()<deadline;cycle++){
   const tick=performance.now(),stop=new AbortController(),message=args('Explain isolated fixture recovery.');
   let sampledProvider;
   const started=new Promise(resolve=>{sampledProvider=resolve;});
   const slow=cycle%6===3,crash=cycle%12===9;
   const receiptDir=join(root,'check-leases');
   let ownLease;
   if(crash&&docker){
     await core.execute({action:'term-open',task:'other-project',files:[{path:'lease.txt',text:'Private soak fixture'}]});
     const files=readdirSync(receiptDir).filter(name=>name.endsWith('.lease'));
     assert.equal(files.length,1);ownLease=join(receiptDir,files[0]);
   }
   if(slow)message.messages[0].text='Hold while revoking the synthetic turn.';
   const dispatch=core.effect('fixture','chat',()=>core.execute(message,{signal:stop.signal,onProgress:e=>{if(e.stage==='provider-start')sampledProvider(true);}}),message.traceId);
   const outcome=dispatch.then(()=>true,()=>false);
   const controls=[];
   const discovery=cycle%4===0?timed(checkLocal):Promise.resolve(null);
   for(let i=0;i<8;i++)controls.push(await timed(()=>core.inspect('other-project')));
   if(slow){
     await Promise.race([started,delay(12000).then(()=>{throw Error('Fixture provider did not start');})]);
     if(crash){core.process.kill();counters.coreCrashes++;}
     else stop.abort();
     assert.equal(await outcome,false);counters.interrupted++;
     await ready();
     if(crash)await warmDiscovery();
     assert.equal((await core.inspect('fixture')).filter(row=>row.action==='chat').length>0,true);
     if(ownLease){
       const until=Date.now()+12000;
       while(existsSync(ownLease)&&Date.now()<until)await delay(200);
       if(!existsSync(ownLease))counters.recoveredLeases++;
     }
   }else assert.equal(await outcome,true);
   const one=await discovery;
   const before=calls();
   let redispatched=false;
   await assert.rejects(core.effect('fixture','chat',()=>{redispatched=true;throw Error('Duplicate fixture dispatch');},message.traceId));
   if(redispatched||calls()!==before)counters.duplicateEffects++;
   if(readFileSync(artifact,'utf8')!==approved)counters.lostEdits++;
   if(existsSync(receiptDir)&&readdirSync(receiptDir,{withFileTypes:true}).some(entry=>entry.name.endsWith('.lease')))counters.orphanLeases++;
   log.renderer({kind:'error',type:'Error',fingerprint:'b4ba1c1e',message:sentinel});
   if([JSON.stringify(log.summary()),readFileSync(join(root,'desktop-lifecycle.jsonl'),'utf8'),readFileSync(inputFile,'utf8')].some(text=>text.includes(sentinel)))counters.leakedSecrets++;
   counters.calls++;
   evidence.samples.push({cycle,elapsedMs:Math.round(performance.now()-start),controls,discoveryMs:one,coreBytes:memory(),interrupted:slow});
   save();
   const remaining=deadline-performance.now();
   if(remaining>0)await delay(Math.min(remaining,Math.max(0,30000-(performance.now()-tick))));
 }
 const samples=evidence.samples;
 evidence.summary={controlP95Ms:p95(samples.flatMap(s=>s.controls)),largeP95Ms:p95(samples.flatMap(s=>s.discoveryMs===null?[]:[s.discoveryMs])),
   peakCoreGrowthBytes:Math.max(0,...samples.map(s=>s.coreBytes-evidence.baseline.coreBytes)),elapsedMs:Math.round(performance.now()-start)};
 assert.ok(evidence.summary.controlP95Ms<budgets.controlP95Ms,'Interaction proxy exceeded budget.');
 assert.ok(evidence.summary.largeP95Ms!==null&&evidence.summary.largeP95Ms<budgets.largeDiscoveryMs,'Large repository discovery exceeded budget.');
 assert.ok(evidence.summary.peakCoreGrowthBytes<budgets.retainedCoreGrowthBytes,'Core memory growth exceeded budget.');
 for(const key of ['duplicateEffects','lostEdits','orphanLeases','leakedSecrets'])assert.equal(counters[key],0,key);
 if(full){
   assert.ok(samples.every(sample=>Number.isSafeInteger(sample.coreBytes)&&sample.coreBytes>0),'Missing working set samples.');
   assert.ok(docker&&counters.recoveredLeases>0&&counters.coreCrashes>0&&counters.interrupted>1,'Full soak must exercise crash recovery and private leases.');
   assert.ok(evidence.samples.length>=100,'Insufficient soak observations.');
 }
 evidence.status=full?'passed':'preview-passed';
}catch(error){evidence.status='failed';evidence.error=error.name+': '+error.message;process.exitCode=1;}
finally{evidence.finishedAt=new Date().toISOString();save();core.close();console.log(JSON.stringify({status:evidence.status,summary:evidence.summary,error:evidence.error}));}
