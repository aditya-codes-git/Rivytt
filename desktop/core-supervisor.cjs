const {spawn}=require('node:child_process');
const {join}=require('node:path');
const {randomUUID,createHash}=require('node:crypto');

module.exports=function supervise(node,directory,onCrash=()=>{}){
  let child,closing=false,seq=0,exits=[],backoff;
  const pending=new Map();
  function start(){
    if(closing||exits.length>=6)throw Error('Recovery paused after repeated Core exits. Restart Rivytt.');
    const {SystemRoot,TEMP}=process.env;
    const current=spawn(node,[join(__dirname,'core.mjs'),directory],{windowsHide:true,env:{SystemRoot,TEMP},stdio:['ignore','ignore','ignore','ipc']});
    child=current;
    current.on('message',msg=>{
      if(child!==current)return;
      const entry=pending.get(msg.seq);
      if(entry)msg.error?entry.reject(Error('Could not record effect. Inspect recovery before retrying.')):entry.resolve(msg.value);
    });
    current.once('error',()=>{});
    current.once('close',()=>{
      if(child!==current)return;
      child=undefined;
      for(const entry of pending.values())entry.reject(Error('Core stopped. Inspect progress before retrying.'));
      if(closing)return;
      exits=exits.filter(at=>Date.now()-at<300000);exits.push(Date.now());
      if(exits.length<6)backoff=setTimeout(()=>{backoff=undefined;if(!closing)start();},Math.min(4000,100*2**exits.length));
      onCrash(exits.length>=6);
    });
  }
  function request(input){
    if(closing)return Promise.reject(Error('Core is closing.'));
    if(backoff)return Promise.reject(Error('Core reconnecting. No automatic resend.'));
    if(!child)start();
    if(!child.connected||pending.size>=64)return Promise.reject(Error('Core unavailable.'));
    const key=++seq,current=child;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{if(child===current)current.kill();finish(reject,Error('Core timed out. Inspect recovery.'));},4000);
      function finish(fn,value){clearTimeout(timer);pending.delete(key);fn(value);}
      pending.set(key,{resolve:value=>finish(resolve,value),reject:error=>finish(reject,error)});
      current.send({...input,seq:key},error=>{if(error)finish(reject,Error('Core disconnected.'));});
    });
  }
  async function effect(task,action,run,key){
    // A retry of a named turn must not dispatch after a missing renderer acknowledgement.
    const id=key?createHash('sha256').update(JSON.stringify([task,action,key])).digest('hex'):randomUUID();
    await request({op:'intent',task,action,id});
    const owner=child;
    await request({op:'dispatched',task,id});
    if(owner!==child||!owner?.connected||closing)throw Error('Core generation changed. No automatic dispatch.');
    let value;
    try{value=await run();}
    catch(error){await request({op:'unknown',task,id}).catch(()=>{});throw error;}
    await request({op:'settled',task,id});
    return value;
  }
  return {effect,inspect:task=>request({op:'inspect',task}),close(){closing=true;clearTimeout(backoff);if(child?.connected)child.disconnect();},get process(){return child;}};
};
