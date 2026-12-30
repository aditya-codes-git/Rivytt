import React,{useState} from 'react';
import type {Conversation} from './types';

type SelectedEdit={path:string;after:string;fileHash:string};
type Props={conversation:Conversation;disabled:boolean;submit:(check:string,edits:SelectedEdit[],note:string)=>Promise<void>};
export function SelectiveReview({conversation,disabled,submit}:Props){
 const plan=conversation.plan?.plan,task=plan?.tasks[0],check=task?.checks?.[0];
 const [items,setItems]=useState(()=>task?.edits?.map(edit=>({...edit,selected:true,note:''}))??[]);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 if(plan?.tasks.length!==1||!check||task?.checks?.length!==1||plan.finalChecks.length!==1||plan.finalChecks[0]!==check||
   !/\.(test|spec)\.[cm]?js$/.test(check)||!items.length||items.length>8||items.some(e=>e.before===null||e.after===null))return null;
 const selected=items.filter(i=>i.selected);
 async function verify(check:string){
  setBusy(true);setError('');
  try{
   const edits=await Promise.all(selected.map(async item=>{
    const bytes=new TextEncoder().encode(item.before!);
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    return {path:item.path,after:item.after!,fileHash:Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('')};
   }));
   const notes=selected.filter(i=>i.note.trim()).map(i=>i.path+' · '+i.note.trim()).join('\n');
   if(notes.length>1024)throw Error('Shorten review notes to 1,024 characters.');
   await submit(check,edits,notes);
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <details className="local-editor" style={{width:'100%'}}>
  <summary>Review selected files</summary>
  <p>Recheck a private copy. Originals stay unchanged.</p>
  {items.map((item,index)=>{
   const patch=(change:Partial<typeof item>)=>setItems(old=>old.map((e,i)=>index===i?{...e,...change}:e));
   return <div key={item.path}>
    <label><input type="checkbox" checked={item.selected} disabled={busy} onChange={e=>patch({selected:e.target.checked})}/> {item.path}</label>
    {item.selected&&<details><summary>Edit and comment</summary>
     <pre>{item.before}</pre>
     <textarea aria-label={'Replacement for '+item.path} value={item.after??''} maxLength={8192} disabled={busy} onChange={e=>patch({after:e.target.value})}/>
     <input aria-label={'Local review note for '+item.path} placeholder="Local review note" value={item.note} maxLength={256} disabled={busy} onChange={e=>patch({note:e.target.value})}/>
    </details>}
   </div>;
  })}
  {error&&<p role="alert">{error}</p>}
  <button disabled={disabled||busy||!selected.length} onClick={()=>void verify(check)}>Verify {selected.length} selected</button>
 </details>;
}
