import {mkdtempSync,mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import supervise from '../desktop/core-supervisor.cjs';
import workspace from '../desktop/workspace.cjs';
import Conversations from '../desktop/conversations.cjs';
import {seed,goal,correction} from './phase1-fixture.mjs';

const provider=process.argv[2];
if(process.env.RIVYTT_PHASE1_LIVE!=='checkout' || !['codex','antigravity'].includes(provider))throw Error('Fresh consent required');
for(const key of ['OPENAI_API_KEY','GEMINI_API_KEY','GOOGLE_API_KEY'])delete process.env[key];
const accounts=Object.entries(JSON.parse(readFileSync(join(process.env.APPDATA,'Rivytt','profiles.json'))));
const [pin,profile]=accounts.filter(([,p])=>p.provider===provider&&(provider!=='codex'||p.credentials==='file')).at(-1);
const direct=process.argv[3]==='direct';
const resume=direct?undefined:process.argv[3];
if(resume&&!/^rv-phase1-live-[a-zA-Z0-9]{6}$/.test(resume))throw Error('Invalid fixture');
const dir=resume?join(tmpdir(),resume):mkdtempSync(join(tmpdir(),'rv-phase1-live-')),project=join(dir,'checkout');
if(!resume)mkdirSync(project);
const unchanged=resume?()=>{}:seed(project);
const conversations=new Conversations(join(dir,'history.json')),row=resume?conversations.rows[0]:conversations.create(project);
if(resume)assert.ok(row.project===project&&row.turn.profile===pin&&row.messages.length===3&&row.messages[0].text===goal&&row.messages[2].text===correction);
const core=supervise(process.execPath,dir);
let steering;
const api=workspace({conversations,core,profiles:()=>({[pin]:profile}),projects:join(dir,'projects'),
  operation:(message,options)=>core.execute(direct?{...message,providerLimit:1}:message,options),
  approveGoal:async(_,details)=>{
    assert.match(details,/checkout.cjs/);
    return 'once';
  },onChange:()=>{
    if(!direct&&!steering&&row.turn?.stage.startsWith('Request 1 of')){
      steering=call('steer',{turnId:row.turn.id,text:correction}).then(()=>true,()=>false);
    }
  }});
const call=(action,data)=>api({action,version:1,id:row.id,requestId:randomUUID(),...data});
try{
 const result=resume?{}:await call('goal-submit',{text:direct?goal+' '+correction:goal,pin});
 unchanged();
 const [entry]=await api({action:'goal-history',version:1,id:row.id});
 const checks=entry.steps.filter(s=>s.kind==='check').map(s=>s.outcome.counts?.pass);
 const calls=entry.steps.filter(s=>s.kind==='provider').length;
 console.log({provider,calls,checks,steered:await steering,state:entry.state,dir});
 if(!row.draft?.plan)throw Error((result.reason||row.messages.at(-1)?.text||'No candidate').slice(0,150));
 assert.deepEqual(checks.slice(-2),[3,3]);if(!resume&&!direct)assert.equal(await steering,true);
 assert.ok(calls<=3);
 if(direct)assert.equal(calls,1);
 else{
 const follow=await call('goal-submit',{text:'What is 101 cents after a 50 percent discount and 10 percent tax, rounded once? Reply in whole cents.',pin,deliver:true});
 assert.equal(follow.conversation?.turn?.status,'complete',follow.reason||row.turn.stage.slice(0,120));
 assert.match(row.messages.at(-1).text,/56/);
 unchanged();console.log({followup:true,calls:calls+1,output:row.turn.output,continuity:row.turn.continuity});
 }
}finally{core.close();}
