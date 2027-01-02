// One owner for provider sessions, approval-scoped operations, cancellation and teardown.
const {spawn,spawnSync}=require('node:child_process');
const {join}=require('node:path');
const {createHash,randomUUID}=require('node:crypto');
const {readFileSync,writeFileSync,renameSync}=require('node:fs');
const root=join(__dirname,'..'),node=process.execPath;
module.exports=function operations(directory,notify){
let activeOperation,closing=false;
const chatHosts=new Map();
const ownedChatHelpers=new Set();
let operationQuarantined=false;
const acquire=require('./admission.cjs')();
const passiveOperations=new Set(['regression-scope','repository-report','repository-report-scope','repository','chat-capabilities','context-index','context-suggest','context-preview','context-current','context-citation','context-approve','context-execution-approve','browser-edit-discovery']);
const catalogs=new Map();
const catalogLifetime=5*60*1000;
function operation(message,options={}) {
  if(message.action==='chat'&&message.profile?.provider==='antigravity'){
    const key=createHash('sha256').update(JSON.stringify(message.profile)).digest('hex');
    const cached=catalogs.get(key);
    const model=cached?.expires>Date.now()?cached.googleModels?.find(item=>item.id===message.model):undefined;
    const effort=message.effort||model?.efforts[0]||'';
    return dispatch({...message,qualifiedGoogleModel:model?.variants[effort]},options);
  }
  if(message.action!=='chat-capabilities')return dispatch(message,options);
  const key=createHash('sha256').update(JSON.stringify(message.profile)).digest('hex');
  const cached=catalogs.get(key);
  if(cached&&cached.expires>Date.now())return cached.promise;
  const entry={expires:Infinity,promise:undefined};
  entry.promise=dispatch({...message,sessionId:'model-catalog'},options).then(result=>{
    if(result.models?.length)entry.expires=Date.now()+catalogLifetime;
    else if(catalogs.get(key)===entry)catalogs.delete(key);
    if(message.profile?.provider==='antigravity'){
      entry.googleModels=result.models;
      return {...result,models:result.models.map(({variants,...model})=>model)};
    }
    return result;
  },error=>{
    if(catalogs.get(key)===entry)catalogs.delete(key);
    throw error;
  });
  for(const [account,catalog] of catalogs)if(catalog.expires<=Date.now())catalogs.delete(account);
  catalogs.set(key,entry);
  return entry.promise;
}
async function dispatch(message,options={}) {
  const sourceStatus=message.action==='source-control'&&message.input?.command==='status';
  const release=await acquire(message.repository||message.sessionId||'desktop',passiveOperations.has(message.action)||sourceStatus,options.signal);
  const started=performance.now(),stages=[];
  const index=['context-index','context-suggest'].includes(message.action);
  if(index)message={action:message.action,recipient:message.recipient&&{id:message.recipient.id,generation:message.recipient.generation},repository:message.repository,excluded:message.excluded,inventory:message.inventory,query:message.query,previous:message.action==='context-suggest'?message.previous:undefined,traceId:randomUUID()};
  const chat=message.action==='chat'&&Boolean(message.sessionId&&message.profile);
  const persistent=index||chat;
  const hostKey=index?'local-index':chat?createHash('sha256').update(JSON.stringify({session:message.sessionId,profile:message.profile})).digest('hex'):undefined;
  try {
    if(closing||options.signal?.aborted)throw Error('Request interrupted before provider dispatch');
    if(operationQuarantined)throw Error('Provider shutdown could not be confirmed. Restart Rivytt before another operation.');
    if (chat) {
      try {
        await require('./session-retirement.cjs')(chatHosts, message.sessionId, hostKey);
        const providers=[...chatHosts.values()].filter(entry=>entry.sessionId!==undefined);
        if (!chatHosts.has(hostKey) && providers.length >= 4) {
          await require('./session-retirement.cjs')(chatHosts, providers[0].sessionId);
        }
      }
      catch (error) { if (error.quarantined) operationQuarantined = true; throw error; }
      if (operationQuarantined) throw new Error('Previous provider shutdown could not be confirmed. Restart Rivytt.');
    }
    return await new Promise((resolve, reject) => {
      if(closing||options.signal?.aborted)throw Error('Interrupted before dispatch');
      let entry=hostKey?chatHosts.get(hostKey):undefined;
      if(index&&entry?.retiring){
        if(entry.child.connected)entry.child.disconnect();
        chatHosts.delete(hostKey);entry=undefined;
      }
      if(entry&&(entry.child.exitCode!==null||!entry.child.connected)){clearTimeout(entry.timer);chatHosts.delete(hostKey);entry=undefined;}
      if(entry)clearTimeout(entry.timer);
      const child = entry?.child||spawn(node, [join(__dirname, 'operation.mjs')], { cwd: root, windowsHide: true,
        stdio: ['ignore', 'ignore', 'ignore', 'ipc'], env: { ...process.env, ...(index&&{UV_THREADPOOL_SIZE:'16'}), RIVYTT_CHECK_LEASES:join(directory,"check-leases"), NODE_OPTIONS: undefined, ELECTRON_RUN_AS_NODE: undefined } });
      if(hostKey&&!entry){
        child.on('error',()=>{});
        ownedChatHelpers.add(child);child.once('exit',()=>ownedChatHelpers.delete(child));
        child.on('message',response=>{if(response?.retired&&response.quarantined)operationQuarantined=true;});
        entry={child,sessionId:message.sessionId};chatHosts.set(hostKey,entry);
        if(chat){notify({started:child.pid});child.once('exit',()=>notify({exited:child.pid}));}
        child.once('exit',()=>{if(chatHosts.get(hostKey)?.child===child){clearTimeout(chatHosts.get(hostKey).timer);chatHosts.delete(hostKey);}});
      }
      let settled = false;
      activeOperation = child;
      let stopTimer;
      const abort=()=>{
        if(settled)return;
        if(child.connected)child.send({control:'cancel',traceId:message.traceId},()=>{});
        stopTimer=setTimeout(()=>{
          if(settled)return;
          if(process.platform==='win32'){
            const killer=spawn(join(process.env.SystemRoot||'C:\\Windows','System32','taskkill.exe'),['/PID',String(child.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});
            killer.once('error',()=>{operationQuarantined=true;child.kill();});
            killer.once('exit',code=>{if(code!==0)operationQuarantined=true;});
          }else child.kill();
        },message.action==='check-review'||message.action==='check-run'||message.repair||message.partner||message.template?8500:3000);
      };
      if(message.workers)options.steer?.(instruction=>{
        if(!settled&&child.connected)child.send({control:'steer',traceId:message.traceId,instruction},()=>{});
      });
      options.signal?.addEventListener('abort',abort,{once:true});
      const finish = (error, result) => {
        if (settled) return;
        settled = true;
        if (activeOperation === child) activeOperation = undefined;
        clearTimeout(timer);
        clearTimeout(stopTimer);options.signal?.removeEventListener('abort',abort);
        child.removeListener('message',onMessage);child.removeListener('error',onError);child.removeListener('close',onClose);
        if (error) {if(entry)entry.retiring=true;if(child.connected)child.send({control:'close'},()=>{});else child.kill();reject(error); }
        else {
          if(entry){entry.timer=setTimeout(()=>{entry.retiring=true;if(child.connected)child.send({control:'close'},()=>{});},5*60*1000);entry.timer.unref();}
          resolve(result);
        }
      };
      const timer = setTimeout(() => {operationQuarantined=true;finish(new Error('Desktop operation exceeded its deadline. Restart Rivytt before another operation.'));}, require('./graph-budget.cjs')(message)+50000);
      const onError=error=>finish(error),onClose=(code,signal)=>finish(new Error('Desktop operation stopped before recording a result (exit '+code+', signal '+signal+')'));
      const onMessage=response=>{
        if(response.retired){finish(new Error(response.quarantined?'Provider shutdown could not be confirmed. Restart Rivytt.':'Provider connection was closed. No automatic retry.'));return;}
        if(persistent&&response.traceId!==message.traceId)return;
        if(response.agentStep&&message.agentTask&&response.traceId===message.traceId){
          let ok=false;
          try{ok=options.record(response.agentStep);}catch{/* Fail closed before dispatch. */}
          if(child.connected&&!settled)child.send({control:'recorded',id:response.recordId,ok},()=>{});
          return;
        }
        if(response.quarantined)operationQuarantined=true;
        if(response.interaction&&message.template==='vite'&&!settled){
          const {id,bundle}=response.interaction;
          void options.preview(bundle).catch(()=>false).then(ok=>{
            if(child.connected&&!settled)child.send({control:'interaction',id,ok},()=>{});
          });
          return;
        }
        if(response.repair){if(!options.signal?.aborted)options.onProgress?.({repair:response.repair});return;}
        if(response.session){if(!options.signal?.aborted)options.onProgress?.({session:response.session});return;}
        if(typeof response.snapshot==='string'){
          if(response.snapshot.length<=12000&&!options.signal?.aborted)options.onProgress?.({text:response.snapshot,snapshotAt:response.snapshotAt});
          return;
        }
        if(typeof response.timing==='string'){
          if(stages.length<16&&/^(worker-ready|context-ready|auth-start|auth-ready|provider-start|provider-first-frame|provider-answer-step|provider-first-text|provider-complete|response-validated)$/.test(response.timing))stages.push({stage:response.timing,ms:performance.now()-started});
          options.onProgress?.({stage:response.timing});
          return;
        }
        finish(response.error ? Object.assign(new Error(response.error),{contextInvalid:response.contextInvalid===true}) : undefined, response.result);
      };
      child.once('error',onError);child.once('close',onClose);child.on('message',onMessage);
      child.send({...message,persistent,timingEnabled:true});
      if(options.signal?.aborted)abort();
    });
  } finally {
    release();
    if(['chat','draft'].includes(message.action)){
      const file=join(directory,'operation-timing.json');
      try{
        let rows=[];try{rows=JSON.parse(readFileSync(file,'utf8'));}catch{/* First trace. */}
        if(!Array.isArray(rows))rows=[];
        rows.push({version:1,traceId:/^[\da-f-]{36}$/i.test(message.traceId||'')?message.traceId:undefined,operation:message.action,at:Date.now(),stages,totalMs:performance.now()-started});
        writeFileSync(file+'.tmp',JSON.stringify(rows.slice(-100)),{mode:0o600});renameSync(file+'.tmp',file);
      }catch{/* Timing must never fail an operation. */}
    }
  }
}

function retire(id){
  if(id===undefined)catalogs.clear();
  for(const entry of chatHosts.values()){
    if(id!==undefined&&entry.sessionId!==id)continue;
    clearTimeout(entry.timer);entry.retiring=true;
    if(entry.child.connected)entry.child.send({control:'close'},()=>{});
  }
}
function close(){
  closing=true;
  for(const entry of chatHosts.values())clearTimeout(entry.timer);
  for(const child of ownedChatHelpers){
    if(child.pid&&child.exitCode===null){
      if(process.platform==='win32')spawnSync(join(process.env.SystemRoot||'C:\\Windows','System32','taskkill.exe'),['/PID',String(child.pid),'/T','/F'],{windowsHide:true,timeout:5000,stdio:'ignore'});
      else child.kill();
    }
  }
  chatHosts.clear();
  if (activeOperation?.pid && activeOperation.exitCode === null) {
    if (process.platform === 'win32') spawnSync(join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe'),
      ['/PID', String(activeOperation.pid), '/T', '/F'], { windowsHide: true, timeout: 5000, stdio: 'ignore' });
    else activeOperation.kill();
  }
}
return {operation,retire,close};
};
