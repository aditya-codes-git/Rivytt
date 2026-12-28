import {createHash} from 'node:crypto';
import {terminalExec} from './isolated-check.mjs';
import {safeText} from '../src/security.ts';

export const stackPath=path=>/^(?:index\.html|styles\.css|server\.cjs|(?:src|packages\/[a-z][\w-]*\/src)(?:\/[a-zA-Z][\w-]*){0,4}\/[a-zA-Z][\w-]*\.(?:jsx?|tsx?|css|cjs|mjs))$/.test(path);
export const nextPath=path=>/^(?:pages\/index\.jsx|pages\/_app\.jsx|(?:components|lib|styles)(?:\/[a-zA-Z][\w-]*){0,3}\/[a-zA-Z][\w-]*(?:\.module)?\.(?:jsx?|css))$/.test(path);
export const stackFileLimit=16384;
export const stackTotalLimit=160*1024;
export const fingerprint=files=>createHash('sha256').update(JSON.stringify(files.map(({path,text})=>[path,text]))).digest('hex');
// Executed inside the leased container. Only names approved at startup can be read.
function exchange(){
 const fs=require('node:fs'),{randomUUID,createHash}=require('node:crypto');
 const chunks=[];
 process.stdin.on('data',b=>chunks.push(b)).on('end',()=>{
   const {names,revision,path,text,limit,total}=JSON.parse(Buffer.concat(chunks));
   function confined(name){
     const full='/work/'+name;
     if(fs.realpathSync(full)!==full)throw Error();
     for(let parent=require('node:path').dirname(full);parent!=='/work';parent=require('node:path').dirname(parent))
       if(fs.lstatSync(parent).isSymbolicLink())throw Error();
   }
   function read(name){
     confined(name);
     const fd=fs.openSync(name,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
     try{
       const s=fs.fstatSync(fd);
       if(!s.isFile()||s.nlink!==1||s.size>limit)throw Error();
       const bytes=Buffer.alloc(limit+1),size=fs.readSync(fd,bytes);
       if(s.size!==size)throw Error();
       return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes.subarray(0,size));
     }finally{fs.closeSync(fd);}
   }
   const snapshot=()=>names.map(name=>[name,read(name)]);
   const before=snapshot();
   if(before.reduce((n,[name,text])=>n+Buffer.byteLength(text),0)>total)throw Error();
   if(path){
     if(!names.includes(path)||createHash('sha256').update(JSON.stringify(before)).digest('hex')!==revision)throw Error();
     if(before.reduce((n,[name,old])=>n+Buffer.byteLength(name===path?text:old),0)>total)throw Error();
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
 const limit=session.stack?stackFileLimit:8192,total=session.stack?stackTotalLimit:65536;
 const valid=session.next?nextPath:session.stack?stackPath:p=>/^[a-zA-Z][\w-]*\.(css|js|cjs|html|ts)$/.test(p);
 if(!names?.length||names.length>(session.stack?32:8)||names.some(p=>!valid(p)))throw Error('Invalid workspace manifest.');
 if(edit.path&&(!names.includes(edit.path)||typeof edit.text!=='string'||!safeText(edit.text)||Buffer.byteLength(edit.text)>limit))
   throw Error('Choose a tracked file and safe text within the profile limit.');
 if(edit.path)session.saving=true;
 try{
   const raw=await terminalExec(session.id,['-i'],'('+exchange.toString()+')()',session.controller.signal,
     JSON.stringify({names,path:edit.path,text:edit.text,revision:edit.revision,limit,total}));
   const rows=JSON.parse(raw);
   if(rows.length!==names.length||rows.some(([p,t],i)=>p!==names[i]||typeof t!=='string'||!safeText(t)||Buffer.byteLength(t)>limit))throw Error();
   const files=rows.map(([path,text])=>({path,text}));
   const revision=fingerprint(files);
   session.revision=revision;
   return {files,revision};
 }catch{throw Error('Private revision conflict or unsafe file. Reload the private copy before saving.');}
 finally{if(edit.path)session.saving=false;}
}

