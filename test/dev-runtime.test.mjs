import test from 'node:test';
import assert from 'node:assert/strict';
import {terminals} from '../desktop/terminal.mjs';
import {webSeeds} from '../desktop/node-web.mjs';

test('dev server shares only its leased shell, rebuilds, proxies JSON and stops',{timeout:50000,skip:process.env.RIVYTT_CHECK_DOCKER!=='1'},async t=>{
 const terminal=terminals();t.after(()=>terminal.close());
 const source={...webSeeds,'api.cjs':'module.exports=rows=>rows;','ui.cjs':"module.exports={title:'Before'};"};
 const {key}=await terminal.command({action:'term-open',task:'A',files:Object.entries(source).map(([path,text])=>({path,text}))});
 const run=(action,data={})=>terminal.command({task:'A',key,action,...data});
 await run('term-dev-start');
 async function ready(marker){
   for(let i=0;i<10;i++){
     const r=await run('term-dev-read');
     if(r.bundle?.['app.js'].includes(marker))return r;
     await new Promise(r=>setTimeout(r,250));
   }
   assert.fail('Server did not serve '+marker);
 }
 assert.match((await ready('Before')).logs,/Starting/);
 await assert.rejects(run('term-dev-read',{task:'B'}));
 await assert.rejects(run('term-dev-read',{route:'/api/../server.cjs'}));
 const result=await run('term-dev-read',{route:'/api/expenses',body:'{"rows":[],"min":0}'});
 assert.deepEqual(JSON.parse(result),[]);
 await run('term-write',{data:"echo \"module.exports={title:'After'};\" > ui.cjs\r"});
 await ready('After');
 await run('term-stop');
 await assert.rejects(run('term-dev-read'));
});
