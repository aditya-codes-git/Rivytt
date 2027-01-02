const {attemptId,validHash,maxActive}=require('./worker-graph.cjs');

function journal(db,legacyActive){
  db.exec(`CREATE TABLE IF NOT EXISTS worker_attempts_v2(
    task TEXT NOT NULL, goal TEXT NOT NULL, attempt TEXT NOT NULL, node TEXT NOT NULL,
    kind TEXT NOT NULL, round INTEGER NOT NULL, account TEXT NOT NULL, input TEXT NOT NULL,
    started INTEGER NOT NULL, finished INTEGER, outcome TEXT,
    PRIMARY KEY(task,goal,attempt), UNIQUE(task,goal,node,kind,round)) STRICT`);
  const read=db.prepare('SELECT attempt AS attemptId,node AS taskId,kind,round,account,input,started,finished,outcome FROM worker_attempts_v2 WHERE task=? AND goal=? ORDER BY started,rowid');
  const activeQuery=db.prepare(`SELECT w.account FROM worker_attempts_v2 w
    JOIN goals_v1 g ON w.task=g.task AND w.goal=g.id
    WHERE w.finished IS NULL AND w.kind<>'repair-worker' AND g.state='reserved'`);
  const insert=db.prepare('INSERT INTO worker_attempts_v2(task,goal,attempt,node,kind,round,account,input,started) VALUES(?,?,?,?,?,?,?,?,?)');
  const settle=db.prepare('UPDATE worker_attempts_v2 SET finished=?,outcome=? WHERE task=? AND goal=? AND attempt=? AND account=? AND input=? AND finished IS NULL');
  const active=()=>activeQuery.all();

  function record(task,goal,step,summary){
    const {kind,account,input,taskId,round=0,outcome}=step;
    const lease=step.attemptId;
    if(!validHash(account)||!validHash(input)||!validHash(lease)||lease!==attemptId(step)||
      !['worker','repair-worker','review'].includes(kind)||!Number.isInteger(round)||round<0||round>1||kind!=='review'&&round!==0)
      throw Error('Invalid worker attempt.');

    const grant=summary.teamGrant;
    const rows=read.all(task,goal);
    const parent=rows.find(row=>row.taskId===taskId&&row.kind==='worker');
    if(outcome){
      if(kind==='worker'&&rows.some(row=>row.taskId===taskId&&row.kind==='repair-worker'&&!row.finished))
        throw Error('Repair still holds the worker lease.');
      const value=JSON.stringify(outcome);
      if((!['verified','blocked','failed','interrupted'].includes(outcome.status)&&
        !(kind==='review'&&round===0&&outcome.status==='corrected'))||value.length>1024||
        !settle.run(Date.now(),value,task,goal,lease,account,input).changes)throw Error('Stale worker result.');
      return true;
    }
    if(!Number.isInteger(summary.budget)||rows.length>=summary.budget)throw Error('Team request budget exhausted.');
    const verified=node=>grant.nodes[node]?.retained||rows.some(row=>row.taskId===node&&row.kind==='worker'&&
      row.finished&&JSON.parse(row.outcome).status==='verified');
    if(kind==='review'){
      const reviews=rows.filter(row=>row.kind==='review');
      if(taskId!=='combined-review'||account!==grant.reviewer||round>=grant.rounds||round!==reviews.length||
        round===1&&JSON.parse(reviews[0].outcome||'{}').status!=='corrected'||
        rows.some(row=>!row.finished)||!Object.keys(grant.nodes).every(verified))
        throw Error('Unverified or unauthorized team review.');
    }else{
      const node=Object.hasOwn(grant.nodes,taskId)?grant.nodes[taskId]:undefined;
      if(!node||node.retained||node.account!==account||!node.after.every(verified)||rows.some(row=>row.kind==='review'))
        throw Error('Worker outside the reserved team or waiting on prerequisites.');
      if(kind==='repair-worker'&&(!node.repair||!parent||parent.finished||rows.some(row=>row.kind==='repair-worker')))
        throw Error('Repair lease unavailable.');
    }
    if(kind!=='repair-worker'){
      const leases=active().concat(legacyActive());
      if(leases.length>=maxActive||leases.some(row=>row.account===account))throw Error('Account or worker slot already leased.');
    }
    insert.run(task,goal,lease,taskId,kind,round,account,input,Date.now());
    return true;
  }

  return {record,read:(task,goal)=>read.all(task,goal),active};
}

module.exports=journal;
