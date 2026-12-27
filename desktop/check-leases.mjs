import {lstatSync,mkdirSync,readdirSync,unlinkSync,openSync,writeFileSync,fsyncSync,closeSync} from 'node:fs';
import {join} from 'node:path';
const leasePattern=/^rivytt-[a-f0-9-]{36}\.(\d+)\.lease$/;
function directory(){
  const root=process.env.RIVYTT_CHECK_LEASES;
  if(!root)return;
  mkdirSync(root,{recursive:true,mode:0o700});
  if(!lstatSync(root).isDirectory())throw Error('Unsafe check recovery directory.');
  return root;
}
export function recordLease(name){
  const root=directory();
  if(!root)return ()=>{};
  const path=join(root,name+'.'+process.pid+'.lease');
  const fd=openSync(path,'wx',0o600);
  try{writeFileSync(fd,String(Date.now()));fsyncSync(fd);}finally{closeSync(fd);}
  return ()=>unlinkSync(path);
}
// Only a dead worker's exact random name and matching creation label can authorize removal.
export async function reconcileLeases(cli,image){
  const root=directory();
  if(!root)return;
  for(const entry of readdirSync(root)){
    const match=leasePattern.exec(entry);
    if(!match)continue;
    const pid=Number(match[1]),name=entry.split('.')[0];
    try{process.kill(pid,0);continue;}catch(error){if(error.code!=='ESRCH')continue;}
    const file=join(root,entry),stat=lstatSync(file,{throwIfNoEntry:false});
    if(!stat?.isFile()||stat.nlink!==1)continue;
    const found=await cli(['ps','-aq','--no-trunc','--filter','label=rivytt.lease='+name]);
    if(found.code!==0)throw Error('Cannot inspect previous private check.');
    const id=found.output.trim();
    if(!id){
      // An interrupted create can finish after the client exits. Keep its receipt for reconciliation.
      if(Date.now()-stat.mtimeMs>300000)unlinkSync(file);
      continue;
    }
    if(!/^[a-f0-9]{64}$/.test(id))throw Error('Ambiguous private check identity.');
    const result=await cli(['container','inspect',id]);
    if(result.code!==0)throw Error('Private check identity unavailable.');
    const [info]=JSON.parse(result.output);
    if(info.Id!==id||info.Name!=='/'+name||info.Config?.Labels?.['rivytt.lease']!==name||![].concat(image).includes(info.Config.Image))
      throw Error('Private check ownership mismatch. No container removed.');
    const removed=await cli(['rm','-f',id]);
    if(removed.code!==0||removed.output.trim()!==id)throw Error('Previous check cleanup unconfirmed.');
    unlinkSync(file);
  }
}
