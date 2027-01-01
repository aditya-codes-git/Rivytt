import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {checkSnapshot} from '../desktop/context.mjs';
import workspace from '../desktop/workspace.cjs';
import {isolatedCheck,verifyContainer} from '../desktop/isolated-check.mjs';

const check='one.test.cjs',paths=['index.js'],id='a',version=1;
const review={action:'check-review',version,id,paths,check};
function project(){
  const repository=mkdtempSync(join(tmpdir(),'rivytt-check-'));
  writeFileSync(join(repository,check),"console.log(require('./index.js'))");
  writeFileSync(join(repository,paths[0]),'module.exports=42');
  writeFileSync(join(repository,'.env'),'private');
  return repository;
}
test('isolated inputs reject excluded paths, traversal, duplicates, oversize and sensitive names',()=>{
  const root=project();
  assert.equal(checkSnapshot(root,paths,check).length,2);
  for(const names of [['../index.js'],['.env'],[check]])assert.throws(()=>checkSnapshot(root,names,check));
  assert.throws(()=>checkSnapshot(root,paths,check,paths));
  writeFileSync(join(root,paths[0]),'x'.repeat(8193));
  assert.throws(()=>checkSnapshot(root,paths,check));
});
test('approval single-use, versioned, tied to revision and cancelled before late success',async()=>{
  const row={id,project:'fixture'};let release;
  const call=workspace({conversations:{rows:[row],get:()=>row,save(){}},operation:async input=>{
    if(input.action==='check-review')return {digest:'one'};
    return new Promise(resolve=>{release=()=>resolve({receipt:{status:'exited'}});});
  }});
  for(const extra of [{version:2},{version:undefined},{executable:'other'}])await assert.rejects(call({...review,...extra}));
  const approve=async()=>({id,version,action:'check-run',token:(await call(review)).token});
  const stale=await approve();row.contextRevision=1;
  await assert.rejects(call(stale),/expired/);
  const run=await approve(),pending=call(run);
  await assert.rejects(call(run),/busy/);
  await call({id,version,action:'check-stop'});release();
  await assert.rejects(pending,/abort/i);
  assert.equal(row.lastCheck.status,'unconfirmed');
  await assert.rejects(call(run),/expired/);
});
test('unsafe container state cannot start',()=>{
  assert.throws(()=>verifyContainer({Id:'id',Image:'image',State:{Status:'created'},Config:{User:'0'},HostConfig:{Privileged:true}},'id','image'),/isolation/);
});
test('real Docker isolation, owner preservation, stale approval, flood and cancellation',{skip:process.env.RIVYTT_CHECK_DOCKER!=='1'},async()=>{
  const repository=project(),file=join(repository,check);
  const run=async(text,expected,abort=false)=>{
    writeFileSync(file,text);
    const controller=new AbortController(),{signal}=controller;
    const grant=await isolatedCheck({...review,repository},signal);
    if(abort)setTimeout(()=>controller.abort(),2000).unref();
    const result=isolatedCheck({...review,repository,action:'check-run',digest:grant.digest},signal);
    if(expected)await assert.rejects(result,expected);
    else assert.equal((await result).output.trim(),'42');
    assert.equal(readFileSync(file,'utf8'),text);
    assert.equal(readFileSync(join(repository,paths[0]),'utf8'),'module.exports=42');
  };
  await run(readFileSync(file,'utf8'));
  const grant=await isolatedCheck({...review,repository},AbortSignal.timeout(30000));
  writeFileSync(file,'process.exit(0)');
  await assert.rejects(isolatedCheck({...review,repository,action:'check-run',digest:grant.digest},AbortSignal.timeout(30000)),/changed/);
  await run("console.log('z'.repeat(65536))",/limit/);
  await run('setInterval(()=>{},1000)',/cancel|abort/i,true);
});

import {boundaryTest} from '../desktop/isolated-check.mjs';
import {execFileSync} from 'node:child_process';
test('Linux profile without Node permissions fences root, socket and network and removes detached descendant',{skip:process.env.RIVYTT_CHECK_DOCKER!=='1'},async()=>{
  let id;
  const result=await boundaryTest(AbortSignal.timeout(30000),value=>id=value);
  assert.equal(result.output.trim(),'boundary-ok');
  assert.match(id,/^[a-f0-9]{64}$/);
  assert.equal(execFileSync('docker',['--host','npipe:////./pipe/dockerDesktopLinuxEngine','ps','-aq','--filter','id='+id],{encoding:'utf8'}).trim(),'');
});
