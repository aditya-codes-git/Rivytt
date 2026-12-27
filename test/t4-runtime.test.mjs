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
