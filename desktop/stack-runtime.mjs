import {randomUUID} from 'node:crypto';
import {terminalExec} from './isolated-check.mjs';

function services(nonce,aliases){
 const fs=require('node:fs'),http=require('node:http'),{spawn}=require('node:child_process');
 const state='/work/.rivytt-state',restart=state+'/restart';
 const log=value=>fs.writeFileSync(state+'/status',String(value).slice(0,1200));
 fs.mkdirSync(state,{recursive:true});
 fs.writeFileSync(restart,'0',{flag:'wx'});
 let backend,restarting=false,revision,js,build;
 function start(){
   backend=spawn(process.execPath,['--v8-pool-size=1','--permission','--allow-fs-read=/work','--allow-fs-read=/tools/node_modules',
     '--allow-fs-write='+state,'/work/server.cjs'],{env:{NODE_PATH:'/tools/node_modules',PORT:'4174',UV_THREADPOOL_SIZE:'1',RIVYTT_NONCE:nonce},stdio:['ignore','ignore','pipe']});
   backend.on('error',()=>log('Express startup failed.'));
   backend.stderr.on('data',chunk=>log(chunk));
   if(backend.pid)fs.writeFileSync(state+'/backend-pid',String(backend.pid));
 }
 function reload(){
   if(restarting)return;
   if(!backend||backend.exitCode!==null||backend.signalCode!==null){start();return;}
   restarting=true;
   backend.once('close',()=>{restarting=false;start();});
   backend.kill('SIGKILL');
 }
 for(const path of ['/work/server.cjs',restart])fs.watchFile(path,{interval:200},reload);
 start();
 const bundle=async key=>{
   if(revision===key&&js)return js;
   if(build)throw Error('Build in progress');
   build=(async()=>{
     const {build}=await import('/tools/node_modules/vite/dist/node/index.js');
     const result=await build({root:'/work',configFile:false,envFile:false,publicDir:false,cacheDir:'/tools/cache',logLevel:'silent',
       define:{'process.env.NODE_ENV':JSON.stringify('production')},resolve:{alias:aliases},
       build:{write:false,minify:true,lib:{entry:'/work/src/main.jsx',name:'RivyttApp',formats:['iife'],fileName:()=>'app.js'},
         rolldownOptions:{output:{inlineDynamicImports:true,entryFileNames:'app.js'}}}});
     const output=(Array.isArray(result)?result:[result]).flatMap(value=>value.output||[]);
     const chunks=output.filter(file=>file.type==='chunk');
     if(chunks.length!==1||!chunks[0].isEntry||Buffer.byteLength(chunks[0].code)>280*1024)
       throw Error('Unsupported bundle. '+output.map(file=>file.type+' '+file.fileName+(file.type==='chunk'?' '+Buffer.byteLength(file.code):'')).join(', '));
     if(output.some(file=>file.type==='asset'&&!file.fileName.endsWith('.LICENSE.txt')))
       throw Error('External assets are unsupported in this profile.');
     js=chunks[0].code;revision=key;return js;
   })();
   try{return await build;}finally{build=null;}
 };
 const frontend=http.createServer(async(req,res)=>{
   try{
     const url=req.url;
     let text;
     if(req.method!=='GET')throw Error();
     if(url==='/')text=fs.readFileSync('/work/index.html','utf8');
     else if(url==='/styles.css')text=fs.readFileSync('/work/styles.css','utf8');
     else if(/^\/app\.js\?r=[a-f0-9]{64}$/.test(url))text=await bundle(url.slice(10));
     else throw Error();
     res.setHeader('x-rivytt-nonce',nonce);res.end(text);
   }catch(error){log(error.message);res.writeHead(503).end();}
 });
 frontend.listen(4173,'127.0.0.1');
}

async function pull(){
 let raw='';
 for await(const chunk of process.stdin)raw+=chunk;
 const {nonce,route,body,revision}=JSON.parse(raw);
 async function request(port,path,opts,limit){
   const response=await fetch('http://127.0.0.1:'+port+path,{...opts,redirect:'error',signal:AbortSignal.timeout(6000)});
   if(!response.ok||port===4173&&response.headers.get('x-rivytt-nonce')!==nonce)throw Error();
   let size=0;const chunks=[];
   for await(const part of response.body){if((size+=part.length)>limit)throw Error();chunks.push(part);}
   return Buffer.concat(chunks).toString();
 }
 const health=JSON.parse(await request(4174,'/health',{},1024));
 if(health.nonce!==nonce)throw Error();
 if(route){
   if(route!=='/api/expenses')throw Error();
   const opts=body===undefined?{}:{method:'POST',headers:{'content-type':'application/json'},body};
   return console.log(JSON.stringify({body:await request(4174,route,opts,32768)}));
 }
 const results=await Promise.all(['/', '/styles.css','/app.js?r='+revision].map((path,i)=>request(4173,path,{},i===2?280*1024:16384)));
 console.log(JSON.stringify({bundle:{'index.html':results[0],'styles.css':results[1],'app.js':results[2]}}));
}

export async function launchStack(session){
 const nonce=randomUUID();
 const probe="const net=require('node:net');const sockets=[4173,4174].map(port=>net.createServer().on('error',()=>process.exit(1)).listen(port,'127.0.0.1'));Promise.all(sockets.map(s=>new Promise(r=>s.on('listening',r)))).then(()=>sockets.forEach(s=>s.close()));";
 const exec=(args,script,input)=>terminalExec(session.id,args,script,session.controller.signal,input);
 await exec([],probe).catch(()=>{throw Error('Private frontend or API port occupied.');});
 await exec([],"require('node:fs').symlinkSync('/tools/node_modules','/work/node_modules')");
 await exec(['-d'],'('+services.toString()+')('+JSON.stringify(nonce)+','+JSON.stringify(session.stackAliases)+')');
 session.stackNonce=nonce;
}

export async function stackResponse(session,{route,body},revision){
 try{
   const raw=await terminalExec(session.id,['-i'],'('+pull.toString()+')().catch(()=>process.exit(1))',
     session.controller.signal,JSON.stringify({nonce:session.stackNonce,route,body,revision}),10000);
   return JSON.parse(raw);
 }catch(error){
   if(route)throw error;
   const logs=await terminalExec(session.id,[],"try{process.stdout.write(require('node:fs').readFileSync('/work/.rivytt-state/status','utf8').slice(0,1200))}catch{}",session.controller.signal).catch(()=>'');
   return {logs:logs||'Waiting for the private React and Express services.'};
 }
}

export async function restartStackApi(session){
 const script="const fs=require('node:fs'),root='/work/.rivytt-state/',before=fs.readFileSync(root+'backend-pid','utf8');fs.writeFileSync(root+'restart',String(Date.now()));let n=0;const timer=setInterval(()=>{if(fs.readFileSync(root+'backend-pid','utf8')!==before){clearInterval(timer);return}if(++n>50)process.exit(1)},60);";
 await terminalExec(session.id,[],script,session.controller.signal);

}
