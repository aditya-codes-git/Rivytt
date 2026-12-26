import React,{useEffect,useState} from 'react';
import type {ContextRange,Conversation,Repository} from './types';

type BufferEntry={path:string;fileHash:string;original:string;after:string};
type Props={initial:ContextRange;repo:Repository;read:(path:string)=>Promise<ContextRange>;
  review:(check:string,edits:Pick<BufferEntry,'path'|'after'|'fileHash'>[])=>Promise<Conversation>;
  lock:(locked:boolean)=>void;close:()=>void;sharing:()=>void};
export function LocalEditor({initial,repo,read,review,lock,close,sharing}:Props){
 const [buffers,setBuffers]=useState<BufferEntry[]>([]),[active,setActive]=useState(0);
 const [split,setSplit]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [check,setCheck]=useState(repo.checks.length===1?repo.checks[0]:'');
 const current=buffers[active],changed=buffers.filter(b=>b.original!==b.after);
 const locked=busy||changed.length>0;
 useEffect(()=>{lock(locked);return ()=>lock(false);},[locked,lock]);
 useEffect(()=>{
   if(!locked)return;
   const before=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=true;};
   window.addEventListener('beforeunload',before);return ()=>window.removeEventListener('beforeunload',before);
 },[locked]);
 async function open(path:string){
   if(busy||!path)return;
   const index=buffers.findIndex(b=>b.path===path);
   if(index>=0){setActive(index);return;}
   setBusy(true);setError('');
   try{
     const value=await read(path);
     if(value.text===undefined||value.path!==path)throw Error('Unable to read full file.');
     setActive(buffers.length);setBuffers([...buffers,{path,fileHash:value.fileHash,original:value.text,after:value.text}]);
   }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 async function submit(){
   setBusy(true);setError('');
   try{await review(check,changed.map(({path,fileHash,after})=>({path,fileHash,after})));}
   catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <div className="local-editor">
  <p>Private edits · No AI calls. Your files stay unchanged until you apply a verified result.</p>
  {error&&<p role="alert">{error}</p>}
  {!current?<><h3>{initial.path} · L{initial.startLine}–{initial.endLine}</h3><pre tabIndex={0} aria-label="Local file contents">{initial.text}</pre>
   <button disabled={busy||!repo.files.includes(initial.path)} onClick={()=>void open(initial.path)}>Edit private copy</button>
   <button disabled={busy} onClick={sharing}>Review sharing permissions</button></>:<>
   <div className="editor-tabs">{buffers.map((b,i)=><button key={b.path} aria-pressed={active===i} disabled={busy} onClick={()=>setActive(i)}>{b.path}{b.after!==b.original?' •':''}</button>)}
   <select aria-label="Open another file" disabled={busy||buffers.length>=8} value="" onChange={e=>void open(e.target.value)}><option value="">Open file…</option>{repo.files.map(p=><option key={p}>{p}</option>)}</select>
   <button aria-pressed={split} onClick={()=>setSplit(!split)}>Compare original</button></div>
   <div className="editor-panes">{split&&<pre tabIndex={0} aria-label="Original source">{current.original}</pre>}
    <textarea key={current.path} aria-label={'Edit '+current.path} spellCheck={false} disabled={busy} value={current.after} onChange={e=>{
      const value=e.target.value.replace(/\r?\n/g,current.original.includes('\r\n')?'\r\n':'\n');
      setBuffers(buffers.map((b,i)=>i===active?{...b,after:value}:b));
    }}/></div>
   <div className="editor-tabs"><select aria-label="Independent verification" value={check} disabled={busy} onChange={e=>setCheck(e.target.value)}>
    <option value="">Choose a Node test…</option>{repo.checks.filter(p=>/\.(test|spec)\.[cm]?js$/.test(p)).map(p=><option key={p}>{p}</option>)}</select>
    <button className="primary" disabled={busy||!check||!changed.length} onClick={()=>void submit()}>Review changes ({changed.length})</button>
    {changed.length>0&&<button disabled={busy} onClick={close}>Discard edits</button>}
   </div>
   <p>Up to eight files, 8 KiB each. {repo.checks.length?'Check inputs must be self-contained.':'Add an independent Node test to prepare a review.'}</p>
  </>}
 </div>;
}
