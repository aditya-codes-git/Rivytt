import React,{useEffect,useState} from 'react';
type Session={ready:boolean;logs:string[];target?:{tag:string;index:number};passed?:boolean};
export function DevPreview({id,correct}:{id:string;correct:(text:string)=>void}){
 const [state,set]=useState<Session>(),[error,fail]=useState(''),[expected,change]=useState(''),[busy,lock]=useState(false);
 const send=(op:string)=>window.rivyttDesktop.workspace({version:1,action:'dev',id,op,...(op==='verify'?{expected}:{})}) as Promise<Session>;
 async function run(op:string){
   lock(true);fail('');
   try{set(await send(op));}catch(e){fail((e as Error).message);}finally{lock(false);}
 }
 useEffect(()=>{let alive=true;const update=()=>void send('status').then(v=>{if(alive)set(v)},()=>{});
 update();window.addEventListener('focus',update);return ()=>{alive=false;window.removeEventListener('focus',update)};},[id]);
 const target=state?.target;
 return <section className="scope-summary"><h3>Private preview</h3>
 <p>Local index.html, styles.css and app.js · offline · 15 minutes</p>
 <fieldset disabled={busy}><button onClick={()=>void run('start')}>{state?.ready?'Restart preview':'Start preview'}</button>
 {state?.ready&&<><button onClick={()=>void run('show')}>Reconnect</button><button onClick={()=>void run('stop')}>Stop preview</button>
 <button onClick={()=>void run('status')}>Refresh status</button>
 <pre role="log">{state.logs.join('\n')}</pre>
 {target&&<><label>After clicking {target.tag} #{target.index+1}, show<input value={expected} onChange={e=>change(e.target.value)} maxLength={120}/></label>
 <button disabled={!expected.trim()} onClick={()=>void run('verify')}>Test click</button>
 <button disabled={!expected.trim()} onClick={()=>correct('Fix '+target.tag+' #'+(target.index+1)+' in index.html / app.js. Clicking it should show '+JSON.stringify(expected)+'.')}>Draft correction</button>
 <p>Only the editable instruction enters your draft. Screenshot stays local.</p></>}</>}</fieldset>
 {error&&<p role="alert">{error}</p>}</section>;
}
