import {createHash} from 'node:crypto';
import {runTemplate} from './isolated-check.mjs';
import {viteCache,lockDigest} from './vite-cache.mjs';
const digest=value=>createHash('sha256').update(value).digest('hex');
const page='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tasks</title><link rel="stylesheet" href="./styles.css"></head><body><main id="app"></main><script type="module" src="./main.ts"></script></body></html>';
const css='body{font:16px system-ui;max-width:44rem;margin:8vh auto;padding:1rem;color:#17191e}input,button{font:inherit;padding:.6rem;margin:.3rem}li{padding:.5rem}button{cursor:pointer}';
export const originalServer="const http=require('node:http'),handler=require('./handler.cjs');const server=http.createServer((req,res)=>{res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(req.url==='/health'?{ok:true,nonce:process.env.RIVYTT_NONCE}:handler(req.url)));});server.listen(Number(process.env.PORT??3000),'127.0.0.1',()=>console.log(server.address().port));\n";
const server=String.raw`const http=require('node:http'),handler=require('./handler.cjs');
const server=http.createServer((req,res)=>{
  res.setHeader('Content-Type','application/json; charset=utf-8');
  if(req.method!=='GET'){
    res.setHeader('Allow','GET');res.statusCode=405;return res.end('{"error":"Method not allowed"}');
  }
  if(req.url==='/health')return res.end(JSON.stringify({ok:true,nonce:process.env.RIVYTT_NONCE}));
  if(req.url!=='/'){res.statusCode=404;return res.end('{"error":"Not found"}');}
  try{
    const value=handler('/');
    if(!value||typeof value!=='object'||Array.isArray(value)||typeof value.then==='function')throw Error();
    res.end(JSON.stringify(value));
  }catch{res.statusCode=500;res.end('{"error":"Invalid response"}');}
});
server.listen(Number(process.env.PORT??3000),'127.0.0.1',()=>console.log(server.address().port));
`;
const check=path=>"import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';test('Template entry',()=>{const file="+JSON.stringify(path)+";if(fs.existsSync(file))assert.ok(fs.readFileSync(file,'utf8').trim().length>10);});\n";
export const templates={
 vite:{entry:'main.ts',check:'checks/vite.test.mjs',seeds:{
   'index.html':page,'styles.css':css,'checks/vite.test.mjs':check('main.ts'),
   'package.json':JSON.stringify({private:true,type:'module',scripts:{dev:'vite',build:'vite build'},devDependencies:{vite:'8.4.5',typescript:'7.1.2'}},null,2)+'\n'},
   instruction:'Create a self-contained TypeScript task list in main.ts. Render in #app. Include an input with id task, a button with id add, and a list with id tasks. Each task must be an li containing a button with data-remove. Delete on click. Persist additions and deletions with localStorage. Use textContent for user text. No imports, network or dependencies. Keep below 5000 bytes.'},
 http:{entry:'handler.cjs',check:'checks/http.test.mjs',seeds:{
   'server.cjs':server,'checks/http.test.mjs':check('handler.cjs'),
   'README.md':'Run node server.cjs and open http://127.0.0.1:3000/. Health endpoint is /health. Set PORT to override.\n'},
   instruction:'Create handler.cjs. Export a synchronous function via module.exports accepting a URL path and returning a JSON object for /. The provided server handles /health. No files, imports, network or dependencies.'}
};
export function templateScope(t){
 return {readPaths:[],writePaths:[t.entry],checks:[t.check],finalChecks:[t.check],protectedPaths:Object.keys(t.seeds),maxParallel:1,allowDelete:false};
}
export async function buildTemplate(kind,text,directory,signal,fetch=false){
 const t=templates[kind];
 if(!t||typeof text!=='string'||Buffer.byteLength(text)>8192)throw Error('Invalid template entry');
 const files=[{path:t.entry,text}];
 if(kind==='http')files.push({path:'server.cjs',text:server});
 const archives=kind==='vite'?await viteCache(directory,signal,fetch):undefined;
 const result=await runTemplate(kind,files,archives,signal);
 if(!result.ok)return result;
 const bundle=kind==='vite'?{'index.html':page.replace('main.ts','app.js'),'styles.css':css,'app.js':result.js}:
  {'index.html':'<!doctype html><title>JSON response</title><h1>GET /</h1><pre></pre><script src="./app.js"></script>',
   'styles.css':'','app.js':"document.querySelector('pre').textContent="+JSON.stringify(JSON.stringify(result.response,null,2))+';'};
 if(Buffer.byteLength(bundle['app.js'])>8192)return {ok:false};
 return {ok:true,bundle,environment:result.environment};
}
export async function generateTemplate({kind,ask,context,compile,directory,signal,emit,interact}){
 const t=templates[kind],seen=new Set(),receipts=[];
 let previous,issue;
 for(let attempt=1;attempt<=3;attempt++){
   signal.throwIfAborted();
   emit({stage:'Template request '+attempt+' of 3'});
   const proposal=await ask({...context,starterInstructions:t.instruction+' Return exactly one task and one edit to '+t.entry+'. Use '+t.check+' as the only check.',previous,issue},signal);
   const draft=compile(proposal);
   if(!draft.plan)return {draft,receipts};
   if(draft.plan.tasks.length!==1||draft.plan.tasks[0].edits.length!==1)throw Error('One template entry required');
   const text=draft.plan.tasks[0].edits[0].after,candidate=digest(text);
   if(seen.has(candidate))throw Error('Template repeated an unsuccessful candidate.');
   seen.add(candidate);
   const start=performance.now(),result=await buildTemplate(kind,text,directory,signal,true);
   issue=!result.ok?'Template build or health probe failed.':kind==='vite'&&!await interact(result.bundle)?'Add a task and persist it after reload. Verify #task, #add, #tasks li, its button[data-remove] and persistent deletion.':undefined;
   const receipt={stage:kind==='vite'?'Vite build and persistence':'HTTP health and request',candidate,environment:result.environment,
     status:issue?'failed':'exited',ms:Math.round(performance.now()-start),version:1,lock:kind==='vite'?lockDigest:digest(server)};
   receipts.push(receipt);emit(receipt);
   if(!issue)return {draft,receipts};
   previous=text;
 }
 throw Error('Template repair budget exhausted.');
}
