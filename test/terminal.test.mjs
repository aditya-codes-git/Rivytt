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


test('stack terminal tabs share files, isolate output, and close independently',{skip:process.env.RIVYTT_CHECK_DOCKER!=='1',timeout:50000},async t=>{
 const service=terminals();t.after(()=>service.close());
 const run=(action,key,extra)=>service.command({action,task:'stack',key,...extra});
 const primary=(await run('term-open',undefined,{stack:true})).key;
 const secondary=(await run('term-add',primary)).key;
 await assert.rejects(run('term-add',primary),/free terminal slot/);
 await assert.rejects(run('term-dev-tree',secondary));
 await run('term-resize',secondary,{rows:34,cols:86});
 await run('term-write',secondary,{data:"printf 'shared marker' > shared.txt; stty size; sleep 120\r"});
 const readUntil=async(key,pattern)=>{
   for(let i=0;i<40;i++){
     const {text}=await run('term-read',key);
     if(pattern.test(text))return text;
     await delay(100);
   }
   assert.fail('Terminal output did not match '+pattern);
 };
 await readUntil(secondary,/\n34 86\r?\n/);
 await run('term-write',primary,{data:"cat shared.txt; echo; ps -eo pid,sid,comm\r"});
 const before=await readUntil(primary,/\nshared marker\r?\n/);
 assert.doesNotMatch(before,/34 86/);
 await run('term-stop',secondary);
 await assert.rejects(run('term-read',secondary));
 await run('term-write',primary,{data:"ps -eo comm | grep -x sleep || echo clean-$((5+5))\r"});
 const after=await readUntil(primary,/\nclean-10\r?\n/);
 assert.doesNotMatch(after,/\nsleep\r?\n/);
 const next=(await run('term-add',primary)).key;
 await run('term-stop',primary);
 await assert.rejects(run('term-read',next));
 assert.equal(await run('term-status'),null);
});
