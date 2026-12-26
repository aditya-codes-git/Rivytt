import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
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
