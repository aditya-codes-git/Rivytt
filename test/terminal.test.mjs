import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {terminals} from '../desktop/terminal.mjs';
test('private PTY isolation, ownership, resize, reconnect, stop and expiry',{skip:process.env.RIVYTT_CHECK_DOCKER!=='1',timeout:45000},async t=>{
 const service=terminals(),task='a';t.after(()=>service.close());
 const cmd=(action,args)=>service.command({task,action,...args});
 const {key}=await cmd('term-open',{files:[{path:'fixture.txt',text:'sample'}]});
 await assert.rejects(cmd('term-write',{task:'other',key,data:'x'}));
 await cmd('term-resize',{key,rows:28,cols:95});
 await cmd('term-write',{key,data:"stty size; id -u; cat fixture.txt; echo; env; test ! -e /var/run/docker.sock && echo 'isolated'; sleep 120\r"});
 let out;
 for(let i=0;i<60;i++){
   out=await cmd('term-read',{key});
   if(out.text.includes('sample')&&out.text.includes('28 95'))break;
   await delay(100);
 }
 assert.match(out.text,/28 95/);assert.match(out.text,/1000/);assert.match(out.text,/sample/);
 assert.doesNotMatch(out.text,/TOKEN|API_KEY|CODEX_HOME/);
 assert.equal((await cmd('term-status')).key,key);
 await cmd('term-stop',{key});await assert.rejects(cmd('term-read',{key}));
});
test('workspace needs consent and Core reattaches a task without passing arbitrary files',{skip:process.env.RIVYTT_CHECK_DOCKER!=='1',timeout:40000},async t=>{
 const {default:supervise}=await import('../desktop/core-supervisor.cjs');
 const {default:workspace}=await import('../desktop/workspace.cjs');
 const {default:Conversations}=await import('../desktop/conversations.cjs');
 const {mkdtempSync,readdirSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const root=mkdtempSync(join(tmpdir(),'term-core-')),core=supervise(process.execPath,root);
 t.after(()=>core.close());
 const conversations=new Conversations(join(root,'history.json')),row=conversations.create(root);
 let accept=false;
 const services={conversations,core,confirm:async()=>accept};
 const call=workspace(services),cmd={version:1,id:row.id,action:'term-open'};
 assert.equal(await call(cmd),null);assert.equal(core.process,undefined);
 await assert.rejects(call({...cmd,files:[]}),/Unknown/);
 accept=true;
 const {key}=await call(cmd);
 assert.equal((await workspace(services)({...cmd,action:'term-status'})).key,key);
 await call({...cmd,action:'term-write',key,data:'echo $((121*3))\r'});
 await delay(500);
 const frame=await call({...cmd,action:'term-read',key,cursor:0});
 assert.match(frame.text,/363/);
 await call({...cmd,action:'term-stop',key});
 assert.deepEqual(readdirSync(join(root,'check-leases')),[]);
});

test('sustained terminal output bounds replay and keeps control responsive',{skip:process.env.RIVYTT_CHECK_DOCKER!=='1',timeout:40000},async t=>{
 const service=terminals(),task='load';t.after(()=>service.close());
 const cmd=(action,args)=>service.command({task,action,...args});
 const {key}=await cmd('term-open');
 const start=performance.now();
 await cmd('term-write',{key,data:"node -e 'let i=0;const tick=setInterval(()=>{console.log(String(i++).padEnd(4000));if(i===180)clearInterval(tick)},20)'\r"});
 let latest,max=0;
 for(let i=0;i<150;i++){
   await delay(50);
   const read=performance.now();
   latest=await cmd('term-read',{key,cursor:0});
   assert.equal((await cmd('term-status')).key,key);
   max=Math.max(max,performance.now()-read);
   assert.ok(latest.text.length<=65536);
   if(latest.cursor>=720000)break;
 }
 assert.ok(latest.cursor>=720000&&latest.reset);
 assert.ok(max<100);
 console.log('terminal characters, elapsed ms, worst local read/status ms',latest.cursor,Math.round(performance.now()-start),Math.ceil(max));
 await cmd('term-stop',{key});
 assert.equal(await cmd('term-status'),null);
});
