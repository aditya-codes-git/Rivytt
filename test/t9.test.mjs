import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,realpathSync,writeFileSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import goals from '../desktop/goals.cjs';
import {automationStore,nextDaily,reportTool} from '../desktop/automations.mjs';
import {ledger} from '../desktop/core.mjs';
import {reportBinding,repositoryReport} from '../desktop/repository-report.mjs';

const epoch=Date.parse('2026-01-01T08:00:00Z');
const day=86400000;
const clock='09:00',zone='UTC';
const task=randomUUID(),project='fixture',binding='sealed';
const draft={op:'automation-create',task,project,binding,excluded:[],trigger:'daily',clock,zone,budget:1,manifest:reportTool};

function fixture(t){
 const db=new DatabaseSync(':memory:');
 t.after(()=>db.close());
 db.exec('CREATE TABLE effects(id TEXT PRIMARY KEY,task TEXT,action TEXT,state TEXT,at INTEGER)');
 const goal=goals.goalLedger(db);
 const store=automationStore(db,goal,epoch);
 return {...store,db,goal,view:()=>store.apply({op:'automation-view',task})};
}

test('IANA wall time stays pinned through DST gaps, folds and host timezone changes',()=>{
 const at=(from,time,zone)=>new Date(nextDaily(Date.parse(from),time,zone)).toISOString();
 assert.equal(at('2026-03-08T00:00:00Z','02:30','America/New_York'),'2026-03-08T07:30:00.000Z');
 assert.equal(at('2026-11-01T00:00:00Z','01:30','America/New_York'),'2026-11-01T05:30:00.000Z');
 assert.equal(at('2026-11-01T06:00:00Z','01:30','America/New_York'),'2026-11-02T06:30:00.000Z');
 assert.notEqual(nextDaily(epoch,clock,zone),nextDaily(epoch,clock,'Asia/Kolkata'));
 assert.throws(()=>nextDaily(epoch,'25:00',zone));
 assert.throws(()=>nextDaily(epoch,clock,'Invalid/Zone'));
});

test('sleep skips stale work and each scheduled instant gets one lease and a local goal receipt',t=>{
 const f=fixture(t);
 f.apply(draft,epoch);
 const due=f.view().schedules[0].next;
 assert.equal(f.claim(due+2*60000),undefined);
 assert.equal(f.view().receipts[0].state,'missed');
 assert.equal(f.view().schedules[0].remaining,1);
 const job=f.claim(due+day);
 assert.ok(job);
 assert.equal(f.claim(due+day),undefined);
 f.finish(job,'complete',{files:2,checks:1,excluded:0});
 assert.equal(f.goal({op:'goal-history',task})[0].state,'complete');
 assert.equal(f.claim(due+day-3600000),undefined);
 assert.equal(f.claim(due+2*day),undefined);
 assert.equal(f.view().receipts[0].state,'budget exhausted');
 assert.equal(f.view().schedules[0].enabled,0);
});

test('a check trigger deduplicates, stays project bound and never overruns its budget',t=>{
 const f=fixture(t);
 f.apply({...draft,trigger:'check',budget:2},epoch);
 const event=randomUUID();
 f.apply({op:'automation-event',project:'other',event},epoch);
 assert.equal(f.claim(epoch),undefined);
 f.apply({op:'automation-event',project,event},epoch);
 f.apply({op:'automation-event',project,event},epoch);
 f.apply({op:'automation-event',project,event:randomUUID()},epoch);
 const first=f.claim(epoch);
 assert.equal(f.claim(epoch),undefined);
 f.finish(first,'complete',{files:1});
 const second=f.claim(epoch);
 f.finish(second,'complete',{files:2});
 f.apply({op:'automation-event',project,event:randomUUID()},epoch);
 assert.equal(f.claim(epoch),undefined);
 assert.deepEqual(f.view().receipts.map(r=>r.state),['budget exhausted','complete','complete']);
});

test('forged, unsigned or stale capabilities cannot obtain a lease',t=>{
 const f=fixture(t);
 for(const manifest of [{...reportTool,version:2},{...reportTool,capabilities:['shell']},{...reportTool,microphone:true},{}]){
   assert.throws(()=>f.apply({...draft,manifest},epoch),/approval/);
 }
 f.apply(draft,epoch);
 const due=f.view().schedules[0].next;
 f.db.exec("UPDATE automations_v1 SET approved='older version'");
 assert.equal(f.claim(due),undefined);
 assert.equal(f.view().schedules[0].authorized,false);
 assert.equal(f.view().receipts.length,0);
});

test('revocation and global stop fence late results and discard queued trigger work',t=>{
 const f=fixture(t);
 const id=f.apply(draft,epoch),due=f.view().schedules[0].next;
 const job=f.claim(due);
 assert.ok(job);
 f.apply({op:'automation-revoke',task,id},due);
 f.finish(job,'complete',{files:200});
 assert.equal(f.view().receipts[0].state,'cancelled');
 assert.equal(f.view().receipts[0].result,null);
 f.apply({op:'automation-disable',task,id},due);
 assert.equal(f.view().schedules[0].enabled,0);
 f.apply({...draft,trigger:'check'},due);
 f.apply({op:'automation-event',project,event:randomUUID()},due);
 f.apply({op:'automation-stop',stop:true},due);
 assert.equal(f.claim(due),undefined);
 assert.equal(f.view().receipts[0].state,'cancelled');
 f.apply({op:'automation-stop',stop:false},due);
 assert.equal(f.claim(due),undefined);
});

test('Core restarts project interrupted and missed receipts without replay',()=>{
 const directory=mkdtempSync(resolve('.desktop/t9-ledger-'));
 let core=ledger(directory);
 const id=core.automations.apply(draft,Date.now());
 const due=core.apply({op:'automation-view',task}).schedules[0].next;
 const job=core.automations.claim(due);
 assert.equal(job.automation,id);
 core.automations.apply({...draft,trigger:'check'},Date.now());
 core.apply({op:'automation-event',project,event:randomUUID()});
 core.close();
 core=ledger(directory);
 try{
   assert.deepEqual(core.apply({op:'automation-view',task}).receipts.map(row=>row.state),['missed','interrupted']);
   assert.deepEqual(core.apply({op:'goal-history',task}).map(row=>row.state),['missed','interrupted']);
   assert.equal(core.automations.claim(due),undefined);
   assert.equal(core.apply({op:'inspect',task})[0].action,'automation-report');
   core.apply({op:'automation-stop',stop:true});
 }finally{core.close();}
 core=ledger(directory);
 try{assert.equal(core.apply({op:'automation-view',task}).stopped,true);}
 finally{core.close();}
});

test('the read-only tool reports counts with exclusions and rejects a changed project fingerprint',()=>{
 const project=realpathSync(mkdtempSync(resolve('.desktop/t9-report-')));
 mkdirSync(join(project,'checks'));
 writeFileSync(join(project,'app.cjs'),'module.exports=1');
 writeFileSync(join(project,'checks','app.test.cjs'),'throw Error("must never execute");');
 writeFileSync(join(project,'.env'),'GEMINI_API_KEY=fixture');
 const binding=reportBinding(project);
 assert.deepEqual(repositoryReport(project,binding),{files:2,checks:1,excluded:1});
 assert.deepEqual(repositoryReport(project,reportBinding(project,['app.cjs']),['app.cjs']),{files:1,checks:1,excluded:2});
 assert.throws(()=>repositoryReport(project,'wrong'),/identity/);
 writeFileSync(join(project,'.rivyttignore'),'app.cjs');
 assert.throws(()=>repositoryReport(project,binding),/exclusions changed/);
});
