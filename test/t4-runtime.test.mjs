import test from 'node:test';
import assert from 'node:assert/strict';
import {terminals} from '../desktop/terminal.mjs';
import {lockDigest} from '../desktop/vite-cache.mjs';
import {templates} from '../desktop/templates.mjs';
import {setTimeout as sleep} from 'node:timers/promises';
const docker=process.env.RIVYTT_CHECK_DOCKER==='1';
const source={'index.html':templates.vite.seeds['index.html'],'styles.css':'body{color:black}','main.ts':"const label:string='Before';document.body.textContent=label;"};
const files=Object.entries(source).map(([path,text])=>({path,text}));
test('Vite loopback shares private edits, detects stale writes and stops',{timeout:100000,skip:!docker||!process.env.RIVYTT_TEST_CACHE},async t=>{
 const terminal=terminals();t.after(()=>terminal.close());
 const task='vite',vite={directory:process.env.RIVYTT_TEST_CACHE,lock:lockDigest};
 const {key}=await terminal.command({action:'term-open',task,files,base:files,vite});
 const run=(action,data={})=>terminal.command({action,task,key,...data});
 await run('term-dev-start');
 async function ready(marker){
  for(let i=0;i<14;i++){
   const result=await run('term-dev-read');
   if(result.bundle?.['app.js'].includes(marker))return result;
   await sleep(250);
  }
  throw Error('Vite did not render '+marker);
 }
 const initial=await ready('Before');
 assert.match(initial.bundle['index.html'],/app.js/);
 const saved=await run('term-dev-save',{path:'main.ts',revision:initial.revision,text:source['main.ts'].replace('Before','Edited')});
 assert.equal((await ready('Edited')).revision,saved.revision);
 await assert.rejects(run('term-dev-save',{path:'main.ts',revision:initial.revision,text:'stale'}),/conflict/);
 await assert.rejects(run('term-dev-save',{path:'../outside',revision:saved.revision,text:'bad'}));
 await run('term-write',{data:"node .rivytt-diff.cjs\r"});
 await sleep(350);
 assert.match((await run('term-read')).text,/Edited/);
 await run('term-stop');
 assert.equal(await run('term-status'),null);
});
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {viteCache} from '../desktop/vite-cache.mjs';
import {prepareCopy,editCopy} from '../desktop/dev-copy.cjs';

test('offline cache, manifest and external lock fail closed',async()=>{
 const project=mkdtempSync(join(tmpdir(),'rivytt-lock-'));
 const signal=AbortSignal.timeout(5000);
 await assert.rejects(viteCache(project,signal),/incomplete/);
 writeFileSync(join(project,'vite-'+lockDigest,'vite.tgz'),'broken');
 await assert.rejects(viteCache(project,signal),/integrity mismatch/);
 for(const [path,text] of Object.entries(source))writeFileSync(join(project,path),text);
 writeFileSync(join(project,'package.json'),'{}');
 await assert.rejects(prepareCopy({project},{},'vite'),/pinned/);
 writeFileSync(join(project,'package.json'),templates.vite.seeds['package.json']);
 writeFileSync(join(project,'yarn.lock'),'external');
 await assert.rejects(prepareCopy({project},{},'vite'),/External/);
});

test('a terminal edit during worker approval prevents dispatch',async()=>{
 let revision='first';
 const services={profiles:()=>({test:{account:'fixture'}}),confirm:async()=>{revision='second';return true;},
   core:{effect:(_,__,fn)=>fn()},operation:()=>assert.fail('stale provider dispatch')};
 const entry={copy:{check(){}},tree:async()=>({revision,files})};
 await assert.rejects(editCopy({},services,entry,{op:'worker',profile:'test',requestId:'123',revision,path:'main.ts',text:'Edit'},()=>true),/changed before dispatch/);
});

test('port conflict, stale shell edits, links, reconnect and expiry',{skip:!docker,timeout:35000},async t=>{
 const service=terminals(16000),task='expiry';t.after(()=>service.close());
 const {key}=await service.command({action:'term-open',task,files});
 const cmd=(action,data={})=>service.command({action,task,key,...data});
 assert.equal((await cmd('term-status')).key,key);
 await cmd('term-write',{data:"node -e \"require('net').createServer().listen(4173,'127.0.0.1',()=>console.log(237*91));setTimeout(()=>process.exit(),2200)\" &\r"});
 for(let i=0;i<40&&!((await cmd('term-read')).text.includes('21567'));i++)await sleep(100);
 assert.match((await cmd('term-read')).text,/21567/);
 await assert.rejects(cmd('term-dev-start'),/occupied/);
 await sleep(2300);
 await cmd('term-dev-start');
 const initial=await cmd('term-dev-tree');
 await cmd('term-write',{data:'echo shell > main.ts\r'});
 await sleep(300);
 await assert.rejects(cmd('term-dev-save',{revision:initial.revision,path:'main.ts',text:'old'}),/conflict/);
 assert.match((await cmd('term-dev-tree')).files.find(f=>f.path==='main.ts').text,/shell/);
 await cmd('term-write',{data:'ln -sf styles.css main.ts\r'});
 await sleep(350);
 await assert.rejects(cmd('term-dev-tree'),/unsafe/);
 for(let i=0;i<100&&!(await cmd('term-status')).closed;i++)await sleep(250);
 assert.equal((await cmd('term-status')).closed,true);
 await assert.rejects(cmd('term-write',{data:'x'}),/closed/);
 await cmd('term-stop').catch(e=>assert.match(e.message,/abort|cancel/i));
 assert.equal(await cmd('term-status'),null);
});
