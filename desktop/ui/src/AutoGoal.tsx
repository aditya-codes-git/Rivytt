import React,{useEffect,useState} from 'react';
import type {WorkspaceCommand} from './turn-command.generated';
import type {Conversation} from './types';
type Goal={intent:string;criterion:string;account?:string;constraint?:string;reason?:string;checks?:string[];paths?:string[]};
type Step={n:number;kind:string;started:number;finished?:number;outcome:{status:string;action?:string;files?:number;counts?:{tests:number;pass:number};requestBytes?:number;adapterMs?:number;overlapMs?:number;hostCpuMs?:number;hostPeakKiB?:number}};
const toolNames:Record<string,string>={inspect:'Inspect snapshot',apply:'Prepare private edits',provider:'Agent',search:'Search approved sources',read:'Read approved source',check:'Independent check',worker:'Worker','repair-worker':'Worker correction',review:'Combined review'};
type Receipt=Goal&{revision:number;objective:string;state:string;assignments?:string[];steps?:Step[]};
export const goalCall=<T,>(command:Extract<WorkspaceCommand,{action:'goal-submit'|'goal-preview'|'goal-history'|'goal-revoke'|'goal-permissions'}>)=>window.rivyttDesktop.workspace(command) as Promise<T>;
export type Submission={localPreview?:boolean;conversation?:Conversation;profile?:string;reason?:string};

// Export only bounded counters. Exclude paths, prompts, profile identifiers, source and errors.
function Resources({steps}:{steps:Step[]}){
 const [label,setLabel]=useState('Copy redacted metrics');
 const numbers=steps.map(({outcome:o})=>[o.adapterMs,o.overlapMs,o.requestBytes,o.hostCpuMs,o.hostPeakKiB]
   .map(value=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value:null));
 const peak=Math.max(0,...numbers.map(row=>row[4]||0));
 if(!peak)return null;
 const cpu=Math.max(0,...numbers.map(row=>row[3]||0));
 const copy=()=>navigator.clipboard.writeText(JSON.stringify({version:1,
   columns:['adapterMs','overlapMs','requestBytes','hostCpuMs','hostPeakKiB'],rows:numbers}))
   .then(()=>setLabel('Metrics copied'),()=>setLabel('Clipboard unavailable'));
 return <p>Coordinator through worker checks · {Math.ceil(peak/1024)} MiB peak · {cpu} ms CPU <button type="button" onClick={()=>void copy()}>{label}</button></p>;
}

export function GoalHistory({id,refresh,disabled}:{id:string;refresh:number;disabled:boolean}){
 const [history,setHistory]=useState<Receipt[]>([]),[failed,setFailed]=useState(false);
 useEffect(()=>{
   let current=true;
   setFailed(false);
   void goalCall<Receipt[]>({version:1,action:'goal-history',id}).then(v=>{if(current)setHistory(v);},()=>{if(current)setFailed(true);});
   return ()=>{current=false;};
 },[id,refresh]);
 return <details className="request-history"><summary>Request history</summary>
     <ProjectPermission id={id} refresh={refresh} disabled={disabled}/>
     {failed?<p role="status">Request history unavailable.</p>:!history.length&&<p>No requests submitted yet.</p>}
     {history.map(item=><article key={item.revision}><strong>#{item.revision} · {item.intent} · {item.state}</strong>
       <p>{item.objective}</p><p>{item.account} {item.reason||item.criterion}</p>
       {item.assignments?.map((line,i)=><p key={i} style={{whiteSpace:"pre-line"}}>{line}</p>)}
       {item.steps&&<Resources steps={item.steps}/>}
       {!!item.steps?.length&&<ol aria-label="Private repair history">{item.steps.map(({n,kind,started,finished,outcome})=>
         <li key={n}>{toolNames[kind]||kind} · {outcome.counts?outcome.counts.pass+'/'+outcome.counts.tests+' passed':outcome.action||outcome.status}
           {outcome.files!==undefined&&' · '+outcome.files+(outcome.files===1?' file':' files')}
           {finished!=null&&' · '+(finished-started)+' ms'}
           {outcome.requestBytes!==undefined&&' · '+outcome.requestBytes+' context bytes · '+outcome.adapterMs+' ms adapter'}{outcome.overlapMs!==undefined&&' · '+outcome.overlapMs+' ms concurrent'}</li>)}</ol>}
       </article>)}
   </details>;
}


type Permission={remaining:number;expires:number;recipient:string;intent:string;paths:string[]|null};
export function ProjectPermission({id,refresh,disabled}:{id:string;refresh:number;disabled:boolean}){
 const [permission,setPermission]=useState<Permission|null>(null);
 const [ready,setReady]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{
   let active=true;
   setReady(false);setError('');
   void goalCall<Permission|null>({version:1,action:'goal-permissions',id}).then(value=>{
     if(active){setPermission(value);setReady(true);}
   },()=>{if(active)setError('Could not load project permissions.');});
   return ()=>{active=false;};
 },[id,refresh]);
 async function revoke(){
   setBusy(true);setError('');
   try{await goalCall<number>({version:1,action:'goal-revoke',id});setPermission(null);}
   catch{setError('Could not revoke the project preset.');}
   finally{setBusy(false);}
 }
 const preset=permission&&permission.expires>Date.now()?permission:null;
 return <section className="project-permission" aria-label="Project permissions">
   <p role="status">{!ready?'Reading permissions…':preset?'Saved '+preset.intent+' scope':'No saved permission'}</p>
   {preset&&<>
     <p>{preset.recipient} · {preset.remaining} requests left · expires {new Date(preset.expires).toLocaleTimeString()}</p>
     <p>{preset.paths===null?'Older preset. Reapprove to show its current source scope.':preset.paths.length?preset.paths.join(', '):'No project source files'}</p>
     <button type="button" disabled={busy||disabled} onClick={()=>void revoke()}>Revoke project preset</button>
   </>}
   <p>Trusted scope remembers the listed sources for this account. Changed scope and external actions need permission.</p>
   {error&&<p role="alert">{error}</p>}
 </section>;
}
