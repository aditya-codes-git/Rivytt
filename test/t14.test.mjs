import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {setTimeout as delay} from 'node:timers/promises';
import {ledger} from '../desktop/core.mjs';
import supervise from '../desktop/core-supervisor.cjs';
import {recordLease,reconcileLeases} from '../desktop/check-leases.mjs';
import {auditFile,auditLock} from '../desktop/release-audit.mjs';
import {browseContext,contextIndex} from '../desktop/context.mjs';
const directory=()=>mkdtempSync(join(tmpdir(),'rivytt-t14-test-'));

test('incompatible migration rolls back all new tables and preserves the prior database',()=>{
 const root=directory(),file=join(root,'desktop-effects.sqlite');
 const before=new DatabaseSync(file);
 before.exec("CREATE TABLE goals_v1(old TEXT); INSERT INTO goals_v1 VALUES('keep');");
 before.close();
 assert.throws(()=>ledger(root),/column|state/);
 const current=new DatabaseSync(file);
 try{
   assert.deepEqual(current.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(row=>row.name),['goals_v1']);
   assert.equal(current.prepare('SELECT old FROM goals_v1').get().old,'keep');
   assert.equal(current.prepare('PRAGMA quick_check').get().quick_check,'ok');
 }finally{current.close();}
});

test('abandoned create can reconcile after a late reply while a live lease stays untouched',async t=>{
 const root=directory(),prior=process.env.RIVYTT_CHECK_LEASES;
 process.env.RIVYTT_CHECK_LEASES=root;
 t.after(()=>{if(prior===undefined)delete process.env.RIVYTT_CHECK_LEASES;else process.env.RIVYTT_CHECK_LEASES=prior;});
 const live='rivytt-'+randomUUID(),abandoned='rivytt-'+randomUUID();
 const release=recordLease(live),lost=recordLease(abandoned);
 const id='1'.repeat(64),image='reviewed/image@sha256:fixture';
 let visible=false,removed=0,mislabel=false;
 lost.abandon();
 const cli=async args=>{
   if(args[0]==='ps'){
     assert.equal(args.at(-1),'label=rivytt.lease='+abandoned);
     return {code:0,output:visible?id:''};
   }
   if(args[0]==='container')return {code:0,output:JSON.stringify([{Id:id,Name:'/'+(mislabel?live:abandoned),Config:{Image:image,Labels:{'rivytt.lease':abandoned}}}])};
   assert.deepEqual(args,['rm','-f',id]);removed++;visible=false;return {code:0,output:id};
 };
 await reconcileLeases(cli,image);
 assert.equal(readdirSync(root).length,2);
 visible=true;mislabel=true;
 await assert.rejects(reconcileLeases(cli,image),/ownership mismatch/);
 assert.equal(removed,0);
 mislabel=false;
 await reconcileLeases(cli,image);
 assert.equal(removed,1);
 assert.equal(readdirSync(root).length,1);
 release();
});

test('Core crash preserves an uncertain effect without settling or redispatching it', {timeout:25000},async t=>{
 const root=directory(),core=supervise(process.execPath,root);
 t.after(()=>core.close());
 let run;
 const dispatched=new Promise(resolve=>{run=resolve;});
 let complete;
 const held=new Promise(resolve=>{complete=resolve;});
 const promise=core.effect('task','fixture',async()=>{run();await held;return true;},'origin');
 const failed=assert.rejects(promise,/generation|reconnect|stopped/);
 await dispatched;
 core.process.kill();
 let recovery;
 for(let i=0;i<50&&!recovery;i++){
   await delay(70);
   recovery=await core.inspect('task').catch(()=>undefined);
 }
 assert.equal(recovery[0].action,'fixture');
 complete();await failed;
 let duplicate=0;
 await assert.rejects(core.effect('task','fixture',()=>{duplicate++;},'origin'));
 assert.equal(duplicate,0);
});

test('Core latches after six crashes and a new supervisor can reopen the profile',{timeout:25000},async t=>{
 const root=directory(),crashes=[],core=supervise(process.execPath,root,paused=>crashes.push(paused));
 t.after(()=>core.close());
 for(let i=0;i<6;i++){
   for(let attempt=0;attempt<60;attempt++){
     if(await core.inspect('fixture').then(()=>true,()=>false))break;
     await delay(100);
   }
   assert.ok(core.process);
   core.process.kill();
   for(let attempt=0;attempt<60&&crashes.length<=i;attempt++)await delay(50);
   assert.equal(crashes.length,i+1);
 }
 assert.deepEqual(crashes,[false,false,false,false,false,true]);
 await assert.rejects(async()=>core.inspect('fixture'),/Recovery paused/);
 assert.equal(core.process,undefined);
 const resumed=supervise(process.execPath,root);t.after(()=>resumed.close());
 assert.deepEqual(await resumed.inspect('fixture'),[]);
});

test('package audit rejects credential assets and unpinned or foreign dependency archives',()=>{
 const root=directory(),integrity='sha512-'+'A'.repeat(86)+'==';
 auditLock({'node_modules/x':{resolved:'https://registry.npmjs.org/x/-/x-1.0.0.tgz',integrity}});
 const archive={resolved:'https://registry.npmjs.org/x/-/x-1.0.0.tgz',integrity,bundleDependencies:['y']};
 const bundled={'node_modules/x':archive,'node_modules/x/node_modules/y':{inBundle:true}};
 auditLock(bundled);
 assert.throws(()=>auditLock({...bundled,'node_modules/x/node_modules/z':{inBundle:true}}),/Unverified/);
 assert.throws(()=>auditLock({...bundled,'node_modules/x':{...archive,integrity:undefined}}),/Unverified/);
 const workspace={name:'@rivytt/desktop-ui',path:'desktop/ui'};
 const workspaceLock={'':{workspaces:[workspace.path]},[workspace.path]:{name:workspace.name},
   ['node_modules/'+workspace.name]:{link:true,resolved:workspace.path}};
 auditLock(workspaceLock,workspace);
 assert.throws(()=>auditLock(workspaceLock),/Unverified/);
 assert.throws(()=>auditLock({...workspaceLock,['node_modules/'+workspace.name]:{link:true,resolved:'../other'}},workspace),/Unverified/);
 for(const address of ['https://example.invalid/x.tgz','https://example.invalid@registry.npmjs.org/x.tgz','https://registry.npmjs.org/x.tgz?build=1'])
   assert.throws(()=>auditLock({x:{resolved:address,integrity}}),/Unverified/);
 assert.throws(()=>auditLock({x:{resolved:'https://registry.npmjs.org/x.tgz',integrity:'missing'}}),/Unverified/);
 for(const path of ['src/.ssh/id_rsa','credentials.json','account.p12'])assert.throws(()=>auditFile(root,path),/Unexpected/);
 writeFileSync(join(root,'chunk.js'),'const sample = "ghp_'+'X'.repeat(30)+'";');
 assert.throws(()=>auditFile(root,'chunk.js'),/marker/);
 assert.equal(readFileSync(join(root,'chunk.js'),'utf8').length>0,true);
});

test('cancellable discovery preserves filters and a later project gets only its own index',async t=>{
 const root=directory(),other=directory(),store=directory();
 mkdirSync(join(root,'nested'));
 writeFileSync(join(root,'.rivyttignore'),'ignored.cjs\n');
 writeFileSync(join(root,'.env'),'SECRET=fixture');
 writeFileSync(join(root,'ignored.cjs'),'ignored');
 writeFileSync(join(root,'nested','source.cjs'),'source');
 writeFileSync(join(other,'second.cjs'),'second');
 const normal=contextIndex(root);
 const fresh=await browseContext(root,[],new AbortController().signal);
 assert.deepEqual(fresh.files,normal.files);
 assert.equal(fresh.policyHash,normal.policyHash);
 const core=supervise(process.execPath,store);
 t.after(()=>core.close());
 const find=(repository,options)=>core.execute({action:'context-index',repository},options);
 assert.equal((await find(root)).files.some(file=>file.path==='nested/source.cjs'),true);
 const stop=new AbortController();
 await assert.rejects(find(root,{signal:stop.signal,onProgress(event){if(event.stage==='worker-ready')stop.abort();}}),/interrupt|aborted/i);
 const cancelSuggest=new AbortController();
 await assert.rejects(core.execute({action:'context-suggest',repository:root,query:'source'},{
   signal:cancelSuggest.signal,onProgress(event){if(event.stage==='worker-ready')cancelSuggest.abort();}
 }),/interrupt|aborted/i);
 assert.deepEqual((await find(other)).files.map(file=>file.path),['second.cjs']);
});

test('metadata batches yield to cancellation and retain hard-link exclusions',async()=>{
 const root=directory();
 for(let i=0;i<200;i++)writeFileSync(join(root,'source-'+i+'.cjs'),'fixture');
 const {linkSync}=await import('node:fs');
 linkSync(join(root,'source-0.cjs'),join(root,'linked.cjs'));
 const controller=new AbortController();
 const scan=browseContext(root,[],controller.signal);
 setImmediate(()=>controller.abort());
 await assert.rejects(scan,{name:'AbortError'});
 const completed=await browseContext(root,[],new AbortController().signal);
 assert.equal(completed.files.length,199);
 assert.ok(completed.files.every(({path})=>path!=='linked.cjs'&&path!=='source-0.cjs'));
});
