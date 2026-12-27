import React,{useEffect,useState} from 'react';
import type {ContextRange,Conversation,Repository} from './types';

type BufferEntry={path:string;fileHash:string;original:string;after:string};
type Props={task:string;initial:ContextRange;repo:Repository;read:(path:string)=>Promise<ContextRange>;
  readPage:(start:number)=>Promise<ContextRange>;
  review:(check:string,edits:Pick<BufferEntry,'path'|'after'|'fileHash'>[])=>Promise<Conversation>;
  lock:(locked:boolean)=>void;close:()=>void;sharing:()=>void};
export function LocalEditor({task,initial,repo,read,readPage,review,lock,close,sharing}:Props){
 const [page,setPage]=useState(initial);
 async function goTo(start:number){
   setBusy(true);setError('');
   try{
     const next=await readPage(start);
     if(next.fileHash!==initial.fileHash||next.path!==initial.path)throw Error('File changed. Close this preview and open it again.');
     setPage(next);
   }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 const [buffers,setBuffers]=useState<BufferEntry[]>([]),[active,setActive]=useState(0);
 const layoutKey='rivytt-editor-layout:'+task;
 const [ratio,setRatio]=useState(()=>Math.max(20,Math.min(80,Number(localStorage.getItem(layoutKey))||50)));
 const [reference,setReference]=useState(-1);
 const [split,setSplit]=useState(localStorage.getItem(layoutKey+'-split')!=='off'),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [check,setCheck]=useState(repo.checks.length===1?repo.checks[0]:'');
 const current=buffers[active],changed=buffers.filter(b=>b.original!==b.after);
 const pinned=buffers[reference];
 const paired=pinned&&pinned!==current;
 useEffect(()=>{
   localStorage.setItem(layoutKey,String(ratio));
   localStorage.setItem(layoutKey+'-split',split?'on':'off');
 },[layoutKey,ratio,split]);
 const locked=busy||changed.length>0;
 useEffect(()=>{lock(locked);return ()=>lock(false);},[locked,lock]);
 useEffect(()=>{
   if(!locked)return;
   const before=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=true;};
   window.addEventListener('beforeunload',before);return ()=>window.removeEventListener('beforeunload',before);
 },[locked]);
 const snapshotKey=layoutKey+'-files';
 useEffect(()=>{
   if(buffers.length&&!busy)localStorage.setItem(snapshotKey,JSON.stringify({
     files:buffers.map(({path,fileHash})=>({path,fileHash})),reference,active
   }));
 },[active,buffers,reference,busy,snapshotKey]);
 async function restore(){
   setBusy(true);setError('');
   try{
     const snapshot=JSON.parse(localStorage.getItem(snapshotKey)||'null');
     if(!Array.isArray(snapshot?.files)||!snapshot.files.length||snapshot.files.length>8)throw Error('Invalid saved layout.');
     const restored:BufferEntry[]=[];
     for(const {path,fileHash} of snapshot.files){
       if(!repo.files.includes(path))throw Error('File unavailable. Reopen individually.');
       const current=await read(path);
       if(current.path!==path||current.fileHash!==fileHash||current.text===undefined)throw Error('Files changed. Reopen individually.');
       restored.push({path,fileHash,original:current.text,after:current.text});
     }
     setBuffers(restored);setReference(restored[snapshot.reference]?snapshot.reference:-1);setActive(restored[snapshot.active]?snapshot.active:0);
   }catch(e){localStorage.removeItem(snapshotKey);setError((e as Error).message);}finally{setBusy(false);}
 }
 async function open(path:string){
   if(busy||!path)return;
   const index=buffers.findIndex(b=>b.path===path);
   if(index>=0){setActive(index);return;}
   setBusy(true);setError('');
   try{
     const value=await read(path);
     if(path===initial.path&&value.fileHash!==initial.fileHash)throw Error('File changed. Close this preview and open it again.');
     if(value.text===undefined||value.path!==path)throw Error('Unable to read full file.');
     setActive(buffers.length);setBuffers([...buffers,{path,fileHash:value.fileHash,original:value.text,after:value.text}]);
   }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 async function submit(){
   setBusy(true);setError('');
   try{await review(check,changed.map(({path,fileHash,after})=>({path,fileHash,after})));}
   catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <div className="local-editor" onKeyDown={e=>{
   if(e.altKey&&buffers.length>1&&['ArrowLeft','ArrowRight'].includes(e.key)){
     e.preventDefault();setActive(i=>(i+(e.key==='ArrowLeft'?-1:1)+buffers.length)%buffers.length);
   }
 }}>
  <p>Private edits · No AI calls. Your files stay unchanged until you apply a verified result.</p>
  {error&&<p role="alert">{error}</p>}
  {!current?<><h3>{initial.path} · L{page.startLine}–{page.endLine}{initial.totalLines?' of '+initial.totalLines:''}</h3>
   <pre key={page.startLine} tabIndex={0} aria-label="Local file contents">{page.text}</pre>
   {!!initial.totalLines&&initial.totalLines>initial.endLine&&<div>
     <button disabled={busy||page.startLine===1} onClick={()=>void goTo(Math.max(1,page.startLine-40))}>Previous lines</button>
     <button disabled={busy||page.endLine>=initial.totalLines} onClick={()=>void goTo(page.endLine+1)}>Next lines</button>
   </div>}
   {(initial.fileBytes??0)>8192?<p>Preview only. Private edits support files up to 8 KiB.</p>:repo.files.includes(initial.path)&&!repo.discussionOnly
     ? <button disabled={busy} onClick={()=>void open(initial.path)}>Edit private copy</button>
     : <p>Preview only. This path is outside the editable snapshot. You can review it for discussion.</p>}
   {localStorage.getItem(snapshotKey)&&<button disabled={busy} onClick={()=>void restore()}>Restore panes</button>}
   <button disabled={busy} onClick={sharing}>Review sharing permissions</button></>:<>
   <div className="editor-tabs">{buffers.map((b,i)=><button key={b.path} aria-pressed={active===i} disabled={busy} onClick={()=>setActive(i)}>{b.path}{b.after!==b.original?' •':''}</button>)}
   <select aria-label="Open another file" disabled={busy||buffers.length>=8} value="" onChange={e=>void open(e.target.value)}><option value="">Open file…</option>{repo.files.map(p=><option key={p}>{p}</option>)}</select>
   <button aria-pressed={split} onClick={()=>setSplit(!split)}>Compare original</button>
   {buffers.length>1&&<select aria-label="Reference pane" value={reference} onChange={e=>setReference(Number(e.target.value))}>
    <option value={-1}>No reference file</option>{buffers.map((b,i)=><option key={b.path} value={i}>{b.path}</option>)}</select>}
   {(split||paired)&&<label>Pane width <input type="range" aria-label="Editor width" min={20} max={80} value={ratio} onChange={e=>setRatio(Number(e.target.value))}/></label>}</div>
   <div className="editor-panes" style={{'--edit-weight':ratio,'--read-weight':(100-ratio)/(paired&&split?2:1)} as React.CSSProperties}>
    {paired&&<pre tabIndex={0} aria-label={'Reference '+pinned.path}><strong>{pinned.path} · reference</strong>{'\n'}{pinned.after}</pre>}
    {split&&<pre tabIndex={0} aria-label="Original source"><strong>{current.path} · original</strong>{'\n'}{current.original}</pre>}
    <textarea key={current.path} aria-label={'Edit '+current.path} spellCheck={false} disabled={busy} value={current.after} onChange={e=>{
      const value=e.target.value.replace(/\r?\n/g,current.original.includes('\r\n')?'\r\n':'\n');
      setBuffers(buffers.map((b,i)=>i===active?{...b,after:value}:b));
    }}/></div>
   <div className="editor-tabs"><select aria-label="Independent verification" value={check} disabled={busy} onChange={e=>setCheck(e.target.value)}>
    <option value="">Choose a Node test…</option>{repo.checks.filter(p=>/\.(test|spec)\.[cm]?js$/.test(p)).map(p=><option key={p}>{p}</option>)}</select>
    <button className="primary" disabled={busy||!check||!changed.length} onClick={()=>void submit()}>Review changes ({changed.length})</button>
    {changed.length>0&&<button disabled={busy} onClick={close}>Discard edits</button>}
   </div>
   <p>Alt + Left / Right switches files. Up to eight files, 8 KiB each. {repo.checks.length?'Check inputs must be self-contained.':'Add an independent Node test to prepare a review.'}</p>
  </>}
 </div>;
}
