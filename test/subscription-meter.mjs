import {spawn} from 'node:child_process';
import {closeSync,openSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {resolveCodexLauncher} from '../src/planner/provider.ts';

const [config,...extra]=process.argv.slice(2);
const {directory,limit,provider,launcher:configured}=JSON.parse(readFileSync(config,'utf8'));
const launcher=provider==='codex'?resolveCodexLauncher(configured):configured;
const args=[...launcher.args,...extra];
function reserve(){
  for(let slot=1;slot<=limit;slot++){
    let file;
    try{file=openSync(join(directory,slot+'.json'),'wx');}
    catch(error){if(error.code==='EEXIST')continue;throw error;}
    try{writeFileSync(file,JSON.stringify({provider,at:Date.now()}));}
    finally{closeSync(file);}
    return true;
  }
  return false;
}
const rpc=provider==='codex'&&extra.includes('app-server');
const generation=provider==='codex'?extra.includes('exec'):extra.includes('--input-format');
const probe=extra.join(' ')==='--version'||(provider==='codex'?
  extra.length===4&&extra[0]==='-c'&&extra[2]==='login'&&extra[3]==='status':
  ['login --status','models'].includes(extra.join(' ')));
if(!rpc&&!generation&&!probe)throw Error('Unsupported command in subscription pilot.');
if(generation&&!reserve()){
  console.error('Pilot request cap reached.');
  process.exit(78);
}
const child=spawn(launcher.executable,args,{stdio:['pipe','inherit','inherit'],windowsHide:true,shell:false});
child.stdin.on('error',()=>{});
if(rpc){
  const lines=createInterface({input:process.stdin,crlfDelay:Infinity});
  lines.on('line',line=>{
    try{
      const message=JSON.parse(line);
      if(message.method==='turn/start'&&!reserve()){
        console.log(JSON.stringify({id:message.id,error:{code:-32000,message:'Pilot request cap reached.'}}));
        return;
      }
      child.stdin.write(line+'\n');
    }catch{child.kill();}
  });
  lines.on('close',()=>child.stdin.end());
}else process.stdin.pipe(child.stdin);
child.on('error',()=>{process.exitCode=78;process.stdin.destroy();});
child.on('exit',code=>{process.exitCode=code??78;process.stdin.destroy();});
