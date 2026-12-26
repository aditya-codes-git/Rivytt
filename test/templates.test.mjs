import {test} from 'node:test';
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {mkdtempSync,writeFileSync,readdirSync,readFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {buildTemplate} from '../desktop/templates.mjs';
import {viteCache,lockDigest} from '../desktop/vite-cache.mjs';
import {applyFolder} from '../desktop/folder.mjs';
import {loadDraft} from '../src/planner/cli.ts';
import {submitGit} from '../src/git/cli.ts';
test('offline cache rejects missing or damaged packages and refused fetches',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'rivytt-vite-')),signal=AbortSignal.timeout(5000);
 await assert.rejects(viteCache(dir,signal),/incomplete/);
 t.mock.method(globalThis,'fetch',async(_url,options)=>{assert.equal(options.redirect,'error');return {status:403};});
 await assert.rejects(viteCache(dir,signal,true),/unavailable/);
 writeFileSync(join(dir,'vite-'+lockDigest,'vite.tgz'),'broken');
 await assert.rejects(viteCache(dir,signal),/integrity/);
});
test('HTTP probe fails safely for crashes and cancellation, uses dynamic internal ports',{skip:process.env.RIVYTT_CHECK_DOCKER!=='1'},async()=>{
 const run=(text,signal=AbortSignal.timeout(20000))=>buildTemplate('http',text,'',signal);
 assert.equal((await run("throw Error('crash')")).ok,false);
 assert.equal((await run('module.exports=()=>null')).ok,false);
 const ok=await run('module.exports=()=>({hello:true});');
 assert.match(ok.bundle['app.js'],/hello/);
 await assert.rejects(run('module.exports=()=>{while(true){}}',AbortSignal.timeout(1500)),/abort|cancel|timeout/i);
});
test('publish a packaged template fixture and restore exact empty folder',{skip:!process.env.RIVYTT_TEMPLATE_DEMO,timeout:180000},async()=>{
 const id=process.env.RIVYTT_TEMPLATE_DEMO;
 assert.match(id,/^date-ui-[\w-]+$/);
 const root=resolve('.desktop',id),project=join(root,'calendar');
 const row=JSON.parse(readFileSync(join(root,'smoke-user-data','conversations-v1.json'))).conversations[0];
 assert.equal(row.project,project);assert.deepEqual(readdirSync(project),[]);
 const dir=row.draft.directory;assert.ok(dir.startsWith(join(root,'smoke-user-data','projects')+'\\'));
 const draft=loadDraft(join(dir,'draft.json')),state=join(dir,'test-run');
 submitGit(state,draft.repository,draft.plan,draft);
 const call=(action,args=[],code=0)=>{
   const r=spawnSync(process.execPath,['src/cli.ts','git',action,'--state',state,...args],{encoding:'utf8',timeout:80000,windowsHide:true});
   assert.equal(r.status,code,r.stderr||r.stdout);return JSON.parse(r.stdout);
 };
 assert.equal(call('work',[],3).state,'review_required');
 const packet=call('review',['--task','app']),file=join(dir,'receipt.json');
 assert.ok(packet.diff.includes(draft.plan.tasks[0].edits[0].path));
 writeFileSync(file,JSON.stringify({task:'app',commit:packet.commit,packetHash:packet.packetHash,reviewer:'Fixture',verdict:'approved',notes:'Fixture verified exact entry path and private template checks.'}));
 call('review',['--task','app','--receipt',file]);const gate=call('work',[],3);
 assert.equal(gate.state,'approval_required');call('approve',['--commit',gate.commit]);const published=call('work');
 assert.deepEqual(readdirSync(project),[]);
 applyFolder(dir,state,project,published.commit);
 assert.equal(readFileSync(join(project,draft.plan.tasks[0].edits[0].path),'utf8'),draft.plan.tasks[0].edits[0].after);
 applyFolder(dir,state,project,published.commit,true);
 assert.deepEqual(readdirSync(project),[]);
});

import {runTemplate} from '../desktop/isolated-check.mjs';
import {templates} from '../desktop/templates.mjs';
test('real loopback collision stays private and dynamic port succeeds alongside it',{skip:process.env.RIVYTT_CHECK_DOCKER!=='1'},async()=>{
  const text=[
    "const net=require('node:net'),first=net.createServer(),second=net.createServer();",
    "first.listen(0,'127.0.0.1',()=>{",
    "second.on('error',e=>{if(e.code!=='EADDRINUSE'||!first.listening)process.exit(2);",
    templates.http.seeds['server.cjs'],
    "});second.listen(first.address().port,'127.0.0.1');});"
  ].join('\n');
  const result=await runTemplate('http',[{path:'server.cjs',text},{path:'handler.cjs',text:"module.exports=()=>({ok:true})"}],undefined,AbortSignal.timeout(15000));
  assert.equal(result.response?.ok,true);
});
