import React,{useEffect,useRef,useState} from 'react';
import {Terminal} from '@xterm/xterm';
import {FitAddon} from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import type {WorkspaceCommand} from './turn-command.generated';

type Session={key:string;revision?:string;closed?:boolean;error?:string;expires?:number;multi?:boolean;shells?:Shell[]};
type Shell={key:string;closed?:boolean};
type Frame={revision?:string;cursor:number;text:string;reset:boolean;closed?:boolean;error?:string};
const send=<T,>(command:WorkspaceCommand)=>window.rivyttDesktop.workspace(command) as Promise<T>;
export function TaskTerminal({id}:{id:string}){
 const [session,setSession]=useState<Session|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState(''),[selected,select]=useState<string>();
 const host=useRef<HTMLDivElement>(null),base={id,version:1 as const};
 const activeShell=session?.shells?.find(shell=>shell.key===selected);
 const activeKey=activeShell?.key??session?.key;
 const closed=session?.closed||activeShell?.closed;
 const fail=(e:unknown)=>setError(e instanceof Error?e.message:'Terminal unavailable.');
 useEffect(()=>{
   let alive=true;
   void send<Session|null>({...base,action:'term-status'}).then(value=>{if(alive)setSession(value);},fail).finally(()=>{if(alive)setBusy(false);});
   return ()=>{alive=false;};
 },[id]);
 useEffect(()=>{
   const key=activeKey;if(!key||!host.current)return;
   let active=true,cursor=0,timer:number|undefined;
   const term=new Terminal({scrollback:1000,fontSize:13,fontFamily:'Consolas, monospace',theme:{background:'#111111'},disableStdin:true});
   const fit=new FitAddon();term.loadAddon(fit);term.open(host.current);
   // Ignore clipboard sequences, including when replaying a saved screen.
   term.parser.registerOscHandler(52,()=>true);
   const scoped={...base,key};
   const markClosed=(error?:string)=>setSession(old=>{
     if(!old)return old;
     if(old.key===key)return {...old,closed:true,error};
     return {...old,shells:old.shells?.map(shell=>shell.key===key?{...shell,closed:true}:shell)};
   });
   const receive=async()=>{
     try{
       const frame=await send<Frame>({...scoped,action:'term-read',cursor});
       if(!active)return;
       cursor=frame.cursor;
       if(frame.revision)setSession(old=>old?.key===key&&old.revision!==frame.revision?{...old,revision:frame.revision}:old);
       if(frame.reset)term.reset();
       if(frame.text)term.write(frame.text);
       if(frame.closed){term.options.disableStdin=true;markClosed(frame.error);return;}
       term.options.disableStdin=false;
       timer=window.setTimeout(receive,frame.text?65:180);
     }catch(e){if(active){fail(e);term.options.disableStdin=true;markClosed('Connection lost. Reopen Terminal to check the session.');}}
   };
   term.onData(data=>{
     if(new TextEncoder().encode(data).length>4096){setError('Paste up to 4 KiB at a time.');return;}
     void send({...scoped,action:'term-write',data}).catch(fail);
   });
   term.onResize(({cols,rows})=>{if(active&&!closed)void send({...scoped,action:'term-resize',rows,cols}).catch(fail);});
   const observer=new ResizeObserver(()=>{if(active&&host.current?.clientWidth)fit.fit();});
   observer.observe(host.current);fit.fit();term.focus();void receive();
   return ()=>{active=false;clearTimeout(timer);observer.disconnect();term.dispose();};
 },[activeKey,id]);
 async function add(){
   if(!session)return;
   setBusy(true);setError('');
   try{
     const shell=await send<Shell>({...base,action:'term-add',key:session.key});
     setSession(old=>old?.key===session.key?{...old,shells:[shell]}:old);
     select(shell.key);
   }catch(e){fail(e);}finally{setBusy(false);}
 }
 async function toggle(){
   setBusy(true);setError('');
   try{
     if(activeShell){
       await send({...base,action:'term-stop',key:activeShell.key});
       setSession(old=>old?{...old,shells:[]}:old);select(undefined);
     }else if(session){await send({...base,action:'term-stop',key:session.key});setSession(null);select(undefined);}
     else setSession(await send<Session|null>({...base,action:'term-open'}));
   }catch(e){fail(e);}finally{setBusy(false);}
 }
 return <section className="task-terminal"><h3>Private terminal</h3>
   <p>Temporary Linux shell · 10 minutes · No network. Changes stay inside Docker. Closing this panel keeps the shell running.</p>
   {session?.shells?.length?<div role="group" aria-label="Terminal sessions">
     <button aria-pressed={!activeShell} onClick={()=>select(undefined)}>Terminal 1</button>
     <button aria-pressed={!!activeShell} onClick={()=>select(session.shells?.[0].key)}>Terminal 2</button>
   </div>:null}
   {session?.multi&&!session.closed&&!session.shells?.length&&<button disabled={busy} onClick={()=>void add()}>Add terminal</button>}
   <button disabled={busy} onClick={()=>void toggle()}>{busy?'Connecting…':session?closed?'Clear terminal':activeShell?'Close terminal':'Stop workspace shell':'Start terminal'}</button>
   {(error||session?.error)&&<p role="alert">{error||session?.error}</p>}
   {session&&<p role="status">{closed?'Shell ended · stored output only':'Connected to private shell'}</p>}
   {session?.revision&&<p>Private revision <code>{session.revision.slice(0,12)}</code> · Inspect with <code>node .rivytt-diff.cjs</code></p>}
   {session&&<div className="terminal-host"  ref={host}/>}
 </section>;
}
