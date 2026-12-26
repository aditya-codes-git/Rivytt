import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {diagnose} from '../desktop/isolated-check.mjs';
import {reconcileLeases} from '../desktop/check-leases.mjs';
import {checkSnapshot} from '../desktop/context.mjs';
const scratch=()=>mkdtempSync(join(tmpdir(),'rivytt-lease-'));
test('CRLF bytes stay exact and check paths must match case',()=>{
 const root=scratch();
 writeFileSync(join(root,'Sample.test.cjs'),'console.log(42)\r\n');
 assert.equal(checkSnapshot(root,[],'Sample.test.cjs')[0].text,'console.log(42)\r\n');
 assert.throws(()=>checkSnapshot(root,[],'sample.test.cjs'),/excluded/);
});
test('refuse mismatched ownership before rm',async()=>{
 const dir=process.env.RIVYTT_CHECK_LEASES=scratch();
 writeFileSync(join(dir,'rivytt-'+'a'.repeat(36)+'.999999.lease'),'');
 const calls=[];
 await assert.rejects(reconcileLeases(async args=>{
   calls.push(args[0]);
   return {code:0,output:args[0]==='ps'?'a'.repeat(64):'[{"Name":"wrong"}]'};
 },'image'),/ownership/);
 assert.deepEqual(calls,['ps','container']);
});
test('worker loss immediately after create is reconciled on next diagnosis',{skip:process.env.RIVYTT_CHECK_DOCKER!=='1',timeout:35000},async t=>{
 const dir=process.env.RIVYTT_CHECK_LEASES=scratch();
 const child=spawn(process.execPath,['--input-type=module','-e',
  "import {boundaryTest} from './desktop/isolated-check.mjs';await boundaryTest(AbortSignal.timeout(20000),id=>{process.stdout.write(id);Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,10000)})"],
  {env:process.env,windowsHide:true,stdio:['ignore','pipe','inherit']});
 t.after(()=>{if(child.exitCode===null&&!child.killed)child.kill();});
 const [chunk]=await once(child.stdout,'data',{signal:AbortSignal.timeout(16000)});
 const id=String(chunk);assert.match(id,/^[a-f0-9]{64}$/);
 const exit=once(child,'exit');child.kill();await exit;
 assert.equal(readdirSync(dir).length,1);
 await diagnose(AbortSignal.timeout(10000));
 assert.deepEqual(readdirSync(dir),[]);
 assert.equal(execFileSync('docker',['--host','npipe:////./pipe/dockerDesktopLinuxEngine','ps','-aq','--filter','id='+id],{encoding:'utf8'}).trim(),'');
});
