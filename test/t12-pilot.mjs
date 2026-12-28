// Explicit, separately capped subscription benchmark. Never run from npm test.
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {channel} from 'node:diagnostics_channel';
import {randomUUID} from 'node:crypto';
import {reply} from '../src/planner/provider.ts';
import {generateGoogle} from '../src/antigravity.ts';
import supervise from '../desktop/core-supervisor.cjs';

if(process.env.RIVYTT_LIVE_PILOT!=='t12-matched')throw Error('Fresh T12 subscription approval required.');
for(const key of Object.keys(process.env))if(/API_?KEY|SECRET|TOKEN|PASSWORD|^CODEX_HOME$|^NODE_OPTIONS$/i.test(key))delete process.env[key];
const fixtures=[
 ['1900, 2000, 2023 and 2024','2000,2024'],
 ['1700, 2004, 2021 and 2028','2004,2028'],
 ['1800, 1996, 2100 and 2400','1996,2400'],
 ['1600, 1999, 2020 and 2200','1600,2020']
];
const profiles=Object.values(JSON.parse(readFileSync(join(process.env.APPDATA,'Rivytt','profiles.json'))));
const picks=[profiles.filter(p=>p.provider==='codex'&&p.credentials==='file').at(-1),profiles.find(p=>p.provider==='antigravity')];
if(!picks.every(Boolean))throw Error('Both Rivytt subscription profiles are required.');
const directory=mkdtempSync(join(tmpdir(),'rivytt-t12-live-')),rows=[];
const output=join(directory,'results.json');
console.log(output);
function save(){writeFileSync(output,JSON.stringify(rows,null,2));}
let current,start;
function timing(stage){
 if(current&&/^(auth-start|auth-ready|provider-start|provider-first-frame|provider-complete|response-validated|context-ready|worker-ready)$/.test(stage))
   current.stages[stage]??=Math.round(performance.now()-start);
}
channel('rivytt.timing').subscribe(({stage})=>timing(stage));
for(const profile of picks){
 const core=supervise(process.execPath,directory),google=profile.provider==='antigravity';
 try{
   let coreTurns=0;
   for(const [pair,[years,expected]] of fixtures.entries()){
     const modes=(pair%2===0)!==google?['direct','core']:['core','direct'];
     for(const mode of modes){
       const messages=[{role:'user',text:'Which Gregorian years are leap years among '+years+'? Reply only with comma-separated years.'}];
       const context={project:'Calendar',messages,historyPolicyKey:'legacy',sources:[],note:'',citationFormat:'Reference supplied source IDs with Markdown links such as [S1](rivytt-source:S1). Never invent source IDs or paths.'};
       const id=randomUUID(),name=profile.provider;
       current={provider:name,mode,pair,transport:'buffered',...(mode==='core'&&{core:coreTurns++?'warm':'cold'}),
         contextBytes:Buffer.byteLength(JSON.stringify(context)),stages:{},status:'reserved'};
       rows.push(current);save();start=performance.now();
       try{
         const result=mode==='direct'?(google?(await generateGoogle(context,null,profile.account,{launcher:profile.launcher})).value:
           await reply(context,profile,{launcher:profile.launcher})):
           await core.effect('t12-'+name,'chat',()=>core.execute({action:'chat',traceId:id,sessionId:'t12-'+name,name:'Calendar',
             messages,profile,native:false},{onProgress:event=>{if(event.stage)timing(event.stage);if(event.text)current.unexpectedLive=true;}}),id);
         current.status=result?.answer?.trim().replace(/[\s.]/g,'')===expected&&!current.unexpectedLive?'passed':'invalid-answer';
       }catch(error){
         current.status=/capacity|quota|rate.limit/i.test(error.message)?'capacity':/account|auth|login/i.test(error.message)?'auth':'failed';
       }
       current.totalMs=Math.round(performance.now()-start);save();
       console.log(name,mode,pair,current.status,current.totalMs);
       if(current.status!=='passed')process.exitCode=1;
       current=null;
       if(process.exitCode)break;
     }
     if(process.exitCode)break;
   }
 }finally{core.close();}
 if(process.exitCode)break;
}
