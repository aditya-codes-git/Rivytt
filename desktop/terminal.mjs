import {request} from 'node:http';
import {randomUUID} from 'node:crypto';
import {StringDecoder} from 'node:string_decoder';
import {nextPath,stackPath} from './private-tree.mjs';
import {terminalExec,withTerminal} from './isolated-check.mjs';

// Routes are composed only from engine-issued identities and validated sizes.
const identity=id=>/^[a-f0-9]{64}$/.test(id);
const pipe='//./pipe/dockerDesktopLinuxEngine'.replaceAll('/',String.fromCharCode(92));
function engine(path,signal,{upgrade=false,body}={}){
  return new Promise((resolve,reject)=>{
    const payload=body===undefined?undefined:JSON.stringify(body);
    const headers=upgrade?{Connection:'Upgrade',Upgrade:'tcp'}:{};
    if(payload)Object.assign(headers,{'Content-Type':'application/json','Content-Length':Buffer.byteLength(payload)});
    const req=request({method:'POST',socketPath:pipe,path:'/v1.47'+path,agent:false,signal,headers});
    const timer=setTimeout(()=>req.destroy(Error('Terminal connection timed out')),6000);
    req.on('error',error=>{clearTimeout(timer);reject(error);});
    req.on('upgrade',(response,socket,head)=>{
      clearTimeout(timer);
      if(!upgrade||response.statusCode!==101){socket.destroy();reject(Error('Unexpected terminal channel'));return;}
      socket.setTimeout(0);if(head.length)socket.unshift(head);resolve(socket);
    });
    req.on('response',res=>{
      if(upgrade||res.statusCode!==200&&res.statusCode!==201&&res.statusCode!==204){
        clearTimeout(timer);res.resume();reject(Error('Docker terminal unavailable ('+res.statusCode+')'));return;
      }
      let text='';
      res.setEncoding('utf8');
      res.on('data',chunk=>{text+=chunk;if(text.length>4096)req.destroy(Error('Oversized terminal response'));});
      res.once('error',reject);
      res.once('end',()=>{clearTimeout(timer);resolve(text);});
    });
    req.end(payload);
  });
}
function monitor(session,channel,socket,ready){
 const signal=session.controller.signal;
 const decoder=new StringDecoder('utf8');
 let bytes=0;
 channel.socket=socket;
 return new Promise(resolve=>{
   const end=()=>{
     signal.removeEventListener('abort',end);
     if(channel!==session)channel.closed=true;
     socket.destroy();resolve();
   };
   socket.on('error',end);socket.once('close',end);signal.addEventListener('abort',end,{once:true});
   socket.on('data',chunk=>{
     if((bytes+=chunk.length)>1048576){channel.error='Output limit reached.';end();return;}
     const text=channel.text+decoder.write(chunk);
     channel.text=text.slice(-65536);channel.offset+=text.length-channel.text.length;
   });
   if(signal.aborted)return end();
   channel.started=true;ready();socket.write('\r');
 });
}
async function stopShell(session,channel){
 // Reap this exec PTY session only. Docker gives each TTY a separate Linux session.
 const script=`const fs=require('node:fs');
 const marker=Buffer.from('RIVYTT_PTY='+${JSON.stringify(channel.key)}+'\\0');
 const entries=()=>fs.readdirSync('/proc').filter(name=>/^\\d+$/.test(name));
 const sid=pid=>fs.readFileSync('/proc/'+pid+'/stat','utf8').split(') ').at(-1).split(' ')[3];
 const leader=entries().find(pid=>{try{return sid(pid)===pid&&fs.readFileSync('/proc/'+pid+'/environ').includes(marker)}catch{return false}});
 if(leader&&Number(leader)>1){
   for(const pid of entries())try{if(sid(pid)===leader)process.kill(Number(pid),'SIGKILL')}catch{}
 }`;
 await terminalExec(session.id,[],script,session.controller.signal);
 channel.socket.destroy();
}

export function terminals(leaseMs=600000){
 const sessions=new Map();
 async function open(task,files,vite,base,stack=false,stackAliases=[],next=false){
   for(const [key,value] of sessions)if(value.closed&&!value.error)sessions.delete(key);
   if(sessions.has(task)||sessions.size>=2)throw Error('Terminal already open or capacity reached.');
   const controller=new AbortController(),signal=controller.signal;
   const state={controller,vite,stack,next,stackAliases,names:files.map(f=>f.path).filter(p=>next?nextPath(p):stack?stackPath(p):!p.includes("/")&&/\.(html|css|js|cjs|ts)$/.test(p)),key:randomUUID(),shells:new Map(),text:'',offset:0,started:false};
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
     if(!identity(id))throw Error('Invalid terminal identity');
     const socket=await engine('/containers/'+id+'/attach?stream=1&stdin=1&stdout=1&stderr=1',signal,{upgrade:true});
     state.id=id;
     await monitor(state,state,socket,ready);
   },!!vite,stack,next).catch(error=>{state.error=error.message;}).finally(()=>{
     clearTimeout(timer);state.closed=true;ready();
   });
   await connected;
   if(state.closed){sessions.delete(task);throw Error(state.error||'Terminal stopped during startup.');}
   return {key:state.key};
 }
 async function command(input){
   const {task,action,key,files=[],cursor=0,data,rows,cols}=input;
   if(action==='term-open')return open(task,files,input.vite,input.base,input.stack===true,input.stackAliases,input.next===true);
   const s=sessions.get(task);
   if(action==='term-status')return s?{key:s.key,closed:s.closed,error:s.error,development:!!s.development,multi:!!s.stack,revision:s.revision,expires:s.expires,
     ...(s.shells.size?{shells:[...s.shells.values()].map(({key,closed})=>({key,closed}))}:{})}:null;
   const channel=s?.key===key?s:s?.shells.get(key);
   if(!channel)throw Error('Terminal expired. Reconnect to this task.');
   if(action==='term-add'){
     if(channel!==s||!s.stack||s.closed||!s.started||s.controller.signal.aborted||s.shells.size>=1||s.adding||!identity(s.id))
       throw Error('A second shell requires an active stack workspace with a free terminal slot.');
     const shell={key:randomUUID(),text:'',offset:0};
     const signal=s.controller.signal;
     s.adding=true;
     try{
       const result=JSON.parse(await engine('/containers/'+s.id+'/exec',signal,{body:{
         AttachStdin:true,AttachStdout:true,AttachStderr:true,Tty:true,WorkingDir:'/work',
         Env:['HOME=/work','TERM=xterm-256color','PATH=/usr/local/bin:/usr/bin:/bin','RIVYTT_PTY='+shell.key],
         Cmd:['/usr/bin/timeout','-k','1','1200','/bin/sh','-i']
       }}));
       if(!identity(result.Id))throw Error('Invalid exec terminal identity.');
       shell.exec=result.Id;
       const socket=await engine('/exec/'+shell.exec+'/start',signal,{upgrade:true,body:{Detach:false,Tty:true}});
       if(signal.aborted){socket.destroy();signal.throwIfAborted();}
       s.shells.set(shell.key,shell);
       void monitor(s,shell,socket,()=>{});
       return {key:shell.key};
     }finally{s.adding=false;}
   }
   if(action==='term-stop'){
     if(channel!==s){
       if(!s.closed&&!s.controller.signal.aborted)await stopShell(s,channel);
       s.shells.delete(key);return true;
     }
     s.controller.abort();await s.done;sessions.delete(task);
     if(s.error)throw Error(s.error);return true;
   }
   if(action==='term-read'){
     const reset=cursor<channel.offset||cursor>channel.offset+channel.text.length;
     return {reset,revision:s.revision,text:channel.text.slice(reset?0:cursor-channel.offset),cursor:channel.offset+channel.text.length,
       closed:channel.closed||s.closed,error:channel.error||s.error};
   }
   if(s.closed||channel.closed||!channel.started||channel.socket.destroyed)throw Error('Terminal closed.');
   if(channel===s&&action==='term-renew')return s.renew();
   if(channel===s&&action.startsWith('term-dev-')){
     const {developmentCommand}=await import('./dev-runtime.mjs');
     return developmentCommand(s,input);
   }
   if(action==='term-resize'){
     if(![rows,cols].every(n=>Number.isInteger(n)&&n>=2&&n<=500))throw Error('Invalid terminal size');
     await engine((channel===s?'/containers/'+s.id:'/exec/'+channel.exec)+'/resize?h='+rows+'&w='+cols,s.controller.signal);return true;
   }
   if(action!=='term-write'||typeof data!=='string'||Buffer.byteLength(data)>4096||channel.socket.writableLength>16384)throw Error('Terminal input refused');
   channel.socket.write(data);return true;
 }
 return {command,async close(){for(const s of sessions.values())s.controller.abort();await Promise.all([...sessions.values()].map(s=>s.done));sessions.clear();}};
}
