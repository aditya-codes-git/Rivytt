const {createHash}=require('node:crypto');
const handoff=require('./handoff.cjs');

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const pending=row=>row.queue?.find(item=>item.target);
const grant=row=>hash([row.selection,row.executionGrant,row.contextGrant?.hash]);

function controller({store,core,recipient,permission,blocked,submit,notify}){
  const running=new Map();

  function persist(row,queue,commands=row.queuedCommands,orderChanged=true){
    const previous={queue:row.queue,queueRevision:row.queueRevision,queuedCommands:row.queuedCommands};
    Object.assign(row,{queue,queueRevision:(row.queueRevision||0)+Number(orderChanged),queuedCommands:commands});
    try{store.save();}catch(error){Object.assign(row,previous);throw error;}
    notify(row.id);
  }

  function change(row,item,fields){
    if(!row.queue?.includes(item))return;
    persist(row,fields?row.queue.map(entry=>entry===item?{...entry,...fields}:entry):row.queue.filter(entry=>entry!==item),row.queuedCommands,!fields);
    return fields&&row.queue.find(entry=>entry.id===item.id);
  }

  function verify(row,item){
    const identity=recipient(item.target.profile);
    if(!identity||identity.generation!==item.target.generation)throw Error('Account changed. Move the message to the composer and select an account.');
    if(item.scope!==handoff.discussionKey(row)||item.permission!==permission(row))throw Error('Project permissions or context changed. Review the message again.');
  }

  async function add(row,input){
    if(!core||!row.project||row.importedScheduler||row.standalone||row.localOnly)throw Error('Choose a project chat to queue a message.');
    const text=input.text.trim();
    const digest=hash([text,input.profile,input.model,input.effort]);
    const identity=recipient(input.profile),scope=handoff.discussionKey(row),policy=permission(row),acceptedGrant=grant(row);
    const {safeText}=await import('../src/security.ts');
    if(!text||!safeText(text)||input.effort&&!input.model)throw Error('Enter a valid message without credentials.');
    const commands=row.queuedCommands||{};
    if(Object.hasOwn(commands,input.requestId)){
      if(commands[input.requestId]!==digest)throw Error('Queue request ID was already used for a different message.');
      return;
    }
    if(!store.rows.includes(row))throw Error('Conversation was removed.');
    if(input.revision!==(row.queueRevision||0))throw Error('Queue changed. Review and send again.');
    if((row.queue?.length||0)>=12||Object.keys(commands).length>=1000)throw Error('Queue limit reached.');
    if(!identity)throw Error('Choose an available account.');
    verify(row,{target:{profile:input.profile,generation:identity.generation},scope,permission:policy});
    persist(row,[...(row.queue||[]),{id:input.requestId,text,state:'queued',
      target:{profile:input.profile,generation:identity.generation,name:identity.name,model:input.model,effort:input.effort},
      scope,permission:policy,acceptedGrant}],{...commands,[input.requestId]:digest});
  }

  function check(row,item){
    if(!store.rows.includes(row)||pending(row)!==item)throw Error('Queued message was canceled or moved.');
    verify(row,item);
  }

  const status=(row,item)=>core.goal({op:'goal-status',task:row.id,id:item.id});

  function outcome(row,item){
    const index=row.messages.findIndex(message=>message.role==='user'&&message.requestId===item.id);
    if(index<0)return;
    const reply=row.messages[index+1];
    if(reply?.role==='assistant'&&reply.status==='complete'){
      if(row.delivery?.id!==item.id||row.delivery.state==='complete')return 'complete';
      if(row.delivery.state==='stopped'||row.delivery.state==='attention')return 'held';
    }
    if(row.turn?.id===item.id&&row.turn.status==='error')return 'held';
    if(row.turn?.id===item.id&&row.turn.status==='interrupted'&&!row.turn.recovery)return 'held';
  }

  async function drain(row){
    let item=pending(row);
    if(!item||blocked(row)||!['queued','sending'].includes(item.state))return;
    if(item.state==='sending'){
      const result=outcome(row,item);
      if(result==='complete')return change(row,item);
      const receipt=await status(row,item);
      if(pending(row)!==item||blocked(row))return;
      if(receipt?.dispatch&&(result!=='held'||/core|disconnect|connection/i.test(row.turn?.stage||'')))
        return change(row,item,{state:'uncertain',reason:'Delivery uncertain. Review the earlier attempt before sending again.'});
      if(result==='held'||row.messages.some(message=>message.requestId===item.id))
        return change(row,item,{state:'held',reason:'Review the earlier attempt before continuing.'});
      if(receipt?.goal)return change(row,item,{state:'held',reason:'Approval was interrupted after reservation. Review the message again.'});
    }
    if(row.turn?.recovery&&row.turn.id!==item.id&&item.after!==row.turn.id){
      const prior=await status(row,row.turn);
      if(pending(row)!==item||blocked(row))return;
      if(prior?.dispatch||row.messages.some(message=>message.requestId===row.turn.id))
        return change(row,item,{state:'held',reason:'The earlier response was interrupted. Review it before continuing.',resumeAfter:row.turn.id});
    }
    try{check(row,item);}catch(error){return change(row,item,{state:'held',reason:error.message});}
    item=change(row,item,{state:'sending'});
    if(!item)return;
    try{
      const currentGrant=grant(row);
      const guard=()=>{
        check(row,item);
        if(grant(row)!==currentGrant)throw Error('Project context changed during queue review. Review the message again.');
      };
      guard.changedGrant=item.acceptedGrant!==currentGrant;
      const result=await submit(row,item,guard);
      if(!row.queue?.includes(item))return;
      if(row.delivery?.id===item.id&&row.delivery.state==='running')return;
      if(outcome(row,item)==='complete')return change(row,item);
      const receipt=await status(row,item);
      const uncertain=receipt?.dispatch==='unknown'&&/core|disconnect|connection/i.test(row.turn?.stage||'');
      change(row,item,{state:uncertain?'uncertain':'held',reason:uncertain?'Delivery uncertain. Review the earlier attempt before sending again.':
        result?.reason||row.turn?.stage||'Review this message before continuing.'});
    }catch(error){
      if(!row.queue?.includes(item))return;
      const receipt=await status(row,item);
      if(receipt?.dispatch)return change(row,item,{state:'uncertain',reason:'Delivery uncertain. Review the earlier attempt before sending again.'});
      change(row,item,{state:'held',reason:error.message});
    }
  }

  function schedule(row,attempt=0){
    if(!core||!pending(row)||blocked(row)||running.has(row.id))return;
    const run=Promise.resolve().then(()=>drain(row));
    running.set(row.id,run);
    void run.then(()=>{
      running.delete(row.id);
      if(['queued','sending'].includes(pending(row)?.state))schedule(row);
    },()=>{
      running.delete(row.id);
      // Core can be between generations. Preserve the archive and consult its ledger again.
      if(attempt<4){const retry=setTimeout(()=>schedule(row,attempt+1),2000);retry.unref();}
      else{
        const item=pending(row);
        if(item?.state==='sending'){
          try{change(row,item,{state:'uncertain',reason:'Recovery ledger unavailable. Review this message before sending again.'});}
          catch{/* Keep the previous durable state for restart. */}
        }
      }
    });
  }

  return {add,schedule,active:row=>running.has(row.id),resume(row,item){
    if(item!==pending(row)||!item.resumeAfter)throw Error('This message requires a fresh submission.');
    verify(row,item);
    change(row,item,{state:'queued',after:item.resumeAfter,resumeAfter:undefined,reason:undefined});
  }};
}

module.exports={controller,pending};
