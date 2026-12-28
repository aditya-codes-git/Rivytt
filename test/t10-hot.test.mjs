import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {terminals} from '../desktop/terminal.mjs';
import {templates} from '../desktop/templates.mjs';
import {lockDigest} from '../desktop/vite-cache.mjs';

import {hotSource} from './fixtures/t10-hot-source.mjs';

const cache=process.env.RIVYTT_TEST_CACHE;
test('Vite emits native module and CSS updates in the networkless workspace',{skip:!cache||process.env.RIVYTT_CHECK_DOCKER!=='1',timeout:60000},async t=>{
 const terminal=terminals();t.after(()=>terminal.close());
 const task='hot';
 const files=['index.html','styles.css','main.ts'].map(path=>({path,text:path==='main.ts'?hotSource:templates.vite.seeds[path]}));
 const {key}=await terminal.command({task,files,action:'term-open',vite:{directory:cache,lock:lockDigest,hot:true}});
 const run=(action,data)=>terminal.command({action,task,key,...data});
 await run('term-dev-start');
 async function readUntil(match){
   let result;
   for(let i=0;i<15;i++){
     result=await run('term-dev-read');
     if(match(result))return result;
     await delay(150);
   }
   assert.fail(JSON.stringify({logs:result.logs,hot:result.hot,paths:Object.keys(result.bundle||{})}));
 }
 const first=await readUntil(result=>result.bundle);
 assert.match(first.bundle['@vite/client'],/rivytt:vite/);
 assert.match(first.bundle['@vite/client'],/^import "\/@vite\/env"/);
 assert.match(first.bundle['main.ts'],/createHotContext/);
 await run('term-dev-save',{revision:first.revision,path:'main.ts',text:hotSource.replace('Private hot counter','Updated counter')});
 const second=await readUntil(result=>result.hot?.message.updates.some(update=>update.type==='js-update'));
 assert.equal(second.bundle['index.html'],first.bundle['index.html']);
 assert.match(second.bundle['main.ts'],/Updated counter/);
 await run('term-dev-save',{revision:second.revision,path:'styles.css',text:'body{color:rgb(20,40,60)}'});
 await readUntil(result=>result.hot?.message.updates.some(update=>update.type==='css-update'));
});
