import {spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {existsSync} from 'node:fs';
import {redact} from '../src/security.ts';
import {checkSnapshot} from './context.mjs';

export const image='node@sha256:315dfd2667ee8871f17e3ff68ceb3712a85c42f50356853103d1d341e7b5fb70';
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const executable='/usr/local/bin/node';
const profile={image,executable,user:'1000:1000',network:'none',memory:268435456,pids:32,cpus:1000000000,
  scratch:'rw,noexec,nosuid,nodev,size=16m,uid=1000,gid=1000,mode=0700',timeout:30000,output:32768};
const endpoint='npipe:////./pipe/dockerDesktopLinuxEngine';
const missing='Restricted mode. Start Docker Desktop in Linux mode and install the pinned image with docker pull '+image;
function cli(args,{signal,stdin='',limit=131072,timeout=5000}={}){
  const {SystemRoot,LOCALAPPDATA,ProgramFiles,TEMP}=process.env;
  const binary=[ProgramFiles&&join(ProgramFiles,'Docker','Docker'),LOCALAPPDATA&&join(LOCALAPPDATA,'Programs','DockerDesktop')]
    .filter(Boolean).map(root=>join(root,'resources','bin','docker.exe')).find(path=>existsSync(path));
  if(!binary||process.platform!=='win32')throw Error(missing);
  signal?.throwIfAborted();
  return new Promise((resolve,reject)=>{
    const child=spawn(binary,['--host',endpoint,...args],{windowsHide:true,env:{SystemRoot,TEMP,PATH:join(SystemRoot,'System32')}});
    const chunks=[];let size=0,reason;
    function stop(message){reason??=message;child.kill();}
    const abort=()=>stop('Check cancelled');
    const timer=setTimeout(()=>stop('Container operation timed out'),timeout);
    signal?.addEventListener('abort',abort,{once:true});
    for(const stream of [child.stdout,child.stderr])stream.on('data',chunk=>{
      size+=chunk.length;
      if(size>limit)stop('Output limit exceeded');
      else chunks.push(chunk);
    });
    child.on('error',()=>stop('Docker unavailable'));
    child.stdin.on('error',()=>{});
    child.stdin.end(stdin);
    child.on('close',code=>{
      clearTimeout(timer);signal?.removeEventListener('abort',abort);
      if(reason)reject(Error(reason));
      else resolve({code,output:Buffer.concat(chunks).toString()});
    });
  });
}
async function query(args,signal){
  const {code,output}=await cli(args,{signal});
  if(code!==0)throw Error(missing);
  return output.trim();
}
export function verifyContainer(info,id,configId){
  const h=info.HostConfig,c=info.Config;
  if(info.Id!==id||info.Image!==configId||info.State.Status!=='created'||c.User!==profile.user||
     c.Entrypoint?.[0]!==executable||!h.ReadonlyRootfs||h.Privileged||h.NetworkMode!=='none'||
     h.IpcMode!=='private'||h.PidMode||h.Binds?.length||h.Devices?.length||h.DeviceRequests?.length||
     info.Mounts?.some(m=>m.Type!=='tmpfs'||m.Destination!=='/work')||
     Object.keys(h.Tmpfs||{}).length!==1||h.Tmpfs['/work']!==profile.scratch||
     h.CapAdd?.length||!h.CapDrop?.includes('ALL')||!h.SecurityOpt?.some(x=>/^no-new-privileges(?::true)?$/.test(x))||
     h.Memory!==profile.memory||h.MemorySwap!==profile.memory||h.PidsLimit!==profile.pids||
     h.NanoCpus!==profile.cpus||h.LogConfig?.Type!=='none'||h.RestartPolicy?.Name!=='no')
    throw Error('Container isolation could not be verified');
}
// Only this fixed supervisor appears in container metadata. Project bytes travel over stdin.
function supervisor(){
  const fs=require('node:fs'),{spawn}=require('node:child_process');
  setTimeout(()=>process.exit(124),30000).unref();
  const input=JSON.parse(fs.readFileSync(0,'utf8'));
  if(input.boundary){
    // A fixed child without Node permissions must still be contained by Linux.
    const assert=require('node:assert/strict');
    assert.equal(process.getuid(),1000);
    assert.throws(()=>fs.writeFileSync('/tmp/forbidden','x'),{code:'EROFS'});
    assert.equal(fs.existsSync('/var/run/docker.sock'),false);
    assert.equal(fs.existsSync('/host'),false);
    assert.deepEqual(Object.keys(require('node:os').networkInterfaces()).filter(i=>i!=='lo'),[]);
    assert.match(fs.readFileSync('/proc/self/status','utf8'),/^CapEff:\s+0+$/m);
    const child=spawn('/bin/sh',['-c','test ! -e /host && test ! -e /var/run/docker.sock && exec sleep 60'],{detached:true,stdio:'ignore'});
    child.unref();
    setTimeout(()=>{process.kill(child.pid,0);console.log('boundary-ok');process.exit(0);},150);
    return;
  }
  const {files,check}=input;
  for(const {path,text} of files){
    fs.mkdirSync(require('node:path').dirname(path),{recursive:true});
    fs.writeFileSync(path,text,{flag:'wx'});
  }
  const child=spawn(process.execPath,['--permission','--allow-fs-read=/work','./'+check],{
    env:{PATH:'/usr/local/bin'},stdio:['ignore','inherit','inherit']});
  child.on('exit',code=>process.exit(code===0?0:1));
}
async function container(payload,configId,signal,onCreated){
  const name='rivytt-'+randomUUID();
  signal.throwIfAborted();
  const id=await query(['create','--name',name,'--pull=never','-i','--network=none','--read-only',
    '--cap-drop=ALL','--security-opt=no-new-privileges','--ipc=private','--user',profile.user,
    '--memory=256m','--memory-swap=256m','--pids-limit=32','--cpus=1','--log-driver=none',
    '--tmpfs','/work:'+profile.scratch,'--workdir=/work','--entrypoint',executable,image,
    '-e','('+supervisor.toString()+')()']);
  if(!/^[a-f0-9]{64}$/.test(id))throw Error('Invalid container identity');
  try{
    onCreated?.(id);
    const info=JSON.parse(await query(['container','inspect',id],signal))[0];
    verifyContainer(info,id,configId);
    const result=await cli(['start','-ai',id],{stdin:JSON.stringify(payload),signal,timeout:35000,limit:profile.output});
    const state=JSON.parse(await query(['inspect','--format','{{json .State}}',id],signal));
    if(state.Status!=='exited'||state.OOMKilled||state.Error||state.ExitCode!==result.code||![0,1].includes(result.code))
      throw Error('Check exceeded limits or stopped unexpectedly');
    return {status:result.code===0?'exited':'failed',output:redact(result.output.replace(/[\x00-\x08\x0b-\x1f\x7f]/g,''))};
  }finally{
    const removed=await cli(['rm','-f',id],{timeout:2200});
    if(removed.code!==0||removed.output.trim()!==id)throw Error('Container cleanup unconfirmed. Inspect '+id);
  }
}
export async function boundaryTest(signal,onCreated){
  const {configId}=await diagnose(signal);
  return container({boundary:true},configId,signal,onCreated);
}
export async function diagnose(signal){
  const engine=JSON.parse(await query(['info','--format','{{json .}}'],signal));
  if(engine.OSType!=='linux'||!engine.SecurityOptions?.some(x=>x.includes('seccomp'))||
     !engine.MemoryLimit||!engine.PidsLimit||!(engine.CpuCfsQuota||engine.CPUCfsQuota||engine.CPUQuota))throw Error('Linux resource controls or seccomp unavailable');
  const local=JSON.parse(await query(['image','inspect',image],signal))[0];
  if(local.Os!=='linux'||local.Architecture!=='amd64'||!/^sha256:[a-f0-9]{64}$/.test(local.Id)||
    !local.RepoDigests.some(d=>d.endsWith('@'+image.split('@')[1])))throw Error(missing);
  return {configId:local.Id,environment:hash([profile,engine.ID,engine.ServerVersion,local.Id,supervisor.toString()])};
}
// Probe the same image and launch path before presenting the approval button.
async function probe(configId,signal){
  const check='probe.test.cjs';
  const text=[
    "const assert=require('node:assert/strict'),fs=require('node:fs')",
    "assert.equal(process.getuid(),1000)",
    "assert.throws(()=>fs.readFileSync('/etc/passwd'),{code:'ERR_ACCESS_DENIED'})",
    "assert.throws(()=>fs.writeFileSync('/work/unapproved','x'),{code:'ERR_ACCESS_DENIED'})",
    "assert.throws(()=>require('node:child_process').execFileSync('/bin/true'),{code:'ERR_ACCESS_DENIED'})",
    "const socket=require('node:net').connect(443,'192.0.2.1',()=>process.exit(2))",
    "socket.on('error',e=>{assert.ok(['ENETUNREACH','EACCES','EHOSTUNREACH','ERR_ACCESS_DENIED'].includes(e.code));console.log('isolated')})"
  ].join(';');
  const result=await container({files:[{path:check,text}],check},configId,signal);
  if(result.status!=='exited'||result.output.trim()!=='isolated')throw Error('Restricted mode. Isolation probe failed.');
}
export async function isolatedCheck(message,signal){
  const start=performance.now();
  if(process.env.RIVYTT_CHECK_DOCKER==='0')
    throw Error('Restricted mode. Private checks require a qualified Docker Desktop Linux runtime. Enable private checks and restart Rivytt to review access.');
  const {environment,configId}=await diagnose(signal);
  const files=checkSnapshot(message.repository,message.paths,message.check,message.excluded);
  const digest=hash([environment,message.repository,message.check,files]);
  const rights={environment,digest,profile,paths:files.map(f=>f.path),check:message.check};
  if(message.action==='check-review'){await probe(configId,signal);return rights;}
  if(message.digest!==digest)throw Error('Files or runtime changed. Review again.');
  const result=await container({files,check:message.check},configId,signal);
  signal.throwIfAborted();
  return {...result,receipt:{environment,digest,check:message.check,changedFiles:[],outputHash:hash(result.output),status:result.status,elapsedMs:Math.round(performance.now()),at:Date.now()}};
}

export async function runCandidate(files,check,runtime,signal){
  if(files.length>25||files.reduce((sum,file)=>sum+Buffer.byteLength(file.text),0)>65536)
    throw Error('Candidate exceeds private check limits.');
  if(files.some(file=>Buffer.byteLength(file.text)>8192)||files[0]?.path!==check)
    throw Error('Invalid candidate inputs.');
  const current=await diagnose(signal);
  if(current.environment!==runtime.environment)throw Error('Check environment changed.');
  return container({files,check},current.configId,signal);
}
