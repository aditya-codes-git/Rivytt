import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import type {Conversation,Profile,Recent,Task} from './types';
import type {WorkspaceCommand} from './turn-command.generated';
import './advanced-workspace.css';

type Command=Extract<WorkspaceCommand,{action:'advanced-workspace'}>;
type Session={id:string;title:string;head:string;busy:boolean;turnId?:string};
type Item={id:string;token:string;at:number;title?:string};
type Snapshot={task:string;root:Session;sessions:Session[];selected:Session;
  messages:{id:string;role:string;text:string;status?:string}[];artifacts:Item[];checkpoints:Item[]};
type Preview={png:string;revision:string};
type Artifact={id:string;session:string;at:number;token:string;text:string};
type Usage={mainBytes:number;rendererBytes?:number;preview:boolean;lease?:{expires:number;shells:number;kind?:string}};
type Layout={pane:'Compare'|'Discussion'|'Artifacts'|'Review';session:string;left:string;right:string;split:boolean;docked:boolean;width:number;focus:string;artifact:string};
const panes=['Compare','Discussion','Artifacts','Review'] as const;
const defaults:Layout={pane:'Compare',session:'',left:'',right:'',split:true,docked:false,width:50,focus:'heading',artifact:''};
const time=(at:number)=>new Date(at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
const textLimit=(text?:string|null)=>text==null?'(file absent)':text.length>12000?text.slice(0,12000)+'\n[Preview truncated]':text;
function storage(key:string){
 try{
   const value=JSON.parse(localStorage.getItem(key)||'{}');
   return {...defaults,...Object.fromEntries(Object.entries(defaults).filter(([name,v])=>typeof value?.[name]===typeof v)
     .map(([name])=>[name,value[name]])),pane:panes.includes(value?.pane)?value.pane:defaults.pane,
     width:Number.isFinite(value?.width)?Math.max(32,Math.min(68,value.width)):50} as Layout;
 }catch{return defaults;}
}
function keyNav(event:React.KeyboardEvent,values:readonly string[],value:string,change:(next:string)=>void){
 if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
 event.preventDefault();
 const i=values.indexOf(value),next=event.key==='Home'?0:event.key==='End'?values.length-1:(i+(event.key==='ArrowRight'?1:-1)+values.length)%values.length;
 const tabs=event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role=tab]');
 change(values[next]);tabs?.[next]?.focus();
}

export function AdvancedWorkspace({task,profiles,items,working,onPreview,onReview,onChat,packets,onPacket}:{
 task:Conversation;profiles:Profile[];items:Recent[];working:boolean;
 onPreview:()=>void;onReview:(id:string)=>void;onChat:(id:string)=>void;packets:string[];onPacket:(id:string)=>void;
}){
 const key='rivytt-advanced:'+task.id;
 const [layout,setLayout]=useState(()=>storage(key)),layoutRef=useRef(layout),mounted=useRef(true);
 const [snapshot,setSnapshot]=useState<Snapshot>(),[preview,setPreview]=useState<Preview|null>(),[artifact,setArtifact]=useState<Artifact>(),[usage,setUsage]=useState<Usage>();
 const [error,setError]=useState(''),[busy,setBusy]=useState(''),[refresh,update]=useState(0);
 const focusHost=useRef<HTMLElement>(null);
 const restoreTarget=useRef(layout.pane==='Artifacts'&&layout.artifact&&layout.focus==='heading'?'artifact-content':layout.focus);
 const restore=useRef(true),focusAfterFork=useRef(false),focusAfterArtifact=useRef(false),flight=useRef(false),artifactFence=useRef(0);
 const selected=layout.session||task.id;
 function change(patch:Partial<Layout>){
   const next={...layoutRef.current,...patch};layoutRef.current=next;
   try{localStorage.setItem(key,JSON.stringify(next));}catch{/* Keep the current layout if browser storage is full. */}
   setLayout(next);
 }
 function send<T>(op:Command['op'],extra:Partial<Command>={}){
   const command:Command={version:1,action:'advanced-workspace',id:task.id,op,...extra};
   return window.rivyttDesktop.workspace(command) as Promise<T>;
 }
 function fail(cause:unknown){if(mounted.current)setError(cause instanceof Error?cause.message:'Workspace operation failed.');}
 function viewSession(id:string){
   if((layoutRef.current.session||task.id)===id)return;
   artifactFence.current++;setArtifact(undefined);setError('');
   change({session:id===task.id?'':id,artifact:'',pane:layoutRef.current.pane==='Compare'&&layoutRef.current.docked?'Compare':'Discussion'});
 }
 useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
 useEffect(()=>{
   let active=true,pending=false,dirty=false,timer:ReturnType<typeof setTimeout>|undefined;
   async function load(){
     if(!active)return;
     if(pending){dirty=true;return;}
     pending=true;
     try{
       const value=await send<Snapshot>('view',selected===task.id?{}:{session:selected});
       if(active&&value.task===task.id&&value.selected.id===selected)setSnapshot(value);
     }catch(cause){if(active){
       if(selected!==task.id&&/does not belong/.test(String(cause)))viewSession(task.id);else fail(cause);
     }}finally{pending=false;if(dirty){dirty=false;void load();}}
   }
   const unsub=window.rivyttDesktop.onConversationChanged?.(id=>{
     if(timer===undefined&&(id===task.id||id===selected||id.startsWith('!core-')))
       timer=setTimeout(()=>{timer=undefined;void load();},100);
   });
   void load();
   return ()=>{active=false;clearTimeout(timer);unsub?.();};
 },[task.id,selected,refresh]);
 const current=snapshot?.selected.id===selected?snapshot:undefined;
 useLayoutEffect(()=>{
   if(!current||!restore.current&&!focusAfterFork.current&&!focusAfterArtifact.current)return;
   const saved=focusAfterFork.current?'side-composer':focusAfterArtifact.current?'artifact-content':restoreTarget.current;
   const waiting=saved==='artifact-content'&&layout.pane==='Artifacts'&&!artifact&&!error&&
      current.artifacts.some(item=>item.id===layout.artifact);
   if(waiting)return;
   restore.current=false;focusAfterFork.current=false;focusAfterArtifact.current=false;
   const root=focusHost.current;
   const element=root?.querySelector<HTMLElement>('[data-advanced-focus="'+CSS.escape(saved)+'"]');
   (element&&!element.hasAttribute('disabled')?element:root?.querySelector<HTMLElement>('#advanced-heading'))?.focus({preventScroll:true});
 },[current,artifact,error,layout.pane,layout.artifact]);

 async function operate(name:string,work:()=>Promise<void>){
   if(flight.current)return;
   flight.current=true;setBusy(name);setError('');
   try{await work();}catch(cause){fail(cause);}
   finally{flight.current=false;if(mounted.current)setBusy('');}
 }
 async function frame(){
   setPreview(undefined);
   const value=await send<Preview|null>('frame');
   if(mounted.current)setPreview(value&&/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(value.png)&&value.png.length<585000?value:null);
 }
 async function read(item:Item,focus=false){
   const generation=++artifactFence.current,owner=selected;
   const value=await send<Artifact>('artifact',{message:item.id,token:item.token,...(selected!==task.id&&{session:selected})});
   if(mounted.current&&artifactFence.current===generation&&(layoutRef.current.session||task.id)===owner&&value.session===owner){
     focusAfterArtifact.current=focus;setArtifact(value);change({artifact:item.id,...(focus&&{focus:'artifact-content'})});
   }
 }
 useEffect(()=>{
   if(layout.pane==='Artifacts'&&current&&layout.artifact&&!artifact){
     const item=current.artifacts.find(item=>item.id===layout.artifact);
     if(item)void read(item).catch(fail);
   }
 },[layout.pane,current,layout.artifact,artifact]);
 const workers=task.plan?.plan?.tasks.filter(item=>item.edits?.length)||[];
 const left=workers.find(item=>item.id===layout.left)||workers[0];
 const right=workers.find(item=>item.id===layout.right&&item.id!==left?.id)||workers.find(item=>item.id!==left?.id);
 const root=snapshot?.root;
 const sessions=root?[root,...snapshot.sessions]:[];
 const project=items.find(item=>item.id===task.id)?.projectKey;
 const inbox=items.filter(item=>(item.id===task.id||project&&item.projectKey===project)&&item.blocker==='Review plan').slice(0,12);
 const launch=(item?:Item)=>operate('Opening discussion…',async()=>{
   const result=await send<{id:string}>(item?'fork':'new',item?{message:item.id,token:item.token,...(selected!==task.id&&{session:selected})}:{});
   if(mounted.current){focusAfterFork.current=true;viewSession(result.id);update(n=>n+1);}
 });
 const discussion=current&&<section className="advanced-discussion" aria-label="Side discussion">
     <h3>{current.selected.title}</h3>
     <div className="advanced-transcript" tabIndex={0} aria-label="Discussion transcript">{current.messages.map(message=>
       <article key={message.id}><strong>{message.role==='user'?'You':message.role==='assistant'?'Rivytt':'Local activity'}</strong>
         <p>{message.text}</p></article>)}</div>
     {selected!==task.id&&<SideComposer key={selected} session={current.selected} profiles={profiles}
       post={async(text,profile)=>{
         const result=await send<{status?:string;cancelled?:boolean}>('send',{session:selected,head:current.selected.head,text,profile,requestId:crypto.randomUUID()});
         if(mounted.current)update(n=>n+1);return result.status==='complete';
       }}
       stop={()=>operate('Stopping discussion…',async()=>{await send('stop',{session:selected,turnId:current.selected.turnId});update(n=>n+1);})}/>}
     <div className="advanced-tools">
       {selected!==task.id&&<button data-advanced-focus="dock" aria-pressed={layout.docked} onClick={()=>{
         const docked=!layout.docked;change({docked,pane:docked?'Compare':'Discussion'});
         requestAnimationFrame(()=>focusHost.current?.querySelector<HTMLElement>('[data-advanced-focus="dock"]')?.focus());
       }}>{layout.docked?'Undock discussion':'Dock beside changes'}</button>}
       <button data-advanced-focus="open-chat" onClick={()=>onChat(selected)}>Open full Chat</button></div>
     <h3>Checkpoints</h3>
     {current.checkpoints.length?<ul className="advanced-list">{current.checkpoints.map((item,index)=><li key={item.id}>
       <span>{time(item.at)}</span><button data-advanced-focus={'fork-'+item.id} disabled={working||!!busy||current.selected.busy||sessions.length>=7}
         onClick={()=>void launch(item)}>Fork reply {current.checkpoints.length-index}</button></li>)}</ul>:<p>Complete a reply to create a checkpoint.</p>}
 </section>;
 return <section className="advanced-workspace" ref={focusHost} onFocusCapture={event=>{
   const focused=(event.target as HTMLElement).dataset.advancedFocus;
   if(focused&&layoutRef.current.focus!==focused)change({focus:focused});
 }} aria-labelledby="advanced-heading">
   <header className="advanced-head"><h2 id="advanced-heading" data-advanced-focus="heading" tabIndex={-1}>Advanced workspace</h2>
   <button disabled={working||!!busy||!current||sessions.length>=7} onClick={()=>void launch()} data-advanced-focus="new">New discussion</button></header>
   <div className="advanced-tabs" role="tablist" aria-label="Workspace sessions">
     {sessions.map(session=><button key={session.id} id={'advanced-session-'+session.id} role="tab"
       aria-controls="advanced-session-panel" aria-selected={selected===session.id} tabIndex={selected===session.id?0:-1}
       data-advanced-focus={'session-'+session.id} title={session.title} onClick={()=>viewSession(session.id)}
       onKeyDown={event=>keyNav(event,sessions.map(s=>s.id),session.id,viewSession)}>
       {session.id===task.id?'Main task':session.title}{session.busy?' · working':''}</button>)}
   </div>
   <div id="advanced-session-panel" role="tabpanel" aria-labelledby={'advanced-session-'+selected}>
   <div className="advanced-tabs" role="tablist" aria-label="Workspace panels">
     {panes.map(pane=><button key={pane} id={'advanced-tab-'+pane} role="tab" aria-controls="advanced-panel"
       aria-selected={layout.pane===pane} tabIndex={layout.pane===pane?0:-1} data-advanced-focus={'pane-'+pane}
       onClick={()=>change({pane})} onKeyDown={event=>keyNav(event,panes,pane,next=>change({pane:next as Layout['pane']}))}>{pane}</button>)}
   </div>
   <div id="advanced-panel" role="tabpanel" aria-labelledby={'advanced-tab-'+layout.pane}>
   {error&&<p role="alert">{error}</p>}{busy&&<p role="status">{busy}</p>}
   {layout.pane==='Compare'&&<>
     <div className="advanced-tools"><button aria-pressed={layout.split} disabled={!right} data-advanced-focus="split"
       onClick={()=>change({split:!layout.split})}>Split changes</button>
       {layout.split&&right&&<label>Left pane width<input type="range" min={32} max={68} value={layout.width} data-advanced-focus="width"
         onChange={event=>change({width:Number(event.target.value)})}/></label>}</div>
     <div className="advanced-layout" data-docked={layout.docked&&selected!==task.id}>
     <div className="advanced-comparison">
       <div className="advanced-diffs" style={{'--compare-left':layout.width+'fr','--compare-right':(100-layout.width)+'fr'} as React.CSSProperties}>
       {left?<WorkerDiff label="First worker" task={task} worker={left} choices={workers} select={id=>change({left:id})}/>:
         <p>Worker changes appear here after a plan is ready.</p>}
       {layout.split&&right&&<WorkerDiff label="Second worker" task={task} worker={right} choices={workers.filter(w=>w.id!==left?.id)} select={id=>change({right:id})}/>}
       </div>
       <section className="advanced-preview" aria-label="Private preview frame"><h3>Private preview</h3>
         {preview&&<img src={preview.png} alt="Snapshot of the running private preview" width={560}/>}
         {preview===null&&<p>Start a private preview in Browser, then capture a frame. Keep its window open during capture.</p>}
         <div className="advanced-tools"><button data-advanced-focus="browser" onClick={onPreview}>Browser controls</button>
         <button disabled={!!busy} data-advanced-focus="frame" onClick={()=>void operate('Capturing preview…',frame)}>Capture frame</button></div>
       </section>
     </div>
     {layout.docked&&selected!==task.id&&discussion}
     </div>
   </>}
   {layout.pane==='Discussion'&&discussion}
   {layout.pane==='Artifacts'&&current&&<>
     <h3>Session artifacts</h3>
     {!current.artifacts.length&&<p>Completed replies and plan summaries appear here.</p>}
     <ul className="advanced-list">{current.artifacts.map(item=><li key={item.id}>
       <button aria-pressed={artifact?.id===item.id} data-advanced-focus={'artifact-'+item.id}
         onClick={()=>void operate('Reading artifact…',()=>read(item,true))}>{item.title} · {time(item.at)}</button></li>)}</ul>
     {artifact&&artifact.session===selected&&current.artifacts.some(item=>item.id===artifact.id&&item.token===artifact.token)&&<pre className="advanced-artifact" tabIndex={0} data-advanced-focus="artifact-content"
       aria-label="Artifact text">{artifact.text}</pre>}
   </>}
   {layout.pane==='Review'&&<>
     <h3>Reviewer inbox</h3>
     {inbox.length||packets.length?<ul className="advanced-list">{packets.map(id=><li key={id}><button disabled={working} onClick={()=>onPacket(id)} data-advanced-focus={'packet-'+id}>Open verified packet · {id}</button></li>)}{inbox.map(item=><li key={item.id}><span>{item.title}</span>
       <button disabled={working} data-advanced-focus={'review-'+item.id} onClick={()=>onReview(item.id)}>Review changes</button></li>)}</ul>:<p>No plans waiting for review in this project.</p>}
     <h3>Local resources</h3>
     <button data-advanced-focus="resources" disabled={!!busy} onClick={()=>void operate('Reading local resources…',async()=>{
       const result=await send<Usage>('usage');if(mounted.current)setUsage(result);
     })}>Measure usage</button>
     {usage&&<ul><li>Desktop main process · {Math.round(usage.mainBytes/1048576)} MiB resident memory</li>{usage.rendererBytes!==undefined&&<li>Workspace renderer · {Math.round(usage.rendererBytes/1048576)} MiB resident memory</li>}<li>Private preview · {usage.preview?'open':'closed'}</li>
       <li>{usage.lease?usage.lease.shells+' private shells · lease expires '+time(usage.lease.expires):'No active terminal lease'}</li></ul>}
   </>}
   </div></div>
 </section>;
}

function WorkerDiff({label,task,worker,choices,select}:{label:string;task:Conversation;worker:Task;choices:Task[];select:(id:string)=>void}){
 return <section className="advanced-worker">
   <label>{label}<select data-advanced-focus={label} value={worker.id} onChange={event=>select(event.target.value)}>
     {choices.map(choice=><option key={choice.id} value={choice.id}>{task.plan?.intents[choice.id]?.goal||choice.id}</option>)}
   </select></label>
   {worker.edits?.slice(0,8).map(edit=><details key={edit.path} open={worker.edits?.length===1}>
     <summary>{edit.path}</summary><h4>Before</h4><pre>{textLimit(edit.before)}</pre><h4>Proposed</h4><pre>{textLimit(edit.after)}</pre>
   </details>)}
 </section>;
}

function SideComposer({session,profiles,post,stop}:{session:Session;profiles:Profile[];post:(text:string,profile:string)=>Promise<boolean>;stop:()=>Promise<void>}){
 const key='rivytt-side-draft:'+session.id;
 const [text,setText]=useState(()=>localStorage.getItem(key)||''),[profile,setProfile]=useState(profiles.length===1?profiles[0].id:''),[pending,setPending]=useState(false),[error,setError]=useState('');
 const flight=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 function save(next:string){localStorage.setItem(key,next);if(alive.current)setText(next);}
 async function send(){
   if(!text.trim()||flight.current||session.busy||!profile)return;
   flight.current=true;setPending(true);setError('');
   try{if(await post(text,profile)&&localStorage.getItem(key)===text)save('');}
   catch(cause){if(alive.current)setError(cause instanceof Error?cause.message:'Could not send discussion.');}
   finally{flight.current=false;if(alive.current)setPending(false);}
 }
 return <form className="advanced-compose" onSubmit={event=>{event.preventDefault();void send();}}>
   <label>Discussion draft<textarea rows={3} value={text} maxLength={4096} data-advanced-focus="side-composer" onChange={event=>save(event.target.value)}
     onKeyDown={event=>{if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)){event.preventDefault();void send();}}}/></label>
   <div className="advanced-tools"><label>Account<select value={profile} data-advanced-focus="side-account" disabled={session.busy||pending} onChange={event=>setProfile(event.target.value)}>
     <option value="">Choose account</option>{profiles.map(account=><option key={account.id} value={account.id}>{account.name}</option>)}
   </select></label>
   {session.busy?<button type="button" disabled={!session.turnId} onClick={()=>void stop()}>Stop discussion</button>:
     <button type="submit" disabled={!text.trim()||!profile||pending}>{pending?'Sending…':'Send discussion'}</button>}</div>
   {error&&<p role="alert">{error}</p>}
 </form>;
}
