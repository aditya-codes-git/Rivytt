import {createHash} from 'node:crypto';
import {safeText} from '../src/security.ts';
import {reviewIds} from './agent-steps.cjs';
import {modelLabel} from './team-route.mjs';
import {providerFinalReply} from '../src/planner/draft.ts';
import {attemptId} from './worker-graph.cjs';

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&
  Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));

export function reviewResult(value,packet){
 if(!(exact(value,['verdict','edits'])||exact(value,['verdict','edits','finalReply']))||!Array.isArray(value.edits)||
    !['pass','repair','block'].includes(value.verdict)||value.edits.length>packet.files.length)
   throw Error('Invalid combined review. No changes applied.');
 const {verdict,edits}=value;
 if(verdict==='block')throw Error('Reviewer found an unresolved issue. Revise the request or inspect the tasks.');
 if(verdict==='pass'){
   if(edits.length||!packet.checksPassed)throw Error('Review cannot override the independent checks.');
   return [];
 }
 if(!packet.allowRepair||!edits.length)throw Error('Review correction limit reached. No changes applied.');
 const seen=new Set();
 for(const edit of edits){
   if(!exact(edit,['path','after']))throw Error('Unexpected review edit.');
   const source=packet.files.find(file=>file.path===edit.path);
   if(!source||seen.has(edit.path)||typeof edit.after!=='string'||!edit.after.trim()||edit.after===source.text||
      Buffer.byteLength(edit.after)>8192||!safeText(edit.after))
     throw Error('Reviewer returned an invalid replacement or exceeded the authorized scope.');
   seen.add(edit.path);
 }
 return edits;
}

// Each pass reviews the precise assembled sources checked locally. The model
// cannot select recipients, change scope, touch tests or adjudicate a failure.
export async function reviewCombined({team,workers,goal,ask,signal,guard,recordStep,emit},initial,verify){
 const {reviewer}=team,profile=workers[reviewer.index];
 const corrected=[];
 let candidate=initial;
 for(let index=0;index<reviewer.rounds;index++){
   guard();
   signal.throwIfAborted();
   const {files,failed}=candidate;
   const packet={request:goal,files,checksPassed:!failed,allowRepair:index+1<reviewer.rounds,
     ...(failed&&{failed:failed.type,...(failed.path&&{affectedSource:failed.path})})};
   const text=JSON.stringify(packet),requestBytes=Buffer.byteLength(text);
   if(!safeText(text)||requestBytes>Math.min(65536,profile.capabilities?.contextBytes??65536))
     throw Error('Combined review exceeds the approved context. Narrow the task.');
   const artifact=hash(files);
   const input=hash([reviewer,packet]),account=hash(profile.account);
   const step={taskId:'combined-review',kind:'review',round:index,input};
   const lease=team.version===2?{...step,account,attemptId:attemptId(step)}:{n:reviewIds[index],kind:'review',account,input};
   const label=modelLabel(reviewer);
   emit({stage:(index?'Rechecking corrections with ':'Reviewing combined changes with ')+label});
   await recordStep(lease);
   let status='failed',edits,finalReply;
   const start=performance.now();
   try{
     guard();signal.throwIfAborted();
     const result=await ask(packet,signal,profile,reviewer,true);
     guard();signal.throwIfAborted();
     edits=reviewResult(result,packet);
     finalReply=providerFinalReply(result.finalReply);
     status=edits.length?'corrected':'verified';
   }finally{
     await recordStep({...lease,outcome:{status:signal.aborted?'interrupted':status,artifact,
       model:reviewer.model,effort:reviewer.effort,provider:profile.provider||'codex',
       requestBytes,adapterMs:Math.round(performance.now()-start)}});
   }
   guard();signal.throwIfAborted();
   if(!edits.length){
     const proof={version:1,candidate:artifact,model:reviewer.model,effort:reviewer.effort,
       provider:profile.provider||'codex',rounds:index+1,corrected,checks:candidate.checks};
     emit({stage:'Combined review passed',candidate:artifact});
     return {draft:{...candidate.draft,...(finalReply&&{finalReply})},reviewProof:proof};
   }
   corrected.push(...edits.map(edit=>edit.path));
   emit({stage:'Rechecking '+corrected.length+' corrected '+(corrected.length===1?'file':'files')});
   candidate=await verify(edits);
   if(candidate.failed)throw Error('Corrected changes failed independent checks. Nothing applied.');
 }
 throw Error('Missing combined review.');
}
