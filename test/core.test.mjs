import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempSync,readdirSync,statSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {ledger} from '../desktop/core.mjs';
import supervise from '../desktop/core-supervisor.cjs';

test('pre-dispatch intent can be discarded, ambiguous effects stay visible and receipts survive restart',()=>{
 const root=mkdtempSync(join(tmpdir(),'core-'));
 let store=ledger(root);
 for(const [id,steps] of [['early',['intent']],['partial',['intent','dispatched']],['complete',['intent','dispatched','settled']]]){
  for(const op of steps)store.apply({op,id,task:'a',action:'apply'});
 }
 store.close();store=ledger(root);
 const rows=store.apply({op:'inspect',task:'a'});
 assert.equal(rows.length,1);
 assert.throws(()=>store.apply({op:'dispatched',task:'a',id:'partial'}));
 assert.deepEqual(store.apply({op:'inspect',task:'b'}),[]);
 store.close();
 const db=new DatabaseSync(join(root,'desktop-effects.sqlite'));
 db.exec("UPDATE versions SET checksum='changed'");db.close();
 assert.throws(()=>ledger(root),/migration/);
});
test('kill supervised Core after dispatch, recover once without executing again',async t=>{
 const root=mkdtempSync(join(tmpdir(),'core-')),core=supervise(process.execPath,root);
 t.after(()=>core.close());
 let count=0;
 const start=performance.now();
 await assert.rejects(core.effect('a','apply',async()=>{
   count++;
   const died=once(core.process,'close');core.process.kill();await died;
 }),/reconnecting/);
 await delay(260);
 assert.equal((await core.inspect('a')).length,1);
 assert.equal(count,1);
 assert.deepEqual(await core.inspect('b'),[]);
 console.log('Core recovery ms',Math.round(performance.now()-start));
});
test('bounded restarts pause after six crashes',{timeout:22000},async t=>{
 let paused=false;
 const core=supervise(process.execPath,mkdtempSync(join(tmpdir(),'crash-')),state=>paused=state);
 t.after(()=>core.close());
 for(let i=0;i<6;i++){
   await core.inspect('fixture');
   const died=once(core.process,'close');core.process.kill();await died;
   if(i<5)await delay(250*2**i);
 }
 assert.ok(paused);
 assert.throws(()=>core.inspect('fixture'),/paused/);
});

test('durable named operation rejects replay after successful receipt or lost receipt',async t=>{
  const root=mkdtempSync(join(tmpdir(),'named-core-'));
  const first=supervise(process.execPath,root);t.after(()=>first.close());
  let calls=0;
  await first.effect('a','draft',async()=>++calls,'same');
  const exit=once(first.process,'exit');first.close();await exit;
  const second=supervise(process.execPath,root);t.after(()=>second.close());
  await assert.rejects(second.effect('a','draft',async()=>++calls,'same'),/record effect/);
  assert.equal(calls,1);
  await second.effect('b','draft',async()=>++calls,'same');
  assert.equal(calls,2);
});
test('SQLite full rejects intent with no partial dispatch, preserves history and opens after space returns',t=>{
  const root=mkdtempSync(join(tmpdir(),'full-core-')),initial=ledger(root);
  const task='fixture';
  for(const op of ['intent','dispatched','unknown'])initial.apply({op,task,action:'check-run',id:'prior'});
  initial.close();
  const original=DatabaseSync.prototype.exec;
  let full=false;
  const limit=t.mock.method(DatabaseSync.prototype,'exec',function(sql){
    const out=original.call(this,sql);
    if(sql.endsWith('COMMIT'))original.call(this,'PRAGMA max_page_count=1');
    return out;
  });
  const store=ledger(root);
  try{
    store.apply({op:'intent',task,id:'new',action:'x'.repeat(1024*1024)});
  }catch(error){assert.equal(error.errcode,13);full=true;}
  finally{store.close();limit.mock.restore();}
  assert.equal(full,true);
  const reopened=ledger(root);
  assert.equal(reopened.apply({op:'inspect',task}).length,1);
  assert.throws(()=>reopened.apply({op:'dispatched',id:'new',task}),/Stale/);
  assert.equal(reopened.apply({op:'intent',task,id:'new',action:'check-run'}),true);
  reopened.close();
});

test('abrupt Core exits at each receipt boundary preserve a stable replay projection',{timeout:15000},async()=>{
 const {fork}=await import('node:child_process');
 const {createHash}=await import('node:crypto');
 const task='boundary',id='turn',action='draft';
 for(const steps of [[],['intent'],['intent','dispatched'],['intent','dispatched','settled']]){
   const root=mkdtempSync(join(tmpdir(),'boundary-'));
   const child=fork(new URL('../desktop/core.mjs',import.meta.url),[root],{
     env:{SystemRoot:process.env.SystemRoot,TEMP:tmpdir()},silent:true,execArgv:[]
   });
   try{
     for(const op of ['inspect',...steps]){
       const reply=once(child,'message');
       child.send({seq:1,op,task,id,action});
       assert.ok((await reply)[0].value);
     }
   } finally {
     const exit=once(child,'exit');child.kill('SIGKILL');await exit;
   }
   function replay(){
     const store=ledger(root);
     const projection=store.apply({op:'inspect',task});
     assert.deepEqual(projection.map(x=>x.action),steps.length===2?[action]:[]);
     if(steps.length>=2)assert.throws(()=>store.apply({op:'intent',id,task,action}),/UNIQUE/);
     else assert.ok(store.apply({op:'intent',id,task,action}));
     store.close();
     return createHash('sha256').update(JSON.stringify(projection)).digest('hex');
   }
   assert.equal(replay(),replay());
 }
});

test('Core owns provider lifecycle, pre-cancel, in-flight cancellation and retirement',{timeout:25000},async t=>{
 const {createHash}=await import('node:crypto');
 const {fileURLToPath}=await import('node:url');
 const {readFileSync}=await import('node:fs');
 const root=mkdtempSync(join(tmpdir(),'core-operation-')),counter=join(root,'count');
 const core=supervise(process.execPath,root);t.after(()=>core.close());
 const profile={provider:'antigravity',account:createHash('sha256').update('fixture@example.invalid').digest('hex'),
   launcher:{executable:process.execPath,args:[fileURLToPath(new URL('./p02-google.mjs',import.meta.url)),counter]}};
 const message={action:'chat',messages:[{role:'user',text:'Hello'}],profile,name:'Fixture',sessionId:'one'};
 await assert.rejects(core.execute(message,{signal:AbortSignal.abort()}),/interrupted/);
 assert.equal(core.process,undefined);
 assert.equal((await core.execute(message)).answer,'Google fixture answer.');
 assert.equal(core.hosts.size,1);
 const cancel=new AbortController(),late=core.execute(message,{signal:cancel.signal});
 for(let n=0;n<150&&readFileSync(counter,'utf8')!=='2';n++)await delay(25);
 cancel.abort();
 await assert.rejects(late);
 assert.equal(readFileSync(counter,'utf8'),'2');
 core.retire('one');
 for(let n=0;n<140&&core.hosts.size;n++)await delay(25);
 assert.equal(core.hosts.size,0);
 assert.deepEqual(await core.inspect('one'),[]);
});

test('Core loss during a provider call stops the helper and never replays the turn',{timeout:25000},async t=>{
 const {createHash}=await import('node:crypto');
 const {fileURLToPath}=await import('node:url');
 const {readFileSync,writeFileSync}=await import('node:fs');
 const root=mkdtempSync(join(tmpdir(),'core-loss-')),counter=join(root,'count');
 writeFileSync(counter,'1');
 const core=supervise(process.execPath,root);t.after(()=>core.close());
 const profile={provider:'antigravity',account:createHash('sha256').update('fixture@example.invalid').digest('hex'),
   launcher:{executable:process.execPath,args:[fileURLToPath(new URL('./p02-google.mjs',import.meta.url)),counter]}};
 const send=()=>core.effect('fixture','chat',()=>core.execute({action:'chat',messages:[{role:'user',text:'hello'}],profile,name:'safe',sessionId:'fixture'}),'single');
 const interrupted=assert.rejects(send(),/Core stopped|Core disconnected/);
 for(let i=0;i<200&&readFileSync(counter,'utf8')!=='2';i++)await delay(40);
 assert.equal(readFileSync(counter,'utf8'),'2');
 const pid=[...core.hosts.values()][0].child.pid;
 core.process.kill('SIGKILL');
 await interrupted;
 await delay(400);
 assert.equal((await core.inspect('fixture')).length,1);
 await assert.rejects(send(),/record effect/);
 const alive=()=>{try{process.kill(pid,0);return true;}catch(e){if(e.code==='ESRCH')return false;throw e;}};
 for(let i=0;i<120&&alive();i++)await delay(50);
 assert.equal(alive(),false);
 assert.equal(readFileSync(counter,'utf8'),'2');
});

test('ten alternating project batches preserve every outcome and recover the receipt view',{timeout:60000},async t=>{
 const root=mkdtempSync(join(tmpdir(),'mixed-core-')),core=supervise(process.execPath,root);
 t.after(()=>core.close());
 const states=['first','second'];
 async function sample(label){
   await delay(1000);
   const disk=readdirSync(root).reduce((n,file)=>n+statSync(join(root,file)).size,0);
   const pid=core.process.pid;
   const rss=process.platform==='win32'?Number(execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command','(Get-Process -Id '+pid+').WorkingSet64'],{windowsHide:true,encoding:'utf8'})):null;
   console.log(label,'idle Core working set and fixture bytes',rss,disk);
 }
 await core.inspect(states[0]);await sample('before');
 const start=performance.now();
 for(let round=0;round<10;round++){
   await Promise.all(Array.from({length:16},async(_,n)=>{
     const task=states[n%2],key=round+'-'+n;
     const value=await core.effect(task,'chat',async()=>key,key);
     assert.equal(value,key);
   }));
 }
 const elapsed=performance.now()-start;
 await sample('after');
 const died=once(core.process,'close');core.process.kill();await died;
 const restart=performance.now();
 while(!core.process&&performance.now()-restart<1000)await delay(10);
 const reconnect=performance.now();
 for(const task of states)assert.deepEqual(await core.inspect(task),[]);
 const recovered=performance.now()-reconnect;
 assert.ok(recovered<1000,'Recovery projection exceeded one second after reconnect');
 const db=new DatabaseSync(join(root,'desktop-effects.sqlite'),{readOnly:true});
 try{
   for(const task of states)assert.equal(db.prepare("SELECT count(*) AS n FROM effects WHERE state='settled' AND task=?").get(task).n,80);
 }finally{db.close();}
 console.log('160 simulated effects ms, restart ms, projection ms',Math.round(elapsed),Math.round(reconnect-restart),Math.round(recovered));
});
