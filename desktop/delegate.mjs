import {checkSnapshot} from './context.mjs';
import {discoverRepair,executionContextGrant,inspectProject,validateExecutionContext} from './project.mjs';
import {runtimeFor,python} from './runtime-adapters.mjs';
import {diagnose,runCandidate} from './isolated-check.mjs';
import {createHash} from 'node:crypto';
import {providerFinalReply} from '../src/planner/draft.ts';
import {partsOf} from './worker-graph.cjs';
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
function goalsFor(goal){
 const lines=goal.split(/\r?\n/).map(g=>g.trim()).filter(Boolean);
 const clauses=lines.length===1?lines[0].split(/(\s+then\s+)|\s+and\s+|;\s*/i).filter(g=>g!==undefined):lines;
 const goals=[];
 let barrier=[],next=false;
 for(const clause of clauses){
   if(/^\s*then\s*$/i.test(clause)){next=true;continue;}
   const deps=clause.trim().match(/^after\s+([\d, ]+):\s*(.+)$/i);
   if(/^after\s/i.test(clause.trim())&&!deps)throw Error('Use After 1,2: followed by a change.');
   const request=deps?deps[2]:clause.trim().replace(/^then\s+/i,'');
   if(next||/^then\s+/i.test(clause))barrier=goals.map((_,i)=>i);
   if(!request||(!goals.length&&/^then\s+/i.test(clause)))throw Error('Missing prerequisite or request.');
   goals.push({request,after:deps?deps[1].split(",").map(id=>Number(id)-1):barrier});next=false;
 }
 if(next||goals.length<2||goals.length>4)throw Error('Describe 2 to 4 changes, one per line. Start a line with “then” to wait for earlier proposals.');
 const done=new Set();
 function visit(i,stack=new Set()){
   if(!goals[i])throw Error('Missing prerequisite.');
   if(stack.has(i))throw Error('Dependency cycle.');
   if(done.has(i))return;
   const deps=goals[i].after;
   if(new Set(deps).size!==deps.length)throw Error('Duplicate prerequisite.');
   for(const j of deps)visit(j,new Set(stack).add(i));
   done.add(i);
 }
 goals.forEach((_,i)=>visit(i));
 return goals;
}
export function leadPlan(repository,goal,recipient,excluded=[]){
 const goals=goalsFor(goal);
 const pairs=goals.map(g=>discoverRepair(repository,g.request,recipient,excluded));
 if(pairs.some(p=>!p))return null;
 const selection={readPaths:[],newPaths:[],allowDelete:false,
   writePaths:pairs.map(p=>p.selection.writePaths[0]),checks:pairs.map(p=>p.selection.checks[0])};
 splitInputs(selection,goal);
 const integration=inspectProject(repository).checks.filter(p=>/^integration\.(test|spec)\.[cm]?js$/.test(p)&&!selection.checks.includes(p));
 if(integration.length===1)selection.checks.push(integration[0]);
 return pinSplit(repository,selection,recipient,excluded);
}
export function pinSplit(repository,selection,recipient,excluded){
 const grant=executionContextGrant(repository,selection,recipient);
 const inputs=checkSnapshot(repository,[...selection.checks.slice(1),...selection.writePaths],selection.checks[0],excluded);
 return {selection,grant:{...grant,splitBase:hash(inputs)}};
}
export function splitInputs(selection,goal){
 const goals=goalsFor(goal);
 const {writePaths,checks}=selection;
 const n=goals.length;
 if(new Set(writePaths).size!==n||new Set(checks).size!==checks.length||![n,n+1].includes(checks.length)||
    writePaths.length!==n||selection.readPaths.length||selection.newPaths.length||selection.allowDelete||
    new Set([...writePaths,...checks]).size!==checks.length+n)throw Error('Select one existing file and matching test per change, plus at most one shared integration test. No other files or deletions.');
 return goals.map(({request,after},i)=>({request,after,path:writePaths[i],check:checks[i]}));
}
export async function delegate(message,repo,ask,compile,signal,emit){
 if(message.localOnly||!message.partner||process.env.RIVYTT_CHECK_DOCKER==='0')throw Error('Delegation unavailable');
 const parts=message.workers?partsOf(message.lead.checkpoint):splitInputs(message.selection,message.goal);
 if(message.workers){
   const {validateGraph}=await import('./auto-graph.mjs');
   validateGraph(parts,message.selection,!!message.team);
   if(parts.length!==message.workers.length||message.lead.checkpoint.version!==2&&new Set(message.workers.map(w=>w.account)).size>2)throw Error('Invalid worker assignments.');
 }
 const count=message.selection.checks.length;
 const snapshot=()=>checkSnapshot(message.repository,[...message.selection.checks.slice(1),...message.selection.writePaths],parts[0].check,message.excluded);
 const original=snapshot(),base=hash(original);
 if(message.executionGrant?.splitBase&&message.executionGrant.splitBase!==base)throw Error('Split inputs changed. Approve again.');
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
 if(message.lead){
   const {runLead}=await import('./lead.mjs');
   const runtimes=new Map([[undefined,runtime]]);
   for(const part of parts){
     const adapter=runtimeFor(part.check);
     if(!runtimes.has(adapter))runtimes.set(adapter,await diagnose(stop,adapter));
   }
   return runLead({message,parts,count,original,base,runtime,ask,compile,signal:stop,emit,guard},(files,path,_runtime,signal,countTests)=>{
     const adapter=runtimeFor(path);
     return runCandidate(adapter?[files[0],...files.slice(1).filter(file=>file.path.endsWith(adapter===python?'.py':'.go'))]:files,
       path,runtimes.get(adapter),signal,countTests).then(result=>({...result,environment:runtimes.get(adapter).environment}));
   });
 }
 async function work({request,path,check,after},i){
   guard();
   const profile=i%2?message.partner:message.profile;
   const label='Worker '+(i+1);
   emit({stage:label+' · '+path});
   const context={request,scope:{readPaths:[path],writePaths:[path],checks:[check],finalChecks:[check],allowDelete:false,maxParallel:1},
     sources:[{path,text:original[i+count].text}],instruction:'Propose exactly one independent task. Replace only '+path+' and use only '+check+'.'};
   const response=await ask(context,stop,profile);
   guard();
   const task=response?.tasks?.[0];
   if(response?.version!==1||response.questions?.length!==0||response.tasks.length!==1||task?.edits?.length!==1||
     task.edits[0].path!==path||task.readPaths?.length!==1||task.readPaths[0]!==path||
     task.checks?.length!==1||task.checks[0]!==check||task.dependsOn?.length!==0)
     throw Error('Worker exceeded its approved scope.');
   emit({stage:label+' · proposal received'});
   return {task:{...task,id:'worker-'+(i+1),dependsOn:after.map(j=>'worker-'+(j+1))},reply:providerFinalReply(response.finalReply)};
 }
 const tasks=new Array(parts.length).fill(null);
 while(tasks.includes(null)){
   guard();
   const ready=parts.map((_,i)=>i).filter(i=>!tasks[i]&&parts[i].after.every(j=>tasks[j]));
   if(!ready.length)throw Error('Invalid dependency graph.');
   const wave=[ready[0]];
   const other=ready.find(i=>i%2!==ready[0]%2);
   if(parallel&&other!==undefined)wave.push(other);
   await Promise.allSettled(wave.map(async i=>{
     try{tasks[i]=await work(parts[i],i);}
     catch(error){if(!abort.signal.aborted)abort.abort(error);}
   }));
   stop.throwIfAborted();
 }
 const draft=compile({version:1,questions:[],tasks:tasks.map(result=>result.task)});
 const finalReply=tasks.map(result=>result.reply).filter(Boolean).join('\n\n');
 if(finalReply)draft.finalReply=finalReply;
 const files=original.slice(count).map(f=>({...f,text:draft.plan.tasks.find(t=>t.edits[0].path===f.path).edits[0].after}));
 const candidate=hash(files.map(({path,text})=>[path,text]));
 for(const test of original.slice(0,count)){
   guard();
   const result=await runCandidate([test,...files],test.path,runtime,stop);
   emit({stage:'Integrated '+test.path,status:result.status,candidate,environment:runtime.environment});
   if(result.status!=='exited')throw Error('Combined changes failed. Review the tasks.');
 }
 guard();return {draft,base};
}
