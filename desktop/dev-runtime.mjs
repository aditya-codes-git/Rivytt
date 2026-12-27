// Runs only inside the existing networkless Docker PTY. No host ports or mounts.
import {redact} from '../src/security.ts';
import {terminalExec} from './isolated-check.mjs';

function supervise(){
 const fs=require('node:fs'),{spawn}=require('node:child_process');
 const path='.rivytt-preview.log';
 let child,timer;
 function log(value){
   const text=String(value).slice(-2048);
   if(fs.existsSync(path)&&fs.statSync(path).size>8192)fs.truncateSync(path);
   fs.appendFileSync(path,text);
 }
 function start(){
   log('Starting server.cjs\n');
   child=spawn(process.execPath,['--permission','--allow-fs-read=/work','server.cjs'],
     {env:{PORT:'4173',HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
   let bytes=0;
   for(const stream of [child.stdout,child.stderr])stream.on('data',b=>{
     if((bytes+=b.length)<32768)log(b);
   });
   child.on('error',()=>log('Startup failed\n'));
   child.once('close',code=>log('Process ended '+code+'\n'));
 }
 fs.watch('/work',(_event,name)=>{
   if(!name||!/\.(c?js|mjs|html|css|json)$/.test(name))return;
   clearTimeout(timer);
   timer=setTimeout(()=>{
     if(child.exitCode===null&&child.signalCode===null){child.once('close',start);child.kill('SIGKILL');}
     else start();
   },180);
 });
 start();
}
async function bridge(){
 let raw='';
 for await(const part of process.stdin)raw+=part;
 const {route,body}=JSON.parse(raw);
 const request=async path=>{
   const response=await fetch('http://127.0.0.1:4173'+path,{signal:AbortSignal.timeout(1400),redirect:'error',
     ...(body!==undefined?{method:'POST',headers:{'content-type':'application/json'},body}:{})});
   if(!response.ok)throw Error();
   const chunks=[];let size=0;
   for await(const part of response.body){if((size+=part.length)>32768)throw Error();chunks.push(part);}
   return Buffer.concat(chunks).toString();
 };
 if(route)return console.log(JSON.stringify({body:await request(route)}));
 let logs='';
 try{logs=require('node:fs').readFileSync('.rivytt-preview.log','utf8').slice(-2048);}catch{}
 try{
   const [html,css,js]=await Promise.all(['/', '/styles.css','/app.js'].map(request));
   console.log(JSON.stringify({logs,bundle:{'index.html':html,'styles.css':css,'app.js':js}}));
 }catch{console.log(JSON.stringify({logs}));}
}
export async function developmentCommand(session,{action,route,body}){
 const exec=(args,script,input)=>terminalExec(session.id,args,script,session.controller.signal,input);
 if(action==='term-dev-start'){
   if(session.development)throw Error('Server already started.');
   session.development=true;
   await exec(['-d'],'('+supervise.toString()+')()');
   return true;
 }
 if(!session.development||action!=='term-dev-read')throw Error('No private server running.');
 if(route!==undefined&&(!/^\/api\/[a-zA-Z0-9_-]{1,64}$/.test(route)||typeof route!=='string'))throw Error('Unsupported private endpoint.');
 if(body!==undefined&&(!route||typeof body!=='string'||Buffer.byteLength(body)>8192))throw Error('Invalid private request.');
 if(session.reading>=4)throw Error('Too many preview requests.');
 session.reading=(session.reading||0)+1;
 try{
   const result=JSON.parse(await exec(['-i'],'('+bridge.toString()+')().catch(()=>process.exit(1))',JSON.stringify({route,body})));
   if(route)return result.body;
   return {bundle:result.bundle,logs:redact(result.logs).replace(/[\x00-\x09\x0b-\x1f\x7f]/g,'').slice(-1500)};
 }finally{session.reading--;}
}
