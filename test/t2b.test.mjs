import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {python,go,dependency,prepareWheel,runtimeInput,runtimeResult,wheelHash} from '../desktop/runtime-adapters.mjs';
import {diagnose,runCandidate,verifyRuntime} from '../desktop/isolated-check.mjs';
import {discoverAgent,validateExecutionContext} from '../desktop/project.mjs';
import fixture from './t2b-fixture.cjs';
const temp=()=>mkdtempSync(join(tmpdir(),'rivytt-t2b-'));
test('wheel broker refuses unknown pins, corrupt cache, redirects and oversized responses',async t=>{
 const root=temp(),signal=AbortSignal.timeout(10000);
 for(const text of ['six','six>=1','https://localhost/a.whl','-e .','six==1.17.0 --hash=sha256:'+wheelHash+'\nother'])
  assert.throws(()=>dependency([{path:'requirements.txt',text}]));
 let mode='redirect';
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   assert.equal(options.redirect,'error');
   assert.equal(options.credentials,'omit');
   return {url:mode==='redirect'?'https://localhost':url,status:200,body:[Buffer.alloc(mode==='overflow'?11051:11050)]};
 });
 for(mode of ['redirect','overflow','integrity']){
   await assert.rejects(prepareWheel(signal,root),/unavailable|size|integrity/);
   assert.deepEqual(readdirSync(root),[]);
 }
 const dir=join(root,'rivytt-wheels-v1');
 mkdirSync(dir);writeFileSync(join(dir,wheelHash),Buffer.alloc(11050));
 await assert.rejects(prepareWheel(signal,root),/integrity/);
});
for(const [lang,adapter] of [['python',python],['go',go]]){
 const {check,goal,setup}=fixture(lang);
 test(lang+' rejects missing or substituted runtime, empty results, path escapes and changed tests',()=>{
   const project=temp(),recipient={id:'fixture',generation:'test'};
   setup(project);
   const {selection,grant}=discoverAgent(project,goal,recipient);
   assert.equal(selection.writePaths.length,2);
   validateExecutionContext(project,selection,grant,recipient);
   writeFileSync(join(project,check),'modified');
   assert.throws(()=>validateExecutionContext(project,selection,grant,recipient));
   for(const inspection of [{code:1},{code:0,output:JSON.stringify([{Os:'linux',Architecture:'amd64',Id:'sha256:'+'b'.repeat(64),RepoDigests:['fake']}])}])
    assert.throws(()=>verifyRuntime(inspection,adapter.image),/Missing pinned/);
   assert.throws(()=>runtimeInput([{path:check,text:''},{path:'../escape',text:''}],check));
   assert.throws(()=>runtimeResult({output:'[]',status:'exited'},check));
 });
 test(lang+' real Docker denies missing imports, zero tests, network and cancellation',{skip:process.env.RIVYTT_CHECK_DOCKER!=='1',timeout:180000},async()=>{
   const signal=AbortSignal.timeout(170000),runtime=await diagnose(signal,adapter);
   const run=(text,abort=signal)=>runCandidate([{path:check,text}],check,runtime,abort,true);
   const py=lang==='python';
   const empty=py?'import unittest':'package invoice\n';
   const missing=py?'import absent_package':'package invoice\nimport _ "example.invalid/absent"';
   const network=py?'import unittest,socket\nclass T(unittest.TestCase):\n def test_network(self): socket.create_connection(("192.0.2.1",443),2)':
    'package invoice\nimport ("testing";"net")\nfunc TestBlocked(t *testing.T){_,e:=net.Dial("tcp","192.0.2.1:443");if e!=nil{t.Fatal(e)}}';
   for(const text of [empty,missing,network])
     await assert.rejects(run(text),/independent test|failed to load/i);
   const slow=py?'import time,subprocess\nsubprocess.Popen(["sleep","60"])\ntime.sleep(60)':
     'package invoice\nimport "testing"\nfunc TestWait(t *testing.T){select{}}';
   await assert.rejects(run(slow,AbortSignal.timeout(3500)),/cancel|abort|timeout/i);
 });
}
