const {createHash}=require('node:crypto');
const {branch}=require('./task-queue.cjs');
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const ready=message=>message.role==='assistant'&&message.status==='complete'&&typeof message.text==='string'&&message.text.trim();
const head=row=>row.messages.at(-1)?.id||'empty';
const token=(row,message)=>hash([row.id,message.id,message.kind,message.text,message.revision??null]);

module.exports=async function advanced({store,row,input,active,isBusy,notify,dev,core,confirm,profiles,recipientFor,dispatch,resourceUsage}){
 if(!row.project||row.importedScheduler)throw Error('Open a local project task.');
 const children=store.rows.filter(child=>child.parent?.task===row.id&&child.project===row.project&&!child.importedScheduler);
 const session=input.session&&children.slice(0,6).find(child=>child.id===input.session);
 if(input.session&&!session)throw Error('Discussion does not belong to this workspace.');
 const owner=session||row;
 const snapshot=target=>({id:target.id,title:target.title,head:head(target),busy:isBusy(target.id),turnId:isBusy(target.id)?target.turn?.id:undefined});
 if(input.op==='view'){
   const messages=owner.messages.slice(-16);
   return {task:row.id,root:snapshot(row),sessions:children.slice(0,6).map(snapshot),selected:snapshot(owner),
     messages:messages.map(({id,role,text,status})=>({id,role,text:text.slice(0,4096),status})),
     artifacts:owner.messages.filter(ready).slice(-16).reverse().map(message=>({id:message.id,title:message.kind==='plan'?'Plan summary':'Discussion reply',at:message.at,token:token(owner,message)})),
     checkpoints:owner.messages.filter(ready).slice(-16).reverse().map(message=>({id:message.id,at:message.at,token:token(owner,message)}))};
 }
 if(input.op==='artifact'||input.op==='fork'){
   const message=owner.messages.find(message=>message.id===input.message);
   if(!message||!ready(message)||token(owner,message)!==input.token)throw Error('Checkpoint or artifact changed. Refresh the workspace.');
   if(input.op==='artifact')return {id:message.id,session:owner.id,at:message.at,token:input.token,text:message.text.slice(0,12000)};
   if(active||isBusy(owner.id))throw Error('Wait for the active discussion.');
   if(children.length>=6)throw Error('This workspace already has six discussions.');
   const child=branch(store,owner,message,row);
   notify(row.id);return {id:child.id};
 }
 if(input.op==='new'){
   if(input.session||active||children.length>=6)throw Error('Finish the current action or open a fresh workspace.');
   const child=branch(store,row);
   notify(row.id);return {id:child.id};
 }
 if(input.op==='frame'){
   if(input.session)throw Error('Preview belongs to the root task.');
   return dev(row,{op:'frame'});
 }
 if(input.op==='usage'){
   if(input.session)throw Error('Read resources from the root task.');
   const terminal=await core?.execute({task:row.id,action:'term-status'});
   const preview=await dev(row,{op:'status'});
   return {mainBytes:process.memoryUsage.rss(),rendererBytes:resourceUsage?.(),preview:preview.ready,
     ...(terminal&&!terminal.closed&&{lease:{expires:terminal.expires,shells:1+(terminal.shells||[]).filter(shell=>!shell.closed).length,kind:preview.kind}})};
 }
 if(input.op==='stop'){
   if(!session||!input.turnId||!isBusy(session.id)||session.turn?.id!==input.turnId)throw Error('This discussion turn has already ended.');
   await dispatch({version:1,action:'interrupt',id:session.id,turnId:input.turnId});
   return snapshot(session);
 }
 if(input.op!=='send'||!session||!input.requestId||!input.text?.trim()||!input.profile||!input.head)
   throw Error('Choose a discussion and account, then enter a message.');
 if(isBusy(session.id)||input.head!==head(session))throw Error('Discussion changed. Review it before sending.');
 const profile=profiles()[input.profile];
 if(!Object.hasOwn(profiles(),input.profile)||!profile?.account)throw Error('Choose a connected account.');
 const generation=recipientFor(input.profile,profile).generation;
 const revision=session.contextRevision||0;
 const {safeText}=await import('../src/security.ts');
 if(!safeText(input.text))throw Error('Remove credential-like text before sending.');
 const check=()=>{
   if(input.head!==head(session)||isBusy(session.id)||!profiles()[input.profile]||
      recipientFor(input.profile,profiles()[input.profile]).generation!==generation)throw Error('Discussion or account changed. Review again.');
 };
 const grant=session.contextGrant;
 if(grant?.ranges.length||grant?.note)throw Error('This discussion has approved source. Use its full Chat view to review and send.');
 if(!grant||grant.recipient.id!==input.profile||grant.recipient.generation!==generation){
   if(!await confirm('Allow discussion with '+profile.name+'?', 'Send the message through the selected account. Project sources and the local fork excerpt stay private.'))return {cancelled:true};
   check();
   if((session.contextRevision||0)!==revision)throw Error('Discussion scope changed.');
   await dispatch({version:1,action:'context-approve',id:session.id,profile:input.profile,revision,
     selection:{ranges:[],excluded:session.contextExcluded||[]}});
   check();
 }
 const current=await dispatch({version:1,action:'send',id:session.id,text:input.text,requestId:input.requestId,mode:'ask',profile:input.profile});
 return {id:session.id,status:current.turn?.status};
};
