import {userInfo} from 'node:os';
import {go,python,runtimeFor,runtimeInput,runtimeResult} from './runtime-adapters.mjs';
import {recordLease,reconcileLeases} from './check-leases.mjs';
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
  const {SystemRoot,LOCALAPPDATA=join(userInfo().homedir,'AppData','Local'),ProgramFiles='C:\\Program Files',TEMP}=process.env;
  const binary=[ProgramFiles&&join(ProgramFiles,'Docker','Docker'),LOCALAPPDATA&&join(LOCALAPPDATA,'Programs','DockerDesktop')]
    .filter(Boolean).map(root=>join(root,'resources','bin','docker.exe')).find(path=>existsSync(path));
  if(!binary||process.platform!=='win32')throw Error(missing);
  signal?.throwIfAborted();
  return new Promise((resolve,reject)=>{
    const child=spawn(binary,['--host',endpoint,...args],{windowsHide:true,env:{SystemRoot,TEMP,PATH:join(SystemRoot,'System32')}});
    const chunks=[];let size=0,reason;
    function stop(message){reason??=message;child.kill();}
    const abort=()=>stop('Check cancelled');
    const timer=setTimeout(()=>stop('Container '+args[0]+' timed out'),timeout);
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
  const {code,output}=await cli(args,{signal,timeout:12000});
  if(code!==0)throw Error(missing);
  return output.trim();
}
const nextTerminal={memory:768,pids:64,tools:'rw,exec,nosuid,nodev,size=448m,uid=1000,gid=1000,mode=0700',
  scratch:'rw,noexec,nosuid,nodev,size=64m,uid=1000,gid=1000,mode=0700'};
const toolsMount='rw,exec,nosuid,nodev,size=128m,uid=1000,gid=1000,mode=0700';
export function verifyContainer(info,id,configId,vite=false,adapter){
  const memory=adapter?.memory?adapter.memory*1048576:profile.memory;
  const h=info.HostConfig,c=info.Config;
  if(info.Id!==id||info.Image!==configId||info.State.Status!=='created'||c.User!==profile.user||
     c.Entrypoint?.[0]!==(adapter?.executable||executable)||!h.ReadonlyRootfs||h.Privileged||h.NetworkMode!=='none'||
     h.IpcMode!=='private'||h.PidMode||h.PublishAllPorts||Object.keys(h.PortBindings||{}).length||h.Binds?.length||h.Devices?.length||h.DeviceRequests?.length||
     info.Mounts?.some(m=>m.Type!=='tmpfs'||(m.Destination!=='/work'&&(!vite||m.Destination!=='/tools')))||
     Object.keys(h.Tmpfs||{}).length!==(vite?2:1)||(vite&&h.Tmpfs['/tools']!==(adapter?.tools||toolsMount))||h.Tmpfs['/work']!==(adapter?.scratch||profile.scratch)||
     h.CapAdd?.length||!h.CapDrop?.includes('ALL')||!h.SecurityOpt?.some(x=>/^no-new-privileges(?::true)?$/.test(x))||
     h.Memory!==memory||h.MemorySwap!==memory||h.PidsLimit!==(adapter?.pids||profile.pids)||
     h.NanoCpus!==(adapter===go?2000000000:profile.cpus)||h.LogConfig?.Type!=='none'||h.RestartPolicy?.Name!=='no')
    throw Error('Container isolation could not be verified');
}
// Only this fixed supervisor appears in container metadata. Project bytes travel over stdin.
async function supervisor(){
  const fs=require('node:fs'),{spawn}=require('node:child_process');
  setTimeout(()=>process.exit(124),30000).unref();
  const chunks=[];
  for await(const chunk of process.stdin)chunks.push(chunk);
  const input=JSON.parse(Buffer.concat(chunks).toString());chunks.length=0;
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
  if(input.archives){
    for(const [name,encoded] of input.archives){
      const target='/tools/node_modules/'+name;
      fs.mkdirSync(target,{recursive:true});
      require('node:child_process').execFileSync('/bin/tar',['-xz','--strip-components=1','-C',target],{input:Buffer.from(encoded,'base64')});
    }
    const {build}=await import('/tools/node_modules/vite/dist/node/index.js');
    const [result]=await build({configFile:false,envFile:false,publicDir:false,logLevel:'silent',root:'/work',
      build:{write:false,minify:false,lib:{entry:'/work/main.ts',formats:['iife'],name:'App'}}});
    if(result.output.length!==1||result.output[0].type!=='chunk')throw Error('Expected a single browser module');
    console.log(JSON.stringify({js:result.output[0].code}));return;
  }
  if(input.web){
    const child=spawn(process.execPath,['--permission','--allow-fs-read=/work','server.cjs'],{env:{PORT:'0'},stdio:['ignore','pipe','ignore']});
    try{
      let line='';
      for await(const chunk of child.stdout){line+=chunk;if(line.length>100)throw Error();if(line.includes('\n'))break;}
      const port=Number(line.trim());
      if(!Number.isInteger(port)||port<1||port>65535)throw Error();
      const url='http://127.0.0.1:'+port;
      const get=(path,args={})=>fetch(url+path,{...args,redirect:'error',signal:AbortSignal.timeout(1800)});
      for(const path of ['/','/app.js','/styles.css']){
        const res=await get(path);
        if(res.status!==200||!(await res.text()).trim())throw Error();
      }
      const rows=[99,100,101].map(cents=>({name:'item',cents}));
      const post=min=>get('/api/expenses',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({rows,min})});
      const assert=require('node:assert/strict');
      assert.deepEqual(await (await post(0)).json(),rows);
      if(input.filter)assert.deepEqual(await (await post(100)).json(),rows.slice(1));
      assert.equal((await post(-1)).status,400);
      assert.equal((await get('/server.cjs')).status,404);
      return;
    }finally{child.kill('SIGKILL');}
  }
  if(input.http){
    const token=require('node:crypto').randomUUID();
    const child=spawn(process.execPath,['--permission','--allow-fs-read=/work','server.cjs'],{
      env:{RIVYTT_NONCE:token,PORT:'0'},stdio:['ignore','pipe','ignore']});
    let line='';
    for await(const data of child.stdout){
      line+=data;
      if(line.length>256)throw Error('Startup overflow');
      if(line.includes('\n'))break;
    }
    const port=Number(line.trim());
    if(!Number.isInteger(port)||port<1||port>65535)throw Error('No port');
    const responses=[];
    for(const path of ['/health','/']){
      const res=await fetch('http://127.0.0.1:'+port+path,{signal:AbortSignal.timeout(2500),redirect:'error'});
      if(!res.ok||!res.headers.get('content-type')?.startsWith('application/json'))throw Error('Invalid endpoint');
      const parts=[];let size=0;
      for await(const chunk of res.body){if((size+=chunk.length)>8192)throw Error('Response overflow');parts.push(chunk);}
      const value=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(Buffer.concat(parts)));
      if(path==='/health'&&value.nonce!==token)throw Error('Wrong health nonce');
      if(path==='/')responses.push(value);
    }
    for(const [method,path,status] of [['GET','/missing',404],['POST','/',405]]){
      const response=await fetch('http://127.0.0.1:'+port+path,{method,redirect:'error',signal:AbortSignal.timeout(2500)});
      if(response.status!==status||!response.headers.get('content-type')?.startsWith('application/json'))throw Error('Unexpected status');
      await response.body.cancel();
    }
    child.kill('SIGKILL');console.log(JSON.stringify({response:responses[0]}));return;
  }
  const runner=input.countTests?['--test','--test-isolation=none','--test-reporter=tap']:[];
  const child=spawn(process.execPath,['--permission','--allow-fs-read=/work',...runner,'./'+check],{
    env:{PATH:'/usr/local/bin'},stdio:['ignore','inherit','inherit']});
  child.on('exit',code=>process.exit(code===0?0:1));
}
async function container(payload,configId,signal,onCreated,terminal,adapter,terminalLimit=600){
  const memory=(adapter?.memory||256)+'m';
  const stdin=adapter&&!terminal?runtimeInput(payload.files,payload.check):JSON.stringify(payload);
  const name='rivytt-'+randomUUID();
  signal.throwIfAborted();
  const release=recordLease(name);
  let id,owned=false;
  try{
    id=await query(['create','--name',name,'--label','rivytt.lease='+name,'--pull=never','-i',...(terminal?['-t']:[]),'--network=none','--read-only',
    '--cap-drop=ALL','--security-opt=no-new-privileges','--ipc=private','--user',profile.user,
    '--memory='+memory,'--memory-swap='+memory,'--pids-limit='+(adapter?.pids||profile.pids),adapter===go?'--cpus=2':'--cpus=1','--log-driver=none',
    ...(payload.archives?['--tmpfs','/tools:'+(adapter?.tools||toolsMount)]:[]),
    '--tmpfs','/work:'+(adapter?.scratch||profile.scratch),'--workdir=/work','--entrypoint',adapter?.executable||executable,adapter?.image||image,
    ...(adapter?.args||[
    '-e',terminal?"process.execve('/usr/bin/timeout',['timeout','-k','1','"+terminalLimit+"','/bin/sh','-i'],{HOME:'/work',TERM:'xterm-256color',PATH:'/usr/local/bin:/usr/bin:/bin'})":'('+supervisor.toString()+')().catch(()=>process.exit(1))'])],signal);
    if(!/^[a-f0-9]{64}$/.test(id))throw Error('Invalid container identity');
    const info=JSON.parse(await query(['container','inspect',id],signal))[0];
    if(info.Id!==id||info.Name!=='/'+name||info.Config?.Labels?.['rivytt.lease']!==name||
       info.Config.Image!==(adapter?.image||image))throw Error('Private check ownership changed.');
    owned=true;
    onCreated?.(id);
    verifyContainer(info,id,configId,!!payload.archives,adapter);
    if(terminal){
      if(!info.Config.Tty||!info.Config.OpenStdin)throw Error('Interactive isolation unavailable.');
      await query(['start',id],signal);
      return await terminal(id,async files=>{
        if(!files.length)return;
        const init="let s='';process.stdin.on('data',b=>s+=b).on('end',()=>{for(const f of JSON.parse(s)){require('fs').mkdirSync(require('path').dirname(f.path),{recursive:true});require('fs').writeFileSync(f.path,f.text,{flag:'wx'})}})";
        const prepared=await cli(['exec','-i',id,executable,'-e',init],{stdin:JSON.stringify(files),signal});
        if(prepared.code!==0)throw Error('Unable to copy terminal inputs.');
      });
    }
    const result=await cli(['start','-ai',id],{stdin,signal,timeout:adapter===go?45000:35000,limit:profile.output});
    const state=JSON.parse(await query(['inspect','--format','{{json .State}}',id],signal));
    if(adapter&&state.ExitCode===2)throw Error('Independent check failed to load. Check imports, dependencies and denied capabilities.');
    if(state.Status!=='exited'||state.OOMKilled||state.Error||state.ExitCode!==result.code||![0,1].includes(result.code))
      throw Error('Check exceeded limits or stopped unexpectedly');
    return {status:result.code===0?'exited':'failed',output:redact(result.output.replace(/[\x00-\x08\x0b-\x1f\x7f]/g,''))};
  }finally{
    if(owned){
      let cleaned=false;
      try{
        const removed=await cli(['rm','-f',id],{timeout:5000});
        cleaned=removed.code===0&&removed.output.trim()===id;
        if(!cleaned)throw Error('Container cleanup unconfirmed. Inspect '+id);
      }finally{if(cleaned)release();else release.abandon();}
    }else release.abandon();
  }
}
export async function boundaryTest(signal,onCreated){
  const {configId}=await diagnose(signal);
  return container({boundary:true},configId,signal,onCreated);
}
let recovery;
export function recoverLeases(){
  if(!recovery)recovery=reconcileLeases(cli,[image,python.image,go.image]).finally(()=>{recovery=undefined;});
  return recovery;
}
export function verifyRuntime(inspected,pinned){
  const local=inspected.code===0?JSON.parse(inspected.output)[0]:null;
  if(local?.Os!=='linux'||local.Architecture!=='amd64'||!/^sha256:[a-f0-9]{64}$/.test(local.Id)||
    !local.RepoDigests?.some(d=>d.endsWith('@'+pinned.split('@')[1])))
    throw Error('Missing pinned runtime. Run docker pull '+pinned);
  return local;
}
export async function diagnose(signal,adapter){
  if(adapter&&adapter!==python&&adapter!==go)throw Error('Unsupported runtime.');
  const pinned=adapter?.image||image;
  const engine=JSON.parse(await query(['info','--format','{{json .}}'],signal));
  if(engine.OSType!=='linux'||!engine.SecurityOptions?.some(x=>x.includes('seccomp'))||
     !engine.MemoryLimit||!engine.PidsLimit||!(engine.CpuCfsQuota||engine.CPUCfsQuota||engine.CPUQuota))throw Error('Linux resource controls or seccomp unavailable');
  await recoverLeases();
  const inspected=await cli(['image','inspect',pinned],{signal});
  const local=verifyRuntime(inspected,pinned);
  return {configId:local.Id,environment:hash([profile,...(adapter?[adapter]:[]),engine.ID,engine.ServerVersion,local.Id,supervisor.toString()])};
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
  if(runtimeFor(message.check))throw Error('Use Auto for Python or Go checks.');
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

export function counted(result,check){
  // Node reports a file-level pass when the module registers no tests.
  if(check&&result.output.split(/\r?\n/).some(line=>line.startsWith('# Subtest: ')&&
    [check,'./'+check,'/work/'+check,check.split('/').at(-1)].includes(line.slice(11))))
    throw Error('No independent cases. Rejecting empty tests.');
  if(/\b(?:ERR_ACCESS_DENIED|ENETUNREACH|EHOSTUNREACH|EAI_AGAIN|ENOTFOUND|ECONNREFUSED|ERR_MODULE_NOT_FOUND|MODULE_NOT_FOUND)\b|Cannot find (?:module|package)/.test(result.output))
    throw Error('Independent check needs an unavailable dependency or denied capability. Review locally.');
  const counts={};
  for(const name of ['tests','pass','fail','skipped','cancelled','todo']){
    const matches=[...result.output.matchAll(new RegExp('^# '+name+' (\\d+)\\s*$','gm'))];
    if(matches.length!==1)throw Error('Missing or ambiguous Node test count.');
    counts[name]=Number(matches[0][1]);
  }
  if(!Object.values(counts).every(Number.isSafeInteger)||!counts.tests||counts.tests!==counts.pass+counts.fail||counts.skipped||counts.cancelled||counts.todo||
    (counts.fail===0)!==(result.status==='exited'))throw Error('No complete independent test run. Check skipped or empty tests.');
  return {...result,counts};
}
export async function runCandidate(files,check,runtime,signal,countTests=false){
  if(files.length>25||files.reduce((sum,file)=>sum+Buffer.byteLength(file.text),0)>65536)
    throw Error('Candidate exceeds private check limits.');
  if(files.some(file=>Buffer.byteLength(file.text)>8192)||files[0]?.path!==check)
    throw Error('Invalid candidate inputs.');
  const adapter=runtimeFor(check);
  const current=await diagnose(signal,adapter);
  if(current.environment!==runtime.environment)throw Error('Check environment changed.');
  const result=await container({files,check,countTests},current.configId,signal,undefined,undefined,adapter);
  if(adapter)return runtimeResult(result,check);
  return countTests?counted(result,check):result;
}

export async function runWebProbe(files,filter,runtime,signal){
  const current=await diagnose(signal);
  if(current.environment!==runtime.environment)throw Error('Check environment changed.');
  return container({files,web:true,filter},current.configId,signal);
}

export async function runTemplate(kind,files,archives,signal){
  if(process.env.RIVYTT_CHECK_DOCKER==='0')throw Error('Docker checks disabled');
  const {configId,environment}=await diagnose(signal);
  const result=await container({files,http:kind==='http',archives:kind==='vite'?archives:undefined},configId,signal);
  if(result.status!=='exited')return {ok:false,environment};
  try{
    const value=JSON.parse(result.output);
    if(kind==='vite'&&typeof value.js==='string'&&Buffer.byteLength(value.js)<=8192)return {ok:true,environment,js:value.js};
    if(kind==='http'&&Object.hasOwn(value,'response'))return {ok:true,environment,response:value.response};
  }catch{}
  return {ok:false,environment};
}

export async function terminalExec(id,flags,script,signal,stdin='',deadline){
  if(!/^[a-f0-9]{64}$/.test(id))throw Error('Invalid private workspace.');
  const result=await cli(['exec',...flags,'-e','UV_THREADPOOL_SIZE=1','-e','RAYON_NUM_THREADS=1',id,executable,'--v8-pool-size=1','-e',script],{signal,stdin,limit:420000,timeout:deadline??(stdin.length>1000000?30000:6000)});
  if(result.code!==0)throw Error('Private server unavailable.');
  return result.output;
}
export async function withTerminal(signal,attach,vite=false,stack=false,next=false){
  if(process.env.RIVYTT_CHECK_DOCKER==='0')throw Error('Private terminal disabled.');
  const {configId}=await diagnose(signal);
  return container(vite?{archives:[]}: {},configId,signal,undefined,attach,next?nextTerminal:undefined,stack?1200:600);
}
