import {createHash} from 'node:crypto';
import {terminalExec} from './isolated-check.mjs';
import {safeText} from '../src/security.ts';

export const fingerprint=files=>createHash('sha256').update(JSON.stringify(files.map(({path,text})=>[path,text]))).digest('hex');
// Executed inside the leased container. Only names approved at startup can be read.
function exchange(){
 const fs=require('node:fs'),{randomUUID,createHash}=require('node:crypto');
 const chunks=[];
 process.stdin.on('data',b=>chunks.push(b)).on('end',()=>{
   const {names,revision,path,text}=JSON.parse(Buffer.concat(chunks));
   function read(name){
     const fd=fs.openSync(name,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
     try{
       const s=fs.fstatSync(fd);
       if(!s.isFile()||s.nlink!==1||s.size>8192)throw Error();
       const bytes=Buffer.alloc(8193),size=fs.readSync(fd,bytes);
       if(s.size!==size)throw Error();
       return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes.subarray(0,size));
     }finally{fs.closeSync(fd);}
   }
   const snapshot=()=>names.map(name=>[name,read(name)]);
   const before=snapshot();
   if(path){
     if(!names.includes(path)||createHash('sha256').update(JSON.stringify(before)).digest('hex')!==revision)throw Error();
     const temp='.edit-'+randomUUID(),backup='.prior-'+randomUUID();
     fs.writeFileSync(temp,text,{flag:'wx'});
     fs.renameSync(path,backup);
     try{
       if(read(backup)!==before.find(([name])=>name===path)[1])throw Error();
       fs.linkSync(temp,path); // Never replace a concurrent terminal write.
       fs.unlinkSync(temp);
       fs.unlinkSync(backup);
     }catch(error){
       if(!fs.existsSync(path))fs.renameSync(backup,path);
       throw error;
     }
   }
   console.log(JSON.stringify(snapshot()));
 });
}
export async function tree(session,edit={}){
 if(session.saving)throw Error('Private save in progress. Retry shortly.');
 const names=session.names;
 if(!names?.length||names.length>8||names.some(p=>!/^[a-zA-Z][\w-]*\.(css|js|cjs|html|ts)$/.test(p)))throw Error('Invalid workspace manifest.');
 if(edit.path&&(!names.includes(edit.path)||typeof edit.text!=='string'||!safeText(edit.text)||Buffer.byteLength(edit.text)>8192))
   throw Error('Choose a tracked file and safe text up to 8 KiB.');
 if(edit.path)session.saving=true;
 try{
   const raw=await terminalExec(session.id,['-i'],'('+exchange.toString()+')()',session.controller.signal,
     JSON.stringify({names,path:edit.path,text:edit.text,revision:edit.revision}));
   const rows=JSON.parse(raw);
   if(rows.length!==names.length||rows.some(([p,t],i)=>p!==names[i]||typeof t!=='string'||!safeText(t)||Buffer.byteLength(t)>8192))throw Error();
   const files=rows.map(([path,text])=>({path,text}));
   const revision=fingerprint(files);
   session.revision=revision;
   return {files,revision};
 }catch{throw Error('Private revision conflict or unsafe file. Reload the private copy before saving.');}
 finally{if(edit.path)session.saving=false;}
}

