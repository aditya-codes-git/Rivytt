import {fork,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,readdirSync,statSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {Journal} from '../src/scheduler/journal.ts';
import {DatabaseSync} from 'node:sqlite';

// Exercise real desktop IPC with a synthetic, idle journal. Compare equal windows.
const root=mkdtempSync(resolve('.desktop/idle-')),db=join(root,'idle.sqlite');
const journal=new Journal(db);
const runtime=fork(new URL('../desktop/runtime.mjs',import.meta.url),['db',db],{
 env:{SystemRoot:process.env.SystemRoot,TEMP:process.env.TEMP},execArgv:[]
});
const disk=()=>readdirSync(root).reduce((n,f)=>n+statSync(join(root,f)).size,0);
const memory=()=>process.platform==='win32'?Number(execFileSync('powershell.exe',['-NoProfile','-Command',
 '(Get-Process -Id '+runtime.pid+').WorkingSet64'],{windowsHide:true})):undefined;
try{
 const [{url}]=await once(runtime,'message',{signal:AbortSignal.timeout(8000)});
 assert.equal(new URL(url).hostname,'127.0.0.1');
 const read=async()=>{
   const response=await fetch(url+'/api/runs',{redirect:'error',signal:AbortSignal.timeout(2000)});
   assert.equal(response.status,200);await response.json();
 };
 await read();await delay(400);
 for(const interval of [1500,5000]){
   let events=0,reads=0;
   const count=m=>{if(m.changed)events++};
   const bytes=disk(),before=memory();
   runtime.on('message',count);
   const start=performance.now();
   for(let t=interval;t<=10500;t+=interval){
     await delay(Math.max(0,start+t-performance.now()));await read();reads++;
   }
   await delay(Math.max(0,start+10900-performance.now()));
   runtime.off('message',count);
   console.log({interval,reads,events,before,after:memory(),growth:disk()-bytes});
   assert.equal(events,0);
 }
 const update=once(runtime,'message',{signal:AbortSignal.timeout(2000)});
 const writer=new DatabaseSync(db),start=performance.now();
 writer.exec('CREATE TABLE idle_probe(value INTEGER)');writer.close();
 assert.ok((await update)[0].changed);
 console.log('write notice ms',Math.round(performance.now()-start));
}finally{
 if(runtime.connected)runtime.send('close');
 journal.close();
}
