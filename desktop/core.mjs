import {terminals} from './terminal.mjs';
import operations from './core-operations.cjs';
import goals from './goals.cjs';
import steps from './agent-steps.cjs';
import {automationStore} from './automations.mjs';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const migration="CREATE TABLE effects(id TEXT PRIMARY KEY, task TEXT NOT NULL, action TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('intent','dispatched','settled','unknown')), at INTEGER NOT NULL) STRICT; CREATE INDEX task_state ON effects(task,state);";
const checksum=createHash('sha256').update(migration).digest('hex');
export function ledger(root){
 const db=new DatabaseSync(join(root,'desktop-effects.sqlite'));
 let goalCommand,agentStep,automations;
 try{
  db.exec('PRAGMA busy_timeout=1000;PRAGMA synchronous=FULL;BEGIN IMMEDIATE');
  db.exec('CREATE TABLE IF NOT EXISTS versions(version INTEGER PRIMARY KEY,checksum TEXT NOT NULL) STRICT');
  const versions=db.prepare('SELECT * FROM versions').all();
  if(!versions.length){
   db.exec(migration);
   db.prepare('INSERT INTO versions VALUES(1,?)').run(checksum);
  }else if(versions.length!==1||versions[0].version!==1||versions[0].checksum!==checksum)throw Error('Unsupported desktop ledger migration');
  goalCommand=goals.goalLedger(db);
  agentStep=steps.journal(db);
  automations=automationStore(db,goalCommand);
  db.exec("UPDATE goals_v1 SET state='uncertain' WHERE state='reserved'; UPDATE effects SET state='unknown' WHERE state='dispatched';DELETE FROM effects WHERE state='intent';COMMIT");
 }catch(error){db.close();throw error;}
 function apply(input){
  const {op,id,task,action}=input;
  if(op.startsWith('automation-'))return automations.apply(input);
  if(op==='app-step')return agentStep(task,id,input.step);
  if(op==='agent-steer')return agentStep(task,id,{kind:'steer',request:input.request,instruction:input.instruction});
  if(op==='goal-reserve-local')throw Error('Only the local automation controller may reserve this goal.');
  if(op==='goal-history')return goalCommand(input).map(g=>({...g,steps:agentStep(task,g.requestId)}));
  if(op==='goal-status'){
   const keys=[['chat',id],['draft',id],['draft',id+'-repair']].map(([kind,key])=>createHash('sha256').update(JSON.stringify([task,kind,key])).digest('hex'));
   const effects=db.prepare("SELECT state FROM effects WHERE task=? AND id IN (?,?,?) AND state<>'intent'").all(task,...keys);
   return {goal:goalCommand(input),dispatch:effects.find(row=>row.state==='unknown')?.state||effects[0]?.state};
  }
  if(op.startsWith('goal-'))return goalCommand(input);
  if(op==='inspect')return db.prepare("SELECT action,at FROM effects WHERE task=? AND state='unknown' ORDER BY at DESC LIMIT 12").all(task);
  if(op==='intent'){
   db.prepare("INSERT INTO effects VALUES(?,?,?,'intent',?)").run(id,task,action,Date.now());return true;
  }
  const previous=op==='dispatched'?'intent':'dispatched';
  if(!['settled','dispatched','unknown'].includes(op))throw Error('Invalid receipt');
  const changed=db.prepare('UPDATE effects SET state=?,at=? WHERE id=? AND task=? AND state=?').run(op,Date.now(),id,task,previous);
  if(!changed.changes)throw Error('Stale receipt');
  return true;
 }
 return {apply,agentStep,automations,close:()=>db.close()};
}
if(process.send&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const store=ledger(process.argv[2]),running=new Map();
 const send=msg=>{if(process.connected)process.send(msg,()=>{});};
 process.env.RIVYTT_CHECK_LEASES=join(process.argv[2],'check-leases');
 // A terminated Core cannot tear down its own leases. Reconcile before the next user command.
 if(process.env.RIVYTT_CHECK_DOCKER!=='0'){
   void import('./isolated-check.mjs').then(m=>m.recoverLeases()).catch(()=>{}); // diagnose retries and fails closed
 }
 const terminal=terminals();
 const broker=operations(process.argv[2],host=>send({host}));
 let reportLease,closing=false;
 async function runReport(now){
   if(reportLease||closing)return;
   const job=store.automations.claim(now);
   if(!job)return;
   const controller=new AbortController();
   reportLease={job,controller};
   const regression=store.automations.isRegression(job);
   const watchdog=setTimeout(()=>controller.abort(),regression?90000:15000);
   try{
     const report=await broker.operation({action:regression?'regression':'repository-report',repository:job.project,binding:job.binding,excluded:JSON.parse(job.excluded)},
       {signal:controller.signal});
     store.automations.finish(job,controller.signal.aborted?'interrupted':regression&&report.status!=='passed'?'failed':'complete',controller.signal.aborted?null:report);
   }catch{
     if(!closing)store.automations.finish(job,controller.signal.aborted?'interrupted':'failed');
   }finally{clearTimeout(watchdog);reportLease=undefined;}
 }
 const schedule=setInterval(()=>void runReport().catch(()=>{}),5000);
 schedule.unref();
 process.on('message',input=>{
  const {seq,op}=input;
  if(op==='retire')return broker.retire(input.sessionId);
  if(op==='automation-test-tick'&&process.env.RIVYTT_AUTOMATION_TEST_CLOCK==='1'&&Number.isSafeInteger(input.now)){
    void runReport(input.now).then(()=>send({seq,value:true}),()=>send({seq,error:true}));return;
  }

  if(op==='cancel')return running.get(seq)?.abort();
  if(op==='preview-result')return running.get(seq)?.finish?.(input.ok===true);
  if(op==='execute'){
    if(running.size>=33||running.has(seq))return send({seq,failure:'Too many concurrent operations'});
    const controller=new AbortController();
    running.set(seq,controller);
    const preview=bundle=>new Promise(resolve=>{
      const timer=setTimeout(()=>controller.finish?.(false),12000);
      controller.finish=ok=>{clearTimeout(timer);delete controller.finish;resolve(ok);};
      send({seq,bundle});
    });
    const steer=forward=>{controller.steer=event=>{
      if(input.message.agentTask===event.task&&input.message.traceId===event.id)forward(event.instruction);
    };};
    const record=step=>store.agentStep(input.message.agentTask,input.message.traceId,step);
    void (input.message.action.startsWith('term-')?terminal.command(input.message):broker.operation(input.message,{signal:controller.signal,preview,record,steer,onProgress:progress=>send({seq,progress})}))
      .then(value=>send({seq,value}),error=>send({seq,failure:error.message||'Operation failed',contextInvalid:error.contextInvalid===true}))
      .finally(()=>{controller.finish?.(false);running.delete(seq);});
    return;
  }
  try{
    const value=store.apply(input);
    if(op==='agent-steer'&&value===true)for(const controller of running.values())controller.steer?.(input);
    if(op==='automation-stop'&&input.stop||op==='automation-revoke-task'&&input.task===reportLease?.job.task||['automation-disable','automation-revoke'].includes(op)&&input.id===reportLease?.job.automation)
      reportLease?.controller.abort();
    send({seq,value});
  }
  catch{send({seq,error:true});}
 });
 process.on('disconnect',async()=>{
   closing=true;clearInterval(schedule);reportLease?.controller.abort();
   for(const controller of running.values())controller.abort();
   broker.close();store.close();await terminal.close();process.exit(0);
 });
}
