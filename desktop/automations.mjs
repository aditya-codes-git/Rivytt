import {createHash,randomUUID} from 'node:crypto';

export const reportTool=Object.freeze({
  protocol:1,id:'rivytt.repository-report',version:1,issuer:'Rivytt built-in',
  capabilities:Object.freeze(['workspace.metadata.read']),network:false,publish:false,microphone:false,modelCalls:0
});
const toolDigest=createHash('sha256').update(JSON.stringify(reportTool)).digest('hex');
export const regressionTool=Object.freeze({...reportTool,id:'rivytt.regression',
  capabilities:Object.freeze(['workspace.pair.read','docker.node.test','private.rollback.draft'])});
export const tools=Object.freeze([reportTool,regressionTool]);
const regressionDigest=createHash('sha256').update(JSON.stringify(regressionTool)).digest('hex');
const granted=row=>row?.approved===toolDigest||row?.approved===regressionDigest;
const grace=60000;
const validId=value=>typeof value==='string'&&/^[a-f0-9-]{36}$/.test(value);

function timeZone(zone){
  if(typeof zone!=='string'||!/^[-A-Za-z0-9_+]+(?:\/[-A-Za-z0-9_+]+)*$/.test(zone)||zone.length>80)
    throw Error('Choose an IANA time zone.');
  return new Intl.DateTimeFormat('en',{timeZone:zone}).resolvedOptions().timeZone;
}

export function nextDaily(now,clock,zone){
  if(typeof clock!=='string'||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(clock))throw Error('Use a valid 24-hour time.');
  const current=Temporal.Instant.fromEpochMilliseconds(now).toZonedDateTimeISO(timeZone(zone));
  const time=Temporal.PlainTime.from(clock);
  const date=current.toPlainDate();
  const at=day=>day.toPlainDateTime(time).toZonedDateTime(current.timeZoneId,{disambiguation:'compatible'}).epochMilliseconds;
  return at(date)>now?at(date):at(date.add({days:1}));
}

export function automationStore(db,goalCommand,started=Date.now()){
  db.exec(`
    CREATE TABLE IF NOT EXISTS automation_policy_v1(key TEXT PRIMARY KEY,value INTEGER NOT NULL) STRICT;
    INSERT OR IGNORE INTO automation_policy_v1 VALUES('stopped',0);
    CREATE TABLE IF NOT EXISTS automations_v1(
      id TEXT PRIMARY KEY, task TEXT NOT NULL, project TEXT NOT NULL, binding TEXT NOT NULL, excluded TEXT NOT NULL,
      trigger TEXT NOT NULL CHECK(trigger IN ('daily','check')), clock TEXT, zone TEXT, next INTEGER,
      remaining INTEGER NOT NULL, approved TEXT, enabled INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS automation_receipts_v1(
      id TEXT PRIMARY KEY, automation TEXT NOT NULL, event TEXT NOT NULL, scheduled INTEGER NOT NULL,
      state TEXT NOT NULL, result TEXT, UNIQUE(automation,event)
    ) STRICT;
    UPDATE goals_v1 SET state=CASE
      WHEN EXISTS (SELECT 1 FROM automation_receipts_v1 r JOIN automations_v1 a ON a.id=r.automation
        WHERE r.id=goals_v1.id AND a.task=goals_v1.task AND r.state='running') THEN 'interrupted'
      ELSE 'missed' END
      WHERE EXISTS (SELECT 1 FROM automation_receipts_v1 r JOIN automations_v1 a ON a.id=r.automation
        WHERE r.id=goals_v1.id AND a.task=goals_v1.task AND r.state IN ('running','queued'));
    UPDATE automation_receipts_v1 SET state='interrupted' WHERE state='running';
    UPDATE automation_receipts_v1 SET state='missed' WHERE state='queued';
  `);
  const all=()=>db.prepare('SELECT * FROM automations_v1 ORDER BY rowid').all();
  const stopped=()=>db.prepare("SELECT value FROM automation_policy_v1 WHERE key='stopped'").get().value===1;
  const transaction=work=>{
    db.exec('BEGIN IMMEDIATE');
    try{const result=work();db.exec('COMMIT');return result;}
    catch(error){db.exec('ROLLBACK');throw error;}
  };
  const summary=(row,id,at)=>({requestId:id,objective:row.approved===regressionDigest?'Regression check':'Repository report',intent:'local report',criterion:row.approved===regressionDigest?'Run pinned Node test':'Read workspace metadata',account:'Local',at,budget:0,checks:[]});
  function reserve(row,event,scheduled,state){
    const id=randomUUID();
    const added=db.prepare('INSERT OR IGNORE INTO automation_receipts_v1 VALUES(?,?,?,?,?,NULL)').run(id,row.id,event,scheduled,state);
    if(!added.changes||!['queued','running'].includes(state))return;
    db.prepare('UPDATE automations_v1 SET remaining=remaining-1 WHERE id=?').run(row.id);
    goalCommand({op:'goal-reserve-local',task:row.task,id,summary:summary(row,id,scheduled)});
    db.prepare("INSERT INTO effects VALUES(?,?,'automation-report',?,?)").run(id,row.task,state==='running'?'dispatched':'intent',scheduled);
    return id;
  }
  function setReceipt(job,state,result){
    db.prepare('UPDATE automation_receipts_v1 SET state=?,result=? WHERE id=?').run(state,result?JSON.stringify(result):null,job.id);
    db.prepare('UPDATE effects SET state=? WHERE id=?').run(state==='interrupted'?'unknown':'settled',job.id);
    goalCommand({op:'goal-finish',task:job.task,id:job.id,state});
  }
  function claim(now=Date.now()){
    return transaction(()=>{
      if(stopped()||db.prepare("SELECT 1 FROM automation_receipts_v1 WHERE state='running' LIMIT 1").get())return;
      const rows=all();
      for(const row of rows){
        if(!row.enabled||!granted(row))continue;
        if(row.trigger==='daily'&&row.next<=now){
          const event='daily:'+row.next;
          db.prepare('UPDATE automations_v1 SET next=? WHERE id=?').run(nextDaily(now,row.clock,row.zone),row.id);
          if(row.next<started||now-row.next>grace){reserve(row,event,row.next,'missed');continue;}
          if(row.remaining<1){
            reserve(row,event,row.next,'budget exhausted');
            db.prepare('UPDATE automations_v1 SET enabled=0 WHERE id=?').run(row.id);
            continue;
          }
          const id=reserve(row,event,row.next,'running');
          if(id)return {...row,id,automation:row.id};
        }
        if(row.trigger==='check'){
          const pending=db.prepare("SELECT id,scheduled FROM automation_receipts_v1 WHERE automation=? AND state='queued' ORDER BY rowid LIMIT 1").get(row.id);
          if(!pending)continue;
          const job={...row,id:pending.id,automation:row.id};
          if(pending.scheduled<started||now-pending.scheduled>grace){setReceipt(job,'missed');continue;}
          db.prepare("UPDATE automation_receipts_v1 SET state='running' WHERE id=?").run(pending.id);
          db.prepare("UPDATE effects SET state='dispatched' WHERE id=?").run(pending.id);
          return job;
        }
      }
    });
  }
  function cancelQueued(row){
    for(const {id} of db.prepare("SELECT id FROM automation_receipts_v1 WHERE automation=? AND state='queued'").all(row.id))
      setReceipt({id,task:row.task},'cancelled');
  }
  function apply(input,now=Date.now()){
    const {op,task}=input;
    if(op==='automation-view')return {
      stopped:stopped(),tool:reportTool,tools,
      schedules:all().filter(row=>row.task===task).map(({project,binding,excluded,approved,...row})=>({...row,authorized:granted({approved}),regression:approved===regressionDigest})),
      receipts:db.prepare(`SELECT r.* FROM automation_receipts_v1 r JOIN automations_v1 a ON a.id=r.automation
        WHERE a.task=? ORDER BY r.rowid DESC LIMIT 24`).all(task).map(row=>({...row,result:row.result?JSON.parse(row.result):null}))
    };
    if(op==='automation-draft'){
      const row=db.prepare("SELECT a.binding,r.result FROM automations_v1 a JOIN automation_receipts_v1 r ON a.id=r.automation WHERE a.task=? AND r.id=? AND a.enabled=1 AND a.approved=?").get(task,input.id,regressionDigest);
      if(stopped()||!row||JSON.parse(row.result)?.status!=='draft')throw Error('Draft unavailable.');
      const {source,baseline,check}=JSON.parse(row.binding);
      return {source,check,baseline};
    }
    if(op==='automation-preview')return nextDaily(now,input.clock,input.zone);
    return transaction(()=>{
      if(op==='automation-stop'){
        if(typeof input.stop!=='boolean')throw Error('Invalid automation stop request.');
        db.prepare("UPDATE automation_policy_v1 SET value=? WHERE key='stopped'").run(Number(input.stop));
        {
          for(const row of all()){
            if(input.stop)cancelQueued(row);
            if(row.enabled&&granted(row)&&row.trigger==='daily'&&row.next<=now){
              reserve(row,'daily:'+row.next,row.next,'missed');
              db.prepare('UPDATE automations_v1 SET next=? WHERE id=?').run(nextDaily(now,row.clock,row.zone),row.id);
            }
          }
        }
        return true;
      }
      if(op==='automation-create'){
        const {trigger,project,binding,budget,manifest,excluded}=input;
        const regression=JSON.stringify(manifest)===JSON.stringify(regressionTool);
        if(regression){
          const scope=JSON.parse(binding);
          if(scope.version!==1||typeof scope.baseline!=='string'||Buffer.byteLength(scope.baseline)>8192||
             ![scope.identity,scope.testHash].every(v=>/^[0-9a-f]{64}$/.test(v)))throw Error('Invalid regression grant.');
        }
        if(!regression&&JSON.stringify(manifest)!==JSON.stringify(reportTool)||!validId(task)||!project||!binding||
           !Array.isArray(excluded)||excluded.length>200||!['daily','check'].includes(trigger)||!Number.isInteger(budget)||budget<1||budget>30)
          throw Error('Invalid tool approval.');
        if(all().length>=100)throw Error('Automation archive limit reached.');
        const zone=trigger==='daily'?timeZone(input.zone):null;
        const next=trigger==='daily'?nextDaily(now,input.clock,zone):null;
        const id=randomUUID();
        db.prepare('INSERT INTO automations_v1 VALUES(?,?,?,?,?,?,?,?,?,?,?,1)')
          .run(id,task,project,binding,JSON.stringify(excluded),trigger,zone?input.clock:null,zone,next,budget,regression?regressionDigest:toolDigest);
        return id;
      }
      if(op==='automation-event'){
        if(stopped()||!validId(input.event))return false;
        for(const row of all()){
          if(row.project===input.project&&row.trigger==='check'&&row.enabled&&granted(row)){
            const event='check:'+input.event;
            if(db.prepare('SELECT 1 FROM automation_receipts_v1 WHERE automation=? AND event=?').get(row.id,event))continue;
            reserve(row,event,now,row.remaining>0?'queued':'budget exhausted');
            if(row.remaining<1&&!db.prepare("SELECT 1 FROM automation_receipts_v1 WHERE automation=? AND state='queued'").get(row.id))
              db.prepare('UPDATE automations_v1 SET enabled=0 WHERE id=?').run(row.id);
          }
        }
        return true;
      }
      if(op==='automation-revoke-task'){
        for(const row of all().filter(item=>item.task===task&&item.approved)){
          db.prepare("UPDATE automations_v1 SET approved=NULL,binding='' WHERE id=?").run(row.id);
          cancelQueued(row);
        }
        return true;
      }
      if(!['automation-disable','automation-revoke'].includes(op))throw Error('Unknown automation command.');
      const row=db.prepare('SELECT * FROM automations_v1 WHERE id=? AND task=?').get(input.id,task);
      if(!row)throw Error('Automation not found.');
      if(op==='automation-disable')db.prepare('UPDATE automations_v1 SET enabled=0 WHERE id=?').run(row.id);
      else db.prepare("UPDATE automations_v1 SET approved=NULL,binding='' WHERE id=?").run(row.id);
      cancelQueued(row);
      return true;
    });
  }
  function finish(job,state,result){
    return transaction(()=>{
      const current=db.prepare('SELECT enabled,approved FROM automations_v1 WHERE id=?').get(job.automation);
      const valid=!stopped()&&current?.enabled&&granted(current)&&current.approved===job.approved;
      if(!valid)setReceipt(job,'cancelled');
      else setReceipt(job,state,result);
    });
  }
  return {apply,claim,finish,isRegression:job=>job.approved===regressionDigest};
}
