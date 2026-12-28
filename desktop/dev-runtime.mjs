import {viteHotServer,nativeUpdate} from './vite-hot.mjs';
// Runs only inside the existing networkless Docker PTY. No host ports or mounts.
import {redact} from '../src/security.ts';
import {tree} from './private-tree.mjs';
import {viteCache,lockDigest,stackLockDigest,nextLockDigest} from './vite-cache.mjs';
import {launchStack,stackResponse,restartStackApi} from './stack-runtime.mjs';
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
async function install(){
 const fs=require('node:fs');
 let raw='';
 for await(const chunk of process.stdin)raw+=chunk;
 for(const [name,encoded] of JSON.parse(raw)){
   const target='/tools/node_modules/'+name;
   fs.mkdirSync(target,{recursive:true});
   require('node:child_process').execFileSync('/bin/tar',['-xz','--strip-components=1','-C',target],{input:Buffer.from(encoded,'base64')});
 }
}
async function viteServer(){
 const fs=require('node:fs');
 const {createServer}=await import('/tools/node_modules/vite/dist/node/index.js');
 const server=await createServer({configFile:false,envFile:false,publicDir:false,root:'/work',cacheDir:'/tools/cache',
   optimizeDeps:{noDiscovery:true,include:[]},logLevel:'silent',
   server:{host:'127.0.0.1',port:4173,strictPort:true,hmr:false,ws:false,cors:false,fs:{allow:['/work']}},
   plugins:[{name:'private-preview',configureServer(instance){
     instance.middlewares.use(async(req,res)=>{
       try{
         let text;
         if(req.url==='/')text=fs.readFileSync('index.html','utf8').replace(/(["'])(\.?\/)?main\.ts\1/, '$1./app.js$1');
         else if(req.url==='/styles.css')text=fs.readFileSync('styles.css','utf8');
         else if(req.url==='/app.js'){
           const source=fs.readFileSync('main.ts','utf8');
           if(/\b(?:import|export)\b/.test(source))throw Error();
           const mod=await instance.transformRequest('/main.ts?t='+Date.now());
           text=mod.code;
         }else {res.writeHead(404).end();return;}
         res.end(text);
       }catch{res.writeHead(500).end();}
     });
   }}]});
 await server.listen();
 fs.writeFileSync('.rivytt-preview.log','Vite ready on private loopback\n');
}
async function bridge(){
 let raw='';
 for await(const part of process.stdin)raw+=part;
 const {route,body,hot}=JSON.parse(raw);
 const request=async(path,limit=32768)=>{
   const response=await fetch('http://127.0.0.1:4173'+path,{signal:AbortSignal.timeout(1400),redirect:'error',
     ...(body!==undefined?{method:'POST',headers:{'content-type':'application/json'},body}:{})});
   if(!response.ok)throw Error();
   const chunks=[];let size=0;
   for await(const part of response.body){if((size+=part.length)>limit)throw Error();chunks.push(part);}
   return Buffer.concat(chunks).toString();
 };
 if(route)return console.log(JSON.stringify({body:await request(route)}));
 let logs='';
 try{logs=require('node:fs').readFileSync('.rivytt-preview.log','utf8').slice(-2048);}catch{}
 try{
   if(hot){
     const paths=['/','/styles.css','/main.ts','/@vite/client','/@vite/env','/__rivytt_hmr'];
     const [html,css,js,client,env,update]=await Promise.all(paths.map(path=>request(path,path==='/@vite/client'?96*1024:32768)));
     return console.log(JSON.stringify({logs,nativeUpdate:JSON.parse(update),bundle:{'index.html':html,'styles.css':css,'main.ts':js,'@vite/client':client,'@vite/env':env}}));
   }
   const [html,css,js]=await Promise.all(['/', '/styles.css','/app.js'].map(path=>request(path)));
   console.log(JSON.stringify({logs,bundle:{'index.html':html,'styles.css':css,'app.js':js}}));
 }catch{console.log(JSON.stringify({logs}));}
}
export async function developmentCommand(session,input){
 const {action,route,body}=input;
 const exec=(args,script,input)=>terminalExec(session.id,args,script,session.controller.signal,input);
 if(action==='term-dev-start'){
   if(session.next){
     if(session.development||session.vite?.lock!==nextLockDigest)throw Error('Next.js dependency lock changed.');
     const archives=await viteCache(session.vite.directory,session.controller.signal,false,'next');
     for(const [name,encoded] of archives){
       const target=JSON.stringify('/tools/node_modules/'+name);
       const script=`const target=${target};require('node:fs').mkdirSync(target,{recursive:true});
       const tar=require('node:child_process').spawn('/bin/tar',['-xz','--strip-components=1','-C',target],{stdio:['inherit','ignore','inherit']});
       tar.once('exit',code=>process.exitCode=code??1);`;
       await terminalExec(session.id,['-i'],script,session.controller.signal,Buffer.from(encoded,'base64'),35000);
     }
     session.development=true;return true;
   }
   if(session.development)throw Error('Server already started.');
   await exec([],"const s=require('node:net').createServer();s.on('error',()=>process.exit(1));s.listen(4173,'127.0.0.1',()=>s.close())").catch(()=>{throw Error('Private port 4173 already occupied. Stop the conflicting process.');});
   if(session.vite){
     if(session.vite.lock!==(session.stack?stackLockDigest:lockDigest))throw Error('Vite dependency lock changed.');
     const archives=await viteCache(session.vite.directory,session.controller.signal,false,session.stack);
     await exec(['-i'],'('+install.toString()+')()',JSON.stringify(archives));
     if(session.stack)await launchStack(session);
     else await exec(['-d'],'('+(session.vite.hot?viteHotServer:viteServer).toString()+')()');
   }else await exec(['-d'],'('+supervise.toString()+')()');
   session.development=true;
   return true;
 }
 if(session.development&&session.stack&&!session.next&&action==='term-dev-restart')return restartStackApi(session);
 if(session.development&&action==='term-dev-tree')return tree(session);
 if(session.development&&action==='term-dev-save')return tree(session,input);
 if(!session.development||action!=='term-dev-read')throw Error('No private server running.');
 if(route!==undefined&&(!/^\/api\/[a-zA-Z0-9_-]{1,64}$/.test(route)||typeof route!=='string'))throw Error('Unsupported private endpoint.');
 if(body!==undefined&&(!route||typeof body!=='string'||Buffer.byteLength(body)>8192))throw Error('Invalid private request.');
 if(session.reading>=4)throw Error('Too many preview requests.');
 session.reading=(session.reading||0)+1;
 try{
   const before=!route&&await tree(session);
   if(session.next){
     if(route)throw Error('Next.js export has no private API.');
     const {nextResponse}=await import('./next-runtime.mjs');
     const result=await nextResponse(session,before);
     if((await tree(session)).revision!==before.revision){session.nextExport=null;throw Error('Revision changed during Next.js export.');}
     return {...result,revision:before.revision,logs:redact(result.logs||'').slice(-1500)};
   }
   const result=session.stack?await stackResponse(session,input,before?.revision):JSON.parse(await exec(['-i'],'('+bridge.toString()+')().catch(()=>process.exit(1))',JSON.stringify({route,body,hot:session.vite?.hot===true})));
   if(route)return result.body;
   if((await tree(session)).revision!==before.revision)throw Error('Revision changed during preview.');
   return {revision:before.revision,bundle:result.bundle,hot:nativeUpdate(result.nativeUpdate),logs:redact(result.logs||'').replace(/[\x00-\x09\x0b-\x1f\x7f]/g,'').slice(-1500)};
 }finally{session.reading--;}
}
