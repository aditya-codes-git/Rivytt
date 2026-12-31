const {spawn}=require('node:child_process');
const {join}=require('node:path');
const {randomUUID,createHash}=require('node:crypto');

module.exports=function supervise(node,directory,onCrash=()=>{},smokeClock=false){
  let child,closing=false,seq=0,exits=[],backoff;
  const pending=new Map(),hosts=new Map();
  function start(){
    if(closing||exits.length>=6)throw Error('Recovery paused after repeated Core exits. Restart Rivytt.');
    const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>
      /^(systemroot|windir|path|pathext|temp|tmp|home|userprofile|homedrive|homepath|appdata|localappdata|programfiles|programfiles\(x86\)|programdata|comspec|username|RIVYTT_CHECK_DOCKER|RIVYTT_VITE_STARTER|RIVYTT_HTTP_STARTER)$/i.test(key)));
    if(smokeClock)env.RIVYTT_AUTOMATION_TEST_CLOCK='1';
    const current=spawn(node,[join(__dirname,'core.mjs'),directory],{windowsHide:true,env,stdio:['ignore','ignore','ignore','ipc']});
    child=current;
    current.on('message',msg=>{
      if(child!==current)return;
      if(msg.host){
        const {started,exited}=msg.host;
        if(started)hosts.set(started,{child:{pid:started,exitCode:null}});
        if(exited&&hosts.has(exited)){hosts.get(exited).child.exitCode=0;hosts.delete(exited);}
        return;
      }
      const entry=pending.get(msg.seq);
      if(!entry)return;
      if(msg.progress){if(!entry.options?.signal?.aborted)entry.options?.onProgress?.(msg.progress);return;}
      if(msg.bundle){
        const done=ok=>{if(current.connected&&pending.get(msg.seq)===entry)current.send({op:'preview-result',seq:msg.seq,ok},()=>{});};
        if(entry.template!=='vite'||entry.options.signal?.aborted)return done(false);
        void Promise.resolve().then(()=>entry.options.preview(msg.bundle)).then(done,()=>done(false));
        return;
      }
      if(msg.failure)return entry.reject(Object.assign(Error(msg.failure),{contextInvalid:msg.contextInvalid}));
      if(entry)msg.error?entry.reject(Error('Could not record effect. Inspect recovery before retrying.')):entry.resolve(msg.value);
    });
    current.once('error',()=>{});
    current.once('close',()=>{
      if(child!==current)return;
      child=undefined;hosts.clear();
      for(const entry of pending.values())entry.reject(Error('Core stopped. Inspect progress before retrying.'));
      if(closing)return;
      exits=exits.filter(at=>Date.now()-at<300000);exits.push(Date.now());
      if(exits.length<6)backoff=setTimeout(()=>{backoff=undefined;if(!closing)start();},Math.min(4000,100*2**exits.length));
      onCrash(exits.length>=6);
    });
  }
  function request(input,options,expected){
    if(options?.signal?.aborted)return Promise.reject(Error('Request interrupted before dispatch'));
    if(closing)return Promise.reject(Error('Core is closing.'));
    if(backoff)return Promise.reject(Error('Core reconnecting. No automatic resend.'));
    if(expected&&child!==expected)return Promise.reject(Error('Core generation changed. Inspect recovery.'));
    if(!child)start();
    if(!child.connected||pending.size>=64)return Promise.reject(Error('Core unavailable.'));
    const key=++seq,current=child;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{if(child===current)current.kill();finish(reject,Error('Core timed out. Inspect recovery.'));},options?require('./graph-budget.cjs')(input.message)+65000:input.op==='automation-test-tick'?95000:4000);
      const abort=()=>{if(current.connected)current.send({op:'cancel',seq:key},()=>{});};
      options?.signal?.addEventListener('abort',abort,{once:true});
      function finish(fn,value){options?.signal?.removeEventListener('abort',abort);clearTimeout(timer);pending.delete(key);fn(value);}
      // A small lookup can finish before the worker receives cancellation.
      // Drop late read results without hiding the outcome of a write.
      const lookup=['context-index','context-suggest','context-preview'].includes(input.message?.action);
      pending.set(key,{options,template:input.message?.template,resolve:value=>{
        if(lookup&&options?.signal?.aborted)finish(reject,Error('Local lookup interrupted'));
        else finish(resolve,value);
      },reject:error=>finish(reject,error)});
      current.send({...input,seq:key},error=>{if(error)finish(reject,Error('Core disconnected.'));});
    });
  }
  async function effect(task,action,run,key){
    // A retry of a named turn must not dispatch after a missing renderer acknowledgement.
    const id=key?createHash('sha256').update(JSON.stringify([task,action,key])).digest('hex'):randomUUID();
    const intent=request({op:'intent',task,action,id});
    const owner=child;
    await intent;
    await request({op:'dispatched',task,id},undefined,owner);
    if(owner!==child||!owner?.connected||closing)throw Error('Core generation changed. No automatic dispatch.');
    let value;
    try{value=await run();}
    catch(error){await request({op:'unknown',task,id},undefined,owner).catch(()=>{});throw error;}
    await request({op:'settled',task,id},undefined,owner);
    return value;
  }
  return {effect,hosts,get active(){return pending.size>0;},goal:request,execute:(message,options={})=>request({op:'execute',message},options),
    retire(sessionId){if(child?.connected)child.send({op:'retire',sessionId},()=>{});},
    inspect:task=>request({op:'inspect',task}),close(){closing=true;clearTimeout(backoff);if(child?.connected)child.disconnect();},get process(){return child;}};
};
