import {request} from 'node:http';
import {randomUUID} from 'node:crypto';
import {StringDecoder} from 'node:string_decoder';
import {stackPath} from './private-tree.mjs';
import {withTerminal} from './isolated-check.mjs';

// Only the verified private container ID reaches the engine. No caller-supplied URL.
function control(id,action,signal,rows,cols){
  if(!/^[a-f0-9]{64}$/.test(id))throw Error('Invalid terminal identity');
  const attach=action==='attach';
  const suffix=attach?'attach?stream=1&stdin=1&stdout=1&stderr=1':'resize?h='+rows+'&w='+cols;
  return new Promise((resolve,reject)=>{
    const req=request({method:'POST',socketPath:'//./pipe/dockerDesktopLinuxEngine'.replaceAll('/',String.fromCharCode(92)),
      path:'/v1.47/containers/'+id+'/'+suffix,agent:false,signal,headers:attach?{Connection:'Upgrade',Upgrade:'tcp'}:{}});
    const timer=setTimeout(()=>req.destroy(Error('Terminal connection timed out')),6000);
    req.on('error',error=>{clearTimeout(timer);reject(error);});
    req.on('upgrade',(response,socket,head)=>{
      clearTimeout(timer);
      if(!attach||response.statusCode!==101){socket.destroy();reject(Error('Unexpected terminal channel'));return;}
      socket.setTimeout(0);if(head.length)socket.unshift(head);resolve(socket);
    });
    req.on('response',res=>{
      clearTimeout(timer);res.resume();
      if(!attach&&res.statusCode===200)resolve();else reject(Error('Docker terminal unavailable ('+res.statusCode+')'));
    });
    req.end();
  });
}
export function terminals(leaseMs=600000){
 const sessions=new Map();
 async function open(task,files,vite,base,stack=false,stackAliases=[]){
   for(const [key,value] of sessions)if(value.closed&&!value.error)sessions.delete(key);
   if(sessions.has(task)||sessions.size>=2)throw Error('Terminal already open or capacity reached.');
   const controller=new AbortController(),signal=controller.signal;
   const state={controller,vite,stack,stackAliases,names:files.map(f=>f.path).filter(p=>stack?stackPath(p):!p.includes("/")&&/\.(html|css|js|cjs|ts)$/.test(p)),key:randomUUID(),text:'',offset:0,started:false};
   sessions.set(task,state);
   let ready;
   const connected=new Promise(resolve=>{ready=resolve;});
   let timer;
   const duration=Math.min(leaseMs,600000);
   const arm=()=>{clearTimeout(timer);state.expires=Date.now()+duration;timer=setTimeout(()=>controller.abort(),duration);};
   arm();
   state.renew=()=>{
     if(!stack||state.renewed||Date.now()>=state.expires||signal.aborted)throw Error('This lease cannot be renewed.');
     state.renewed=true;arm();return {expires:state.expires};
   };
   state.done=withTerminal(signal,async(id,prepare)=>{
     await prepare(files);
     if(base){
       const script=`const fs=require('node:fs'),old=${JSON.stringify(base)};
for(const {path,text} of old){
 const now=fs.readFileSync(path,'utf8');
 if(now!==text)console.log('--- '+path+'\\n- '+text+'\\n+ '+now);
}`;
       await prepare([{path:'.rivytt-diff.cjs',text:script}]);
     }
     const socket=await control(id,'attach',signal);
     state.socket=socket;state.id=id;
     const decoder=new StringDecoder('utf8');
     let bytes=0;
     await new Promise(resolve=>{
       function end(){socket.destroy();resolve();}
       socket.on('error',end);socket.once('close',end);signal.addEventListener('abort',end,{once:true});
       socket.on('data',chunk=>{
         bytes+=chunk.length;
         if(bytes>1048576){state.text+='\r\nOutput limit reached.';end();return;}
         const text=state.text+decoder.write(chunk);
         state.text=text.slice(-65536);state.offset+=text.length-state.text.length;
       });
       if(signal.aborted)return end();
       state.started=true;ready();socket.write('\r');
     });
   },!!vite,stack).catch(error=>{state.error=error.message;}).finally(()=>{
     clearTimeout(timer);state.closed=true;ready();
   });
   await connected;
   if(state.closed){sessions.delete(task);throw Error(state.error||'Terminal stopped during startup.');}
   return {key:state.key};
 }
 async function command(input){
   const {task,action,key,files=[],cursor=0,data,rows,cols}=input;
   if(action==='term-open')return open(task,files,input.vite,input.base,input.stack===true,input.stackAliases);
   const s=sessions.get(task);
   if(action==='term-status')return s?{key:s.key,closed:s.closed,error:s.error,development:!!s.development,revision:s.revision,expires:s.expires}:null;
   if(!s||s.key!==key)throw Error('Terminal expired. Reconnect to this task.');
   if(action==='term-stop'){
     s.controller.abort();await s.done;sessions.delete(task);
     if(s.error)throw Error(s.error);return true;
   }
   if(action==='term-read'){
     const reset=cursor<s.offset||cursor>s.offset+s.text.length;
     return {reset,revision:s.revision,text:s.text.slice(reset?0:cursor-s.offset),cursor:s.offset+s.text.length,closed:s.closed,error:s.error};
   }
   if(s.closed||!s.started||s.socket.destroyed)throw Error('Terminal closed.');
   if(action==='term-renew')return s.renew();
   if(action.startsWith('term-dev-')){
     const {developmentCommand}=await import('./dev-runtime.mjs');
     return developmentCommand(s,input);
   }
   if(action==='term-resize'){
     if(![rows,cols].every(n=>Number.isInteger(n)&&n>=2&&n<=500))throw Error('Invalid terminal size');
     await control(s.id,'resize',s.controller.signal,rows,cols);return true;
   }
   if(action!=='term-write'||typeof data!=='string'||Buffer.byteLength(data)>4096||s.socket.writableLength>16384)throw Error('Terminal input refused');
   s.socket.write(data);return true;
 }
 return {command,async close(){for(const s of sessions.values())s.controller.abort();await Promise.all([...sessions.values()].map(s=>s.done));sessions.clear();}};
}
