import {PrivateEditor} from './LocalEditor';
import React,{useEffect,useRef,useState} from 'react';
type Repair={id:string;path:string;before:string;after:string;evidence:string[]};
type Session={instance?:string;planned?:boolean;revision?:string;kind?:string;saved?:string;paths?:string[];ready:boolean;live:boolean;serving:boolean;logs:string[];target?:{tag:string;index:number};passed?:boolean;repair?:Repair};
type Props={id:string;checks:string[];profile:string;focusRepair?:string;correct:(text:string)=>void;review:()=>Promise<void>};
export function DevPreview({id,checks,profile,focusRepair,correct,review}:Props){
 const [state,set]=useState<Session>(),[error,fail]=useState(''),[expected,change]=useState(''),[busy,lock]=useState(''),[result,report]=useState('');
 const flight=useRef(0),working=useRef(false);
 const reviewPanel=useRef<HTMLElement>(null);
 useEffect(()=>{
   if(!focusRepair||focusRepair!==state?.repair?.id)return;
   reviewPanel.current?.focus({preventScroll:true});
   reviewPanel.current?.scrollIntoView({block:'start'});
 },[focusRepair,state?.repair?.id]);
 const send=(op:string)=>window.rivyttDesktop.workspace({version:1,action:'dev',id,op,...(op==='verify'?{expected}:{}),
   ...(op.startsWith('repair-')&&state?.repair?{revision:state.repair.id}:{})}) as Promise<Session>;
 async function run(op:string){
   if(working.current)return;
   working.current=true;flight.current++;lock(op);fail('');report('');
   try{
     if(op==='fix'){
       const accepted=await window.rivyttDesktop.workspace({version:1,action:'dev',id,op,expected,profile,requestId:crypto.randomUUID()});
       if(accepted)await review();else report('Correction cancelled.');
     }else{
       const next=await send(op);set(next);
       if(next.passed!==undefined)report(next.passed?'Interaction passed':'Expected text missing');
     }
   }catch(e){fail((e as Error).message);}finally{working.current=false;lock('');}
 }
 useEffect(()=>{
   let active=true;
   const update=()=>{
     if(working.current)return;
     const token=++flight.current;
     void send('status').then(v=>{if(active&&token===flight.current)set(v)},()=>{});
   };
   update();window.addEventListener('focus',update);
   const unsubscribe=window.rivyttDesktop.onConversationChanged?.(task=>{if(task===id)update();});
   const timer=state?.live?window.setInterval(update,2500):undefined;
   return ()=>{active=false;window.clearInterval(timer);window.removeEventListener('focus',update);unsubscribe?.();};
 },[id,state?.live]);
 const target=state?.target;
 return <section className="scope-summary dev-preview"><h3>Private preview</h3>
 <fieldset disabled={!!busy}>
 {state?.kind==='stack'&&<button onClick={()=>void run('restart')}>Restart API</button>}
 {['stack','next'].includes(state?.kind||'')&&<button onClick={()=>void run('renew')}>Renew private lease</button>}
 {!state?.ready?<><div className="preview-launchers"><button onClick={()=>void run('live')}>Start Node server</button>
 <button onClick={()=>void run('vite')}>Start Vite server</button>
 <button onClick={()=>void run('vite-hot')}>Start Vite with HMR</button>
 <button onClick={()=>void run('stack')}>Start React and Express</button>
 <button onClick={()=>void run('next')}>Start Next.js Pages</button>
 <button onClick={()=>void run('start')}>Start static preview</button></div>
 {state?.saved&&<p>Saved revision {state.saved.slice(0,12)} · Restart its server to resume. <button onClick={()=>void run('discard')}>Discard saved edits</button></p>}
 <p>Docker stops after 10 minutes. Save edits first.</p>
 <details><summary>Preview requirements</summary><p>Next.js Pages builds one static page. Vite HMR uses the pinned TypeScript starter.</p>
 <p>Static preview opens index.html, styles.css and app.js for 15 minutes.</p></details></>:<>
 <strong>{state.live?state.serving?(state.kind==='next'?'Next.js export ready':state.kind==='stack'?'React and Express running':state.kind==='vite-hot'?'Vite HMR running':state.kind==='vite'?'Vite server running':'Node server running'):'Waiting for server':'Static preview'}</strong>
 <div className="preview-actions"><button onClick={()=>void run('show')}>Reconnect</button><button onClick={()=>void run('stop')}>{state.live?'Stop server and terminal':'Stop preview'}</button>
 <button onClick={()=>void run('status')}>Refresh status</button></div>
 {state.repair&&<section aria-label="Verified private repair" ref={reviewPanel} tabIndex={-1}>
   <h4>Review repair in {state.repair.path}</h4>
   <p>Before · {state.repair.evidence[0]}</p><p>After · {state.repair.evidence[1]}</p>
   <details><summary>View source changes</summary><h5>Before</h5><pre>{state.repair.before}</pre><h5>After</h5><pre>{state.repair.after}</pre></details>
   <div className="preview-actions"><button className="primary" onClick={()=>void run('repair-apply')}>Apply to private workspace</button>
   <button onClick={()=>void run('repair-discard')}>Discard repair</button></div>
 </section>}
 {state.live&&state.revision&&<PrivateEditor key={state.instance} instance={state.instance} planned={state.planned} id={id} revision={state.revision} profile={profile} checks={checks} review={review}/>}
 {state.logs.length>0&&<pre role="log" tabIndex={0}>{state.logs.join('\n')}</pre>}
 {target&&<><label>After clicking {target.tag} #{target.index+1}, show<input value={expected} onChange={e=>{change(e.target.value);report('')}} maxLength={120}/></label>
 <button disabled={!expected.trim()||!state.serving} onClick={()=>void run('verify')}>Test click</button>
 <button disabled={!expected.trim()||!profile||!state.serving} onClick={()=>void run('fix')}>Fix and verify</button>
 <p>{profile?'Review the files before sending.':'Choose an account in Chat.'} Screenshots stay local. Failed checks block the plan.</p>
 <button disabled={!expected.trim()} onClick={()=>correct('Fix '+target.tag+' #'+(target.index+1)+' in the preview. Clicking it should show '+JSON.stringify(expected)+'.')}>Draft instruction instead</button></>}</>}
 </fieldset>
 {busy&&<p role="status">{busy==='fix'?'Checking the control and proposed change…':'Updating private preview…'}</p>}
 {result&&<p role="status">{result}</p>}{error&&<p role="alert">{error}</p>}</section>;
}
