import {checkSnapshot} from './context.mjs';
import {validateExecutionContext} from './project.mjs';
import {diagnose,runCandidate} from './isolated-check.mjs';
import {createHash} from 'node:crypto';
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function splitInputs(selection,goal){
 const goals=goal.split(/\r?\n/).map(g=>g.trim()).filter(Boolean);
 const {writePaths,checks}=selection;
 if(goals.length!==2||new Set(writePaths).size!==2||new Set(checks).size!==2||checks.length!==2||
    writePaths.length!==2||selection.readPaths.length||selection.newPaths.length||selection.allowDelete||
    new Set([...writePaths,...checks]).size!==4)throw Error('Split needs two request lines, two existing writable files and two independent Node tests. No other files or deletions.');
 return goals.map((request,i)=>({request,path:writePaths[i],check:checks[i]}));
}
export async function delegate(message,repo,ask,compile,signal,emit){
 if(message.localOnly||!message.partner||process.env.RIVYTT_CHECK_DOCKER==='0')throw Error('Delegation unavailable');
 const parts=splitInputs(message.selection,message.goal);
 const snapshot=()=>checkSnapshot(message.repository,[parts[1].check,...message.selection.writePaths],parts[0].check,message.excluded);
 const original=snapshot(),base=hash(original);
 for(const file of original)if(repo.read(file.path).text!==file.text)throw Error('Working inputs differ from the approved revision.');
 const runtime=await diagnose(signal);
 const abort=new AbortController();
 const stop=AbortSignal.any([signal,abort.signal]);
 const parallel=message.partner.account!==message.profile.account;
 function guard(){
   stop.throwIfAborted();
   if(hash(snapshot())!==base)throw Error('Split inputs changed. Approve again.');
   validateExecutionContext(message.repository,message.selection,message.executionGrant,message.recipient);
 }
 async function work({request,path,check},i){
   guard();
   const profile=i?message.partner:message.profile;
   const label='Worker '+(i+1);
   emit({stage:label+' · '+path});
   const context={request,scope:{readPaths:[path],writePaths:[path],checks:[check],finalChecks:[check],allowDelete:false,maxParallel:1},
     sources:[{path,text:original[i+2].text}],instruction:'Propose exactly one independent task. Replace only '+path+' and use only '+check+'.'};
   const response=await ask(context,stop,profile);
   guard();
   const task=response?.tasks?.[0];
   if(response?.version!==1||response.questions?.length!==0||response.tasks.length!==1||task?.edits?.length!==1||
     task.edits[0].path!==path||task.readPaths?.length!==1||task.readPaths[0]!==path||
     task.checks?.length!==1||task.checks[0]!==check||task.dependsOn?.length!==0)
     throw Error('Worker exceeded its approved scope.');
   emit({stage:label+' · proposal received'});
   return {...task,id:'worker-'+(i+1)};
 }
 let tasks;
 if(parallel){
   const results=await Promise.allSettled(parts.map((p,i)=>work(p,i).catch(error=>{if(!abort.signal.aborted)abort.abort(error);throw error;})));
   stop.throwIfAborted();
   tasks=results.map(r=>r.value);
 }else tasks=[await work(parts[0],0),await work(parts[1],1)];
 const draft=compile({version:1,questions:[],tasks});
 const files=original.slice(2).map((f,i)=>({...f,text:draft.plan.tasks[i].edits[0].after}));
 const candidate=hash(files.map(({path,text})=>[path,text]));
 for(const test of original.slice(0,2)){
   guard();
   const result=await runCandidate([test,...files],test.path,runtime,stop);
   emit({stage:'Integrated '+test.path,status:result.status,candidate,environment:runtime.environment});
   if(result.status!=='exited')throw Error('Combined changes failed. Review both tasks.');
 }
 guard();return {draft,base};
}
