import {useEffect,useState} from 'react';
import type {WorkspaceCommand} from './turn-command.generated';

type Command=Extract<WorkspaceCommand,{action:'automation'}>;
type Receipt={id:string;automation:string;scheduled:number;state:string;result:{files:number;checks:number;excluded:number;status?:'passed'|'failed'|'draft'}|null};
type Schedule={id:string;trigger:'daily'|'check';clock:string|null;zone:string|null;next:number|null;remaining:number;regression?:boolean;authorized:boolean;enabled:number};
type View={stopped:boolean;schedules:Schedule[];receipts:Receipt[];tool:{id:string;version:number;capabilities:string[];issuer:string}};
const send=<T,>(command:Command)=>window.rivyttDesktop.workspace(command) as Promise<T>;
const date=(value:number)=>new Date(value).toLocaleString();

export function Automations({id}:{id:string}){
 const [regression,setRegression]=useState(false),[source,setSource]=useState(''),[check,setCheck]=useState('');
 const [draft,setDraft]=useState<{id:string;source:string;check:string;baseline:string}>();
 const [view,setView]=useState<View>(),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [trigger,setTrigger]=useState<'daily'|'check'>('daily'),[clock,setClock]=useState('09:00');
 const [zone,setZone]=useState(()=>Intl.DateTimeFormat().resolvedOptions().timeZone),[budget,setBudget]=useState(5);
 const [next,setNext]=useState<number>(),[showForm,setShowForm]=useState(true);
 const run=<T,>(payload:Omit<Command,'action'|'version'|'id'>)=>send<T>({action:'automation',version:1,id,...payload});
 useEffect(()=>{
   let current=true,initial=true;setDraft(undefined);setSource('');setCheck('');
   const refresh=()=>void run<View>({op:'view'}).then(value=>{if(current){if(initial){initial=false;setShowForm(!value.schedules.length);}setView(value);setError(previous=>previous==='Could not read automation receipts.'?'':previous);}},()=>{if(current)setError('Could not read automation receipts.');});
   refresh();
   const timer=window.setInterval(refresh,2500);
   return()=>{current=false;clearInterval(timer);};
 },[id]);
 async function action(payload:Omit<Command,'action'|'version'|'id'>){
   setBusy(true);setError('');
   try{
     setDraft(undefined);
     if(payload.op==='skill'){
       const skill=await run<{source:string;check:string}>(payload);
       setSource(skill.source);setCheck(skill.check);
     }else if(payload.op==='draft')setDraft({...await run<{source:string;check:string;baseline:string}>(payload),id:payload.schedule!});
     else if(payload.op==='preview')setNext(await run<number>(payload));
     else{const result=await run(payload);if(payload.op==='create'&&result)setShowForm(false);setView(await run<View>({op:'view'}));}
   }catch(cause){setError(String(cause instanceof Error?cause.message:cause));}
   finally{setBusy(false);}
 }
 return <section className="automation-panel">
   <p>Local only. No model calls or project writes.</p>
   {view&&<>
     <p role="status">{view.stopped?'All automations stopped':'Global stop is off'}</p>
     <button type="button" disabled={busy} onClick={()=>void action({op:'stop',stop:!view.stopped})}>{view.stopped?'Resume automations':'Stop all automations'}</button>
   </>}
   <details className="automation-config" open={showForm} onToggle={event=>setShowForm(event.currentTarget.open)}>
   <summary>New schedule</summary>
   <fieldset disabled={busy||!view}>
     <legend className="sr-only">Repository report settings</legend>
     <label>Action<select value={regression?'check':'report'} onChange={e=>setRegression(e.target.value==='check')}>
       <option value="report">Repository report</option><option value="check">Regression check</option>
     </select></label>
     {regression&&<>
       <button type="button" onClick={()=>void action({op:'skill'})}>Load rivytt.skill.json</button>
       <label>Source file<input placeholder="src/total.cjs" value={source} maxLength={240} onChange={e=>setSource(e.target.value)}/></label>
       <label>Node test<input placeholder="src/total.test.cjs" value={check} maxLength={240} onChange={e=>setCheck(e.target.value)}/></label>
       <p>Save one local recovery copy. If the test fails, verify that copy in Docker.</p>
     </>}
     <label>Trigger<select value={trigger} onChange={event=>{setTrigger(event.target.value==='daily'?'daily':'check');setNext(undefined);}}>
       <option value="daily">Daily</option><option value="check">After a local check</option>
     </select></label>
     {trigger==='daily'&&<>
       <label>Time<input type="time" value={clock} onChange={event=>{setClock(event.target.value);setNext(undefined);}}/></label>
       <label>Time zone<input value={zone} maxLength={80} onChange={event=>{setZone(event.target.value);setNext(undefined);}}/></label>
       <button type="button" onClick={()=>void action({op:'preview',clock,zone})}>Preview next run</button>
       {next!==undefined&&<p role="status">Next run on this computer at {date(next)}</p>}
     </>}
     <label>Run limit<input type="number" min={1} max={30} value={budget} onChange={event=>setBudget(Number(event.target.value))}/></label>
     <button type="button" onClick={()=>void action({op:'create',trigger,clock,zone,budget,...(regression?{source,check}:{})})}>Approve schedule</button>
   </fieldset>
   </details>
   {error&&<p role="alert">{error}</p>}
   {view&&<details><summary>Tool permissions</summary><p>{view.tool.issuer} · {view.tool.id} v{view.tool.version}</p>
     <p>Reports use read-only local MCP counts. Regression checks run in offline Docker with two approved files. No publishing or model calls.</p></details>}
   <h3>Schedules</h3>
   {!view?.schedules.length&&<p>No schedules for this task.</p>}
   {view?.schedules.map(schedule=><article key={schedule.id}>
     <h4>{schedule.regression?'Regression check · ':''}{schedule.trigger==='daily'?'Daily at '+schedule.clock+' · '+schedule.zone:'After a local check'}</h4>
     <p>{!schedule.authorized?'Tool access revoked':schedule.enabled?'Enabled':'Disabled'} · {schedule.remaining} {schedule.regression?'checks':'reports'} left</p>
     {schedule.enabled&&schedule.authorized&&schedule.next&&<p>Next run {date(schedule.next)}</p>}
     <div className="actions">
       {schedule.authorized&&<button disabled={busy} onClick={()=>void action({op:'revoke',schedule:schedule.id})}>Revoke tool access</button>}
       {Boolean(schedule.enabled)&&<button disabled={busy} onClick={()=>void action({op:'disable',schedule:schedule.id})}>Disable schedule</button>}
     </div>
   </article>)}
   <h3>Run receipts</h3>
   {!view?.receipts.length&&<p>No report receipts yet.</p>}
   {view?.receipts.map(receipt=><details key={receipt.id}>
     <summary>{receipt.state} · {date(receipt.scheduled)}</summary>
     <p>Receipt {receipt.id}</p>
     {receipt.result?.status&&<p>{receipt.result.status==='draft'?'Regression found. Recovery copy passed.':receipt.result.status}</p>}
     {receipt.result?.status==='draft'&&!view.stopped&&view.schedules.some(s=>s.id===receipt.automation&&s.enabled&&s.authorized)&&<>
       <button disabled={busy} onClick={()=>void action({op:'draft',schedule:receipt.id})}>Inspect recovery draft</button>
       {draft?.id===receipt.id&&<><p>{draft.source} · Verified with {draft.check} at run time</p><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{draft.baseline}</pre></>}
     </>}
     {receipt.result&&!receipt.result.status&&<p>{receipt.result.files} eligible files · {receipt.result.checks} tests · {receipt.result.excluded} excluded entries</p>}
     {receipt.state==='missed'&&<p>Rivytt skipped this run while unavailable. Future runs keep the schedule.</p>}
   </details>)}
 </section>;
}
