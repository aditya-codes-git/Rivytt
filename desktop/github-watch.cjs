const {randomUUID}=require('node:crypto');
const {offline}=require('./github.cjs');

const maxWatches=8;
function watchService({services,read,locked,owner,notify,interval=60000}){
 const {conversations}=services;
 let timer,active,closed=false,cursor=0;
 function save(row){row.updatedAt=Date.now();conversations.save();notify(row.id);services.onGithubChange?.();}
 function stop(row,reason){
   if(active?.row===row)active.controller.abort();
   if(!row.githubWatch)return;
   row.githubWatch={...row.githubWatch,enabled:false,reason};
   if(row.githubLink)row.githubLink.attention=Boolean(reason);
   save(row);
 }
 function record(row,grant,view){
   if(row.githubWatch!==grant||!grant.enabled)return;
   if(view.state==='merged'){stop(row);return;}
   if(view.head!==grant.latest?.head&&grant.heads.includes(view.head)){
     stop(row,'The branch returned to a previously observed commit. Review before resuming.');
     return;
   }
   const key=view.fingerprint+':'+view.checks+':'+String(view.blocked);
   if(grant.seen.includes(key))return;
   const latest={head:view.head,checks:view.checks,review:view.blocked||view.feedback,at:Date.now()};
   if(view.head&&!grant.heads.includes(view.head))grant.heads=[...grant.heads,view.head].slice(-32);
   grant.seen=[...grant.seen,key].slice(-32);
   grant.latest=latest;
   row.githubLink={repo:grant.repo,issue:grant.issue,branch:grant.branch,head:view.head,owner:grant.owner,
     ownerProfile:grant.ownerProfile,attention:latest.checks==='failed'||latest.review};
   save(row);
 }
 async function tick(){
   if(closed||active)return;
   const entries=conversations.rows.filter(row=>row.githubWatch?.enabled);
   if(!entries.length)return;
   const row=entries[cursor++%entries.length],grant=row.githubWatch;
   if(offline(row,services))return;
   if(owner(grant.ownerProfile)?.generation!==grant.generation){
     stop(row,'Assigned account changed. Review before resuming.');
     return;
   }
   const controller=new AbortController();
   active={row,controller};
   try{
     await locked(row,async()=>{
       const view=await read(row,{...grant,op:'read'},{watch:grant,signal:controller.signal});
       if(owner(grant.ownerProfile)?.generation!==grant.generation)throw Error('Assigned account changed.');
       if(view&&!offline(row,services))record(row,grant,view);
     },true);
   }catch{
     if(!controller.signal.aborted&&row.githubWatch===grant&&!offline(row,services))
       stop(row,'Refresh paused. Check GitHub access, branch and assigned account before resuming.');
   }finally{active=undefined;}
 }
 function start(){
   if(!timer&&!closed){timer=setInterval(()=>void tick(),interval);timer.unref();}
 }
 async function enable(row,input,view){
   if(!view.bound||!view.head||!view.pr||!['open','draft'].includes(view.state)||!view.private||view.branch===view.base||
      !Number.isSafeInteger(view.accountId)||!Number.isSafeInteger(view.repositoryId)||view.stamp!==input.stamp)
     throw Error('Load an open PR on a clean private feature branch first.');
   const checkSlots=()=>{
     const active=conversations.rows.filter(item=>item!==row&&item.githubWatch?.enabled);
     if(active.length>=maxWatches)throw Error('Stop an existing GitHub watch before adding another.');
     if(active.some(item=>item.githubWatch.repositoryId===view.repositoryId&&item.githubWatch.branch===view.branch))
       throw Error('Another task already watches this feature branch.');
   };
   checkSlots();
   const prior=row.githubWatch;
   const assignment=owner(view.ownerProfile);
   const sameTask=prior?.repo===view.repo&&prior.branch===view.branch&&prior.issue===view.issue&&prior.ownerProfile===assignment?.id;
   const goal=sameTask?prior.goal:row.turn?.profile===assignment?.id
     ?row.messages.find(message=>message.role==='user'&&message.requestId===row.turn?.id)?.text:undefined;
   const criterion=input.criterion?.trim();
   if(!assignment||!goal||!criterion)throw Error('Use a task with an assigned worker and enter the criterion CI should protect.');
   if(!await services.confirm('Watch this GitHub task?',view.account+' · '+view.repo+' #'+view.issue+' · '+view.branch+
     '\nOwner · '+assignment.name+'\nCriterion · '+criterion+'\nReads status and review metadata while Rivytt runs. Writes require individual approval.'))return;
   if(closed||offline(row,services)||prior!==row.githubWatch||owner(view.ownerProfile)?.generation!==assignment.generation)
     throw Error('GitHub watch scope changed. Review again.');
   const grant={id:randomUUID(),enabled:true,repo:view.repo,branch:view.branch,issue:view.issue,accountId:view.accountId,
     repositoryId:view.repositoryId,ownerProfile:assignment.id,owner:assignment.name,generation:assignment.generation,
     goal:goal.slice(0,3200),criterion,seen:[],heads:[]};
   const fresh=await read(row,{...grant,op:'read'},{watch:grant});
   if(closed||offline(row,services)||prior!==row.githubWatch||owner(view.ownerProfile)?.generation!==assignment.generation||
      fresh.head!==view.head||fresh.pr!==view.pr||!fresh.bound||!['open','draft'].includes(fresh.state))
     throw Error('GitHub watch scope changed. Review again.');
   checkSlots();
   row.githubWatch=grant;
   record(row,grant,fresh);
   start();
 }
 async function prepare(row,input){
   const grant=row.githubWatch;
   if(!grant?.enabled||grant.latest?.head!==input.head||owner(grant.ownerProfile)?.generation!==grant.generation)
     throw Error('Review the current GitHub evidence and assigned account first.');
   const view=await read(row,{...grant,op:'read'},{watch:grant});
   if(row.githubWatch!==grant||view.head!==input.head||view.local!==view.head||!view.bound||
      view.state==='merged'||view.checks!=='failed'&&!view.blocked&&!view.feedback||
      owner(grant.ownerProfile)?.generation!==grant.generation)throw Error('GitHub evidence changed. Refresh before routing.');
   return {owner:grant.ownerProfile,text:'Fix the verified GitHub feedback for issue #'+grant.issue+' at '+view.head+
     '. Review the original goal and acceptance criterion below. Prepare a private fix and independent checks.\n\n'+
     'Original goal: '+grant.goal+'\nAcceptance criterion: '+grant.criterion};
 }
 return {start,stop,enable,prepare,tick,close(){closed=true;clearInterval(timer);active?.controller.abort();}};
}
module.exports={watchService};
