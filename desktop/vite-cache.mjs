import {readFileSync,mkdirSync,writeFileSync,renameSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
const lock=JSON.parse(readFileSync(new URL('./vite-lock.json',import.meta.url)));
export const lockDigest=createHash('sha256').update(JSON.stringify(lock)).digest('hex');
export const stackLock=JSON.parse(readFileSync(new URL('./stack-lock.json',import.meta.url)));
export const stackLockDigest=createHash('sha256').update(JSON.stringify([lock,stackLock])).digest('hex');
const stackPackages=Object.entries(stackLock.packages).filter(([name])=>name)
  .map(([name,entry])=>[name.slice('node_modules/'.length),entry]);
const cap=24*1024*1024;
export function verifyPackage(bytes,entry){
  if(bytes.length>cap||'sha512-'+createHash('sha512').update(bytes).digest('base64')!==entry.integrity)
    throw Error('Vite package integrity mismatch. Discard the damaged cache and retry setup.');
}
export async function viteCache(directory,signal,allowFetch=false,stack=false){
  const root=join(directory,stack?'stack-'+stackLockDigest:'vite-'+lockDigest);
  mkdirSync(root,{recursive:true});
  if(lstatSync(root).isSymbolicLink())throw Error('Invalid cache directory');
  const archives=[];let total=0;
  for(const [name,entry] of (stack?[...Object.entries(lock),...stackPackages]:Object.entries(lock))){
    signal.throwIfAborted();
    if(!/^(?:@[\w-]+\/)?[a-z0-9][\w.-]*(?:\/node_modules\/(?:@[\w-]+\/)?[a-z0-9][\w.-]*)*$/.test(name)||new URL(entry.resolved).origin!=='https://registry.npmjs.org')
      throw Error('Unapproved registry or package');
    const file=join(root,name.replaceAll('/','_')+'.tgz');
    const stat=lstatSync(file,{throwIfNoEntry:false});
    let bytes;
    if(stat){
      if(!stat.isFile()||stat.size>cap||stat.nlink!==1)throw Error('Invalid package file');
      bytes=readFileSync(file);
    }else{
      if(!allowFetch)throw Error('Offline Vite cache is incomplete. Approve setup to download pinned packages.');
      const res=await fetch(entry.resolved,{redirect:'error',credentials:'omit',signal:AbortSignal.any([signal,AbortSignal.timeout(30000)])});
      if(res.status!==200)throw Error('Pinned Vite package unavailable');
      const chunks=[];let size=0;
      for await(const part of res.body){
        if((size+=part.length)>cap)throw Error('Package too large');
        chunks.push(part);
      }
      bytes=Buffer.concat(chunks);verifyPackage(bytes,entry);
      const temporary=join(root,randomUUID());
      writeFileSync(temporary,bytes,{flag:'wx',mode:0o600});renameSync(temporary,file);
    }
    verifyPackage(bytes,entry);
    if((total+=bytes.length)>48*1024*1024)throw Error('Vite cache budget exceeded');
    archives.push([name,bytes.toString('base64')]);
  }
  return archives;
}
