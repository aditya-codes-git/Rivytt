import {fork} from 'node:child_process';
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {channel} from 'node:diagnostics_channel';
import {createHash} from 'node:crypto';
import {reply} from '../src/planner/provider.ts';
import {generateGoogle} from '../src/antigravity.ts';
import {executionContextGrant} from '../desktop/project.mjs';

import supervise from '../desktop/core-supervisor.cjs';
import {CodexSessionHost} from '../src/planner/session-host.ts';
const sessionPilot=process.env.RIVYTT_LIVE_PILOT==='s7-sessions';
const matched=sessionPilot||process.env.RIVYTT_LIVE_PILOT==='r5-matched';
const corePilot=matched||process.env.RIVYTT_LIVE_PILOT==='core-calendar';
if(!corePilot&&process.env.RIVYTT_LIVE_PILOT!=='paired-calendar')throw Error('Explicit subscription pilot approval required');
const profiles=Object.entries(JSON.parse(readFileSync(join(process.env.APPDATA,'Rivytt','profiles.json'))));
const codex=profiles.filter(([,p])=>p.provider==='codex'&&p.credentials==='file').at(-1);
const google=profiles.find(([,p])=>p.provider==='antigravity');
if(!codex||!google)throw Error('Connect both subscriptions');
const root=mkdtempSync(resolve('.desktop/paired-')),rows=[];
console.log(root);
let sample,start;
function timing(stage){if(sample&&typeof stage==='string'&&/^(auth-|provider-|response-|context-|worker-)/.test(stage))sample.events.push([stage,Math.round(performance.now()-start)]);}
channel('rivytt.timing').subscribe(({stage})=>timing(stage));
function run(message){
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/API_?KEY|SECRET|TOKEN|PASSWORD|CODEX_HOME|NODE_OPTIONS/i.test(k)));
 return new Promise((resolveResult,reject)=>{
   const worker=fork(resolve('desktop/operation.mjs'),[],{env,windowsHide:true,stdio:['ignore','ignore','ignore','ipc']});
   worker.on('message',m=>{
     if(m.timing)return timing(m.timing);
     if(m.repair){if(m.repair.status==='exited')sample.checks++;return;}
     if(m.error)reject(Error(m.error));else resolveResult(m.result);
   });
   worker.once('error',reject);worker.once('exit',()=>reject(Error('worker exited')));
   worker.send({...message,timingEnabled:true});
 });
}
async function record(provider,mode,work){
 sample={provider,mode,at:new Date().toISOString(),events:[],checks:0};start=performance.now();
 try{sample.passed=await work();}
 catch(e){sample.passed=false;sample.failure=/quota|capacity/i.test(e.message)?'capacity':/login|account|auth/i.test(e.message)?'auth':/timeout|deadline/i.test(e.message)?'timeout':'operation';}
 sample.ms=Math.round(performance.now()-start);rows.push(sample);
 writeFileSync(join(root,'results.json'),JSON.stringify(rows,null,2));
 console.log(provider,mode,sample.passed,sample.failure||'',sample.ms);
 return sample.passed;
}
const messages=[{role:'user',text:'Gregorian leap years among 1900, 2000, 2023 and 2024? Reply only with comma separated years.'}];
const context={project:'Calendar',messages,historyPolicyKey:'legacy',sources:[],note:'',citationFormat:'Reference supplied source IDs with Markdown links such as [S1](rivytt-source:S1). Never invent source IDs or paths.'};
for(const [,profile] of [codex,google]){
 if(rows.some(row=>row.failure==='capacity'))break;
 const g=profile.provider==='antigravity';
 const shared=matched?supervise(process.execPath,root):null;
 const direct=sessionPilot&&!g?new CodexSessionHost(profile,profile.launcher):null;
 const order=sessionPilot?(g?['adapter','core','core','adapter','adapter','core']:['core','adapter','adapter','core','core','adapter']):matched?(g?['adapter','core','core','adapter']:['core','adapter','adapter','core']):corePilot?(g?['adapter','core']:['core','adapter']):(g?['worker','adapter']:['adapter','worker']);
 try{
 for(const [index,mode] of order.entries()){
  const second=matched&&index>=2;
  if(matched)messages[0].text='Which Gregorian years are leap years among '+(second?'1800, 1996, 2100 and 2400':'1700, 2004, 2021 and 2028')+'? Reply only with comma separated years.';
  if(sessionPilot&&index>=4)messages[0].text='Which Gregorian years are leap years among 1600, 1999, 2020 and 2200? Reply only with comma separated years.';
  const expected=sessionPilot&&index>=4?/^1600,\s*2020\.?$/:second?/^1996,\s*2400\.?$/:matched?/^2004,\s*2028\.?$/:/^2000,\s*2024\.?$/;
  const ok=await record(profile.provider,mode,async()=>{
   if(mode==='core'){
     const core=shared||supervise(process.execPath,root);
     try{
       const result=await core.effect('calendar','chat',()=>core.execute({action:'chat',name:'Calendar',messages,profile,...(sessionPilot?{sessionId:'calendar',traceId:crypto.randomUUID(),native:true}:{})},{onProgress:m=>{
         if(m.stage)timing(m.stage);
         if(m.text&&sample.firstUsable===undefined)sample.firstUsable=Math.round(performance.now()-start);
       }}),profile.provider+'-'+index);
       if(result.session)sample.continuity=result.session.continuity;
       return expected.test(result.answer.trim());
     }finally{if(!shared)core.close();}
   }
   if(sessionPilot){
     const result=g?(await generateGoogle(context,null,profile.account,{launcher:profile.launcher})).value:
       await direct.reply(context,{signal:AbortSignal.timeout(120000),update:text=>{if(text&&sample.firstUsable===undefined)sample.firstUsable=Math.round(performance.now()-start);}});
     if(result.session)sample.continuity=result.session.continuity;
     return expected.test(result.answer.trim());
   }
   const result=mode==='worker'?await run({action:'chat',name:'Calendar',messages,profile})
    :g?(await generateGoogle({...context,instruction:'Discuss the latest user request. The answer field must contain your answer text, not an embedded JSON object.'},
     {type:'object',properties:{answer:{type:'string'}},required:['answer'],additionalProperties:false},profile.account,{launcher:profile.launcher})).value
    :await reply(context,profile,{launcher:profile.launcher});
   return expected.test(result.answer.trim());
  });
  if(!ok)break;
 }
 }finally{await direct?.close();shared?.close();}
}
if(!corePilot&&rows.length===4&&rows.every(r=>r.passed)){
 const [id,profile]=codex,partner=google[1],repository=join(root,'calendar');
 mkdirSync(repository);
 const selection={readPaths:[],writePaths:['label.cjs','parser.cjs'],checks:['label.test.cjs','parser.test.cjs'],newPaths:[],allowDelete:false};
 for(const [i,path] of selection.writePaths.entries()){
   writeFileSync(join(repository,path),'module.exports = 0;\n');
   writeFileSync(join(repository,selection.checks[i]),"require('node:test')('value',()=>require('node:assert/strict').equal(require('./"+path+"'),"+(i+2)+"));\n");
 }
 const recipient={id,generation:createHash('sha256').update(JSON.stringify({provider:profile.provider,account:profile.account,home:profile.home,credentials:profile.credentials,launcher:profile.launcher})).digest('hex')};
 const executionGrant=executionContextGrant(repository,selection,recipient);
 await record('both','split',async()=>{
   const result=await run({action:'draft',profile,partner,repository,projects:root,recipient,selection,executionGrant,
    goal:'Change label.cjs to export the number 2. Use label.test.cjs.\nChange parser.cjs to export the number 3. Use parser.test.cjs.'});
   return result?.plan?.tasks.length===2&&sample.checks===2&&selection.writePaths.every(p=>readFileSync(join(repository,p),'utf8')==='module.exports = 0;\n');
 });
}
if(rows.length!==(sessionPilot?12:matched?8:corePilot?4:5)||rows.some(r=>!r.passed))process.exitCode=1;
