import React,{useEffect,useState} from 'react';
import type {WorkspaceCommand} from './turn-command.generated';
import type {Conversation} from './types';
type Goal={intent:string;criterion:string;account?:string;constraint?:string;reason?:string;checks?:string[];paths?:string[]};
type Step={n:number;kind:string;started:number;finished?:number;outcome:{status:string;counts?:{tests:number;pass:number}}};
type Receipt=Goal&{revision:number;objective:string;state:string;assignments?:string[];steps?:Step[]};
export const goalCall=<T,>(command:Extract<WorkspaceCommand,{action:'goal-submit'|'goal-preview'|'goal-history'|'goal-revoke'}>)=>window.rivyttDesktop.workspace(command) as Promise<T>;
export type Submission={conversation?:Conversation;profile?:string;reason?:string};

export function AutoGoal({id,text,pin,refresh,disabled,notify}:{id:string;text:string;pin:string;refresh:number;disabled:boolean;notify:(value:string)=>void}){
 const [goal,setGoal]=useState<Goal>(),[history,setHistory]=useState<Receipt[]>([]);
 useEffect(()=>{
   let current=true;
   setGoal(undefined);
   const timer=setTimeout(()=>{
     if(text.trim())void goalCall<Goal>({version:1,action:'goal-preview',id,text,...(pin&&{pin})})
       .then(v=>{if(current)setGoal(v);},()=>{if(current)notify('Goal preview unavailable.');});
   },180);
   return ()=>{current=false;clearTimeout(timer);};
 },[id,text,pin,refresh]);
 useEffect(()=>{
   let current=true;
   void goalCall<Receipt[]>({version:1,action:'goal-history',id}).then(v=>{if(current)setHistory(v);},()=>{if(current)notify('Goal history unavailable.');});
   return ()=>{current=false;};
 },[id,refresh]);
 return <div className="auto-goal">
   <div role="status">{goal?<><strong>{goal.intent==='ask'?'Question':goal.intent==='plan'?'Plan':goal.intent==='change'?'Change':'Needs you'}</strong>
     {goal.account&&' · '+goal.account} · {goal.reason||goal.criterion}
     {!!goal.checks?.length&&' '+goal.checks.slice(0,2).join(', ')}</>:'Auto · Describe the outcome. Review before sharing.'}</div>
   {/\b(fix|repair)\b.*\b(button|checkout|form|mobile)\b/i.test(text)&&!goal?.criterion?.startsWith('Replay ')&&!goal?.criterion?.startsWith('Discover ')&&<small>Try “Fix mobile checkout” or specify the action and expected result.</small>}
   <details><summary>Goal history & permissions</summary>
     <p>For repairs, Auto looks for a Node test, a Python test_*.py suite or a Go *_test.go file. Python and Go support small, single-folder projects. Tests run offline in Docker.</p>
     <p>Auto uses an eligible account unless you pin one. Project approval lasts up to five requests or one hour. Each new scope needs approval.</p>
     <button type="button" disabled={disabled} onClick={()=>void goalCall<number>({version:1,action:'goal-revoke',id}).then(()=>notify('Saved Auto approval cleared for this project.'),()=>notify('Could not revoke approval.'))}>Revoke project approval</button>
     {!history.length&&<p>No goals submitted yet.</p>}
     {history.map(item=><article key={item.revision}><strong>#{item.revision} · {item.intent} · {item.state}</strong>
       <p>{item.objective}</p><p>{item.account} {item.reason||item.criterion}</p>
       {item.assignments?.map((line,i)=><p key={i} style={{whiteSpace:"pre-line"}}>{line}</p>)}
       {!!item.steps?.length&&<ol aria-label="Private repair history">{item.steps.map(({n,kind,started,finished,outcome})=>
         <li key={n}>{kind==='apply'?'Prepare private edits':kind} · {outcome.counts?outcome.counts.pass+'/'+outcome.counts.tests+' passed':outcome.status}
           {finished!==undefined&&' · '+(finished-started)+' ms'}</li>)}</ol>}
       </article>)}
   </details>
 </div>;
}
