// Only Core owns the journal. No tool may start before its reservation is durable.
const {createHash}=require('node:crypto');
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const limits=Object.freeze({inspect:1,check:5,provider:3,apply:3,read:2,search:2});
const maxSteps=12,deadlineMs=210000;
// Preserve v1 IDs 5-8 for repairs of workers 1-4.
const workerIds=Object.freeze([1,2,3,4,9,10]);
const repairIds=workerIds.map(n=>n+4);
const reviewIds=Object.freeze([15,16]);
const repairClause='n IN ('+repairIds.join(',')+')';
const reviewClause='n IN ('+reviewIds.join(',')+')';

function teamGrant(plan,workers,checkpoint){
 if(plan.version===2){
   if(checkpoint?.version!==2)throw Error('Missing stable team graph.');
   const nodes=Object.fromEntries(checkpoint.order.map((id,i)=>[id,{after:checkpoint.nodes[id].after,
     ...(plan.workers[i]?{account:digest(workers[i].account),repair:plan.repairs[i]}:{retained:!!checkpoint.nodes[id].receipt})}]));
   return {version:2,nodes,reviewer:digest(workers[plan.reviewer.index].account),rounds:plan.reviewer.rounds};
 }
 const allowed=plan.workers.flatMap((model,i)=>model?[{
   n:workerIds[i],account:digest(workers[i].account),repair:plan.repairs[i]
 }]:[]);
 return {allowed,reviewer:digest(workers[plan.reviewer.index].account),rounds:plan.reviewer.rounds};
}

// Check the durable scope, independently of the child running the model.
function authorizeLease(summary,existing,step){
 const grant=summary.teamGrant;
 const {n,account,kind}=step;
 if(!grant){
   if(kind==='review')throw Error('No review grant.');
   return;
 }
 if(!Number.isInteger(summary.budget)||existing.length>=summary.budget)throw Error('Team request budget exhausted.');
 if(kind==='review'){
   const index=reviewIds.indexOf(n);
   const reviews=existing.filter(row=>row.kind==='review');
   if(account!==grant.reviewer||index>=grant.rounds||index!==reviews.length||
      (index===1&&JSON.parse(reviews[0].outcome||'{}').status!=='corrected')||
      existing.some(row=>!row.finished)||
      grant.allowed.some(worker=>!existing.some(row=>row.n===worker.n&&JSON.parse(row.outcome).status==='verified')))
     throw Error('Unverified or unauthorized team review.');
   return;
 }
 const repair=kind==='repair-worker';
 if(existing.some(row=>row.kind==='review')||!grant.allowed.some(worker=>worker.account===account&&
   worker.n===(repair?n-4:n)&&(!repair||worker.repair)))throw Error('Worker outside the reserved team.');
}
function journal(db){
 db.exec(`CREATE TABLE IF NOT EXISTS agent_steps_v1(
   task TEXT NOT NULL,goal TEXT NOT NULL,n INTEGER NOT NULL,kind TEXT NOT NULL,input TEXT NOT NULL,
   started INTEGER NOT NULL,finished INTEGER,outcome TEXT,PRIMARY KEY(task,goal,n)) STRICT`);
 db.exec(`CREATE TABLE IF NOT EXISTS worker_leases_v1(
   task TEXT NOT NULL, goal TEXT NOT NULL,n INTEGER NOT NULL,account TEXT NOT NULL,
   input TEXT NOT NULL,started INTEGER NOT NULL,finished INTEGER,outcome TEXT,
   PRIMARY KEY(task,goal,n)) STRICT`);
 // A correction is tied to one reserved goal. Never replay it as a new turn.
 db.exec(`CREATE TABLE IF NOT EXISTS agent_corrections_v1(
   task TEXT NOT NULL,goal TEXT NOT NULL,revision INTEGER NOT NULL,request TEXT NOT NULL,
   instruction TEXT NOT NULL,PRIMARY KEY(task,goal,revision),UNIQUE(task,goal,request)) STRICT`);
 const corrections=db.prepare('SELECT request,instruction FROM agent_corrections_v1 WHERE task=? AND goal=? ORDER BY revision');
 db.exec('CREATE TEMP TABLE sealed_goals(task TEXT,goal TEXT,PRIMARY KEY(task,goal))');
 const workers=db.prepare("SELECT n,CASE WHEN "+reviewClause+" THEN 'review' WHEN "+repairClause+" THEN 'repair-worker' ELSE 'worker' END AS kind,input,started,finished,outcome FROM worker_leases_v1 WHERE task=? AND goal=? ORDER BY n");
 const legacyActive=db.prepare("SELECT w.account FROM worker_leases_v1 w JOIN goals_v1 g ON w.task=g.task AND w.goal=g.id WHERE w.n IN ("+workerIds.concat(reviewIds).join(",")+") AND w.finished IS NULL AND g.state='reserved'");
 const attempts=require('./worker-attempts.cjs')(db,()=>legacyActive.all());
 const find=db.prepare("SELECT state,summary FROM goals_v1 WHERE task=? AND id=?");
 const list=db.prepare("SELECT n,kind,input,started,finished,outcome FROM agent_steps_v1 WHERE task=? AND goal=? ORDER BY n");
 return (task,goal,step)=>{
   if(!step)return list.all(task,goal).concat(workers.all(task,goal),attempts.read(task,goal)).map(({account,...r})=>({...r,outcome:r.outcome?JSON.parse(r.outcome):{status:'unconfirmed'}}));
   const {n,kind,input,outcome}=step;
   if(kind==='checkpoint'||kind==='steer'){
     const sealed=db.prepare('SELECT 1 FROM sealed_goals WHERE task=? AND goal=?');
     const rows=corrections.all(task,goal);
     if(find.get(task,goal)?.state!=='reserved')throw Error('Goal no longer active.');
     if(kind==='checkpoint'){
       if(step.seal&&step.revision===rows.length)db.prepare('INSERT OR IGNORE INTO sealed_goals VALUES(?,?)').run(task,goal);
       return {checkpoint:true,instructions:rows.map(row=>row.instruction)};
     }
     if(typeof step.instruction!=='string'||!step.instruction.trim()||step.instruction.length>512||
        !/^[0-9a-f-]{36}$/.test(step.request))throw Error('Malformed repair correction.');
     const prior=rows.find(row=>row.request===step.request);
     if(prior)return prior.instruction===step.instruction;
     const receipts=[...list.all(task,goal),...workers.all(task,goal),...attempts.read(task,goal)].sort((a,b)=>a.started-b.started);
     if(sealed.get(task,goal)||!receipts.length||rows.length>=2||Date.now()-receipts[0].started>=deadlineMs||
        receipts.filter(row=>row.kind==='provider').length>=limits.provider)return false;
     db.prepare('INSERT INTO agent_corrections_v1 VALUES(?,?,?,?,?)').run(task,goal,rows.length+1,step.request,step.instruction);
     return true;
   }
   if(kind==='worker'||kind==='repair-worker'||kind==='review'){
     const repair=kind==='repair-worker',review=kind==='review';
     const {account}=step;
     const reservation=find.get(task,goal);
     const summary=reservation?.state==='reserved'?JSON.parse(reservation.summary):null;
     if(summary?.teamGrant?.version===2)return attempts.record(task,goal,step,summary);
     if(reservation?.state!=='reserved'||!Number.isInteger(n)||!(review?reviewIds:repair?repairIds:workerIds).includes(n)||
       ![account,input].every(v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)))throw Error('Invalid worker lease.');
     if(outcome){
       if(!review&&!repair&&db.prepare('SELECT 1 FROM worker_leases_v1 WHERE task=? AND goal=? AND n=? AND finished IS NULL')
         .get(task,goal,n+4))throw Error('Repair still holds the worker lease.');
       if(!(review&&n===reviewIds[0]&&outcome.status==='corrected')&&!['verified','blocked','failed','interrupted'].includes(outcome.status)||JSON.stringify(outcome).length>1024||
         !db.prepare('UPDATE worker_leases_v1 SET finished=?,outcome=? WHERE task=? AND goal=? AND n=? AND account=? AND input=? AND finished IS NULL')
         .run(Date.now(),JSON.stringify(outcome),task,goal,n,account,input).changes)throw Error('Stale worker result.');
     }else{
       authorizeLease(summary,workers.all(task,goal),step);
       const active=legacyActive.all().concat(attempts.active());
       if(repair){
         const parent=db.prepare('SELECT account,finished FROM worker_leases_v1 WHERE task=? AND goal=? AND n=?').get(task,goal,n-4);
         const prior=db.prepare('SELECT 1 FROM worker_leases_v1 WHERE task=? AND goal=? AND '+repairClause).get(task,goal);
         if(prior||parent?.account!==account||parent.finished!==null)throw Error('Repair lease unavailable.');
       }else if(active.length>=2||active.some(row=>row.account===account))throw Error('Account or worker slot already leased.');
       db.prepare('INSERT INTO worker_leases_v1(task,goal,n,account,input,started) VALUES (?,?,?,?,?,?)').run(task,goal,n,account,input,Date.now());
     }
     return true;
   }
   const reservation=find.get(task,goal);
   if(reservation?.state!=='reserved'||JSON.parse(reservation.summary).teamGrant||!Number.isInteger(n)||n<1||n>maxSteps||
     !Object.hasOwn(limits,kind)||!/^[a-f0-9]{64}$/.test(input))throw Error('Invalid or stale tool reservation.');
   const rows=list.all(task,goal),last=rows.at(-1);
   if(rows.length&&Date.now()-rows[0].started>=deadlineMs)throw Error('Tool budget exhausted.');
   if(!outcome){
     if(n!==rows.length+1||last&&!last.finished||rows.filter(r=>r.kind===kind).length>=limits[kind])
       throw Error('Tool budget exhausted or previous step unconfirmed.');
     db.prepare('INSERT INTO agent_steps_v1(task,goal,n,kind,input,started) VALUES (?,?,?,?,?,?)').run(task,goal,n,kind,input,Date.now());
   }else{
     if(last?.n!==n||last.input!==input||last.kind!==kind||last.finished||JSON.stringify(outcome).length>1024)
       throw Error('Stale tool result.');
     db.prepare('UPDATE agent_steps_v1 SET outcome=?,finished=? WHERE task=? AND goal=? AND n=?').run(JSON.stringify(outcome),Date.now(),task,goal,n);
   }
   return true;
 };
}
function tools(record,signal){
 let n=0;
 const counts=Object.create(null);
 return async(kind,inputs,execute,summarize=()=>({}))=>{
   signal.throwIfAborted();
   counts[kind]=(counts[kind]||0)+1;
   if(n>=maxSteps||!Object.hasOwn(limits,kind)||counts[kind]>limits[kind])throw Error('Tool budget exhausted.');
   const step={n:++n,kind,input:digest(inputs)};
   await record(step);
   signal.throwIfAborted();
   let value;
   try{value=await execute();}
   catch(error){
     await record({...step,outcome:{status:signal.aborted?'interrupted':'failed'}}).catch(()=>{});
     throw error;
   }
   signal.throwIfAborted();
   await record({...step,outcome:{status:'complete',result:digest(value),...summarize(value)}});
   signal.throwIfAborted();
   return value;
 };
}
module.exports={journal,tools,limits,workerIds,reviewIds,teamGrant};
