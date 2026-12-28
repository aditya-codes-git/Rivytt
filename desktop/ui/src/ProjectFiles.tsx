import React,{useEffect,useRef,useState} from 'react';
import type {Conversation,Repository} from './types';
import type {ContextCommand} from './turn-command.generated';

type Inventory={paths:string[];packages:{root:string;stacks:string[]}[];omitted:number};
type Props={conversation:Conversation;repo:Repository;recipient:string;disabled:boolean;onOpen:(path:string)=>void};
const lookup=(input:ContextCommand)=>window.rivyttDesktop.workspace(input);

export function ProjectFiles({conversation,repo,recipient,disabled,onOpen}:Props){
 const [inventory,setInventory]=useState<Inventory>();
 const [error,setError]=useState('');
 const [refresh,setRefresh]=useState(0);
 const [scope,setScope]=useState('');
 const [query,setQuery]=useState('');
 const [limit,setLimit]=useState(100);
 const cancelLookup=useRef<()=>void>(()=>{});
 const id=conversation.id;
 useEffect(()=>{
   const requestId=crypto.randomUUID();
   let active=true;
   const timer=setTimeout(()=>{
     void lookup({version:1,action:'context-index',id,requestId,inventory:true}).then(value=>{
       if(active){active=false;setInventory(value as Inventory);}
     },reason=>{
       if(active){active=false;setError(reason instanceof Error?reason.message:'Could not read project files.');}
     });
   },50);
   const cancel=()=>{
     clearTimeout(timer);
     if(active){
       active=false;
       void lookup({version:1,action:'context-cancel',id,requestId}).catch(()=>{});
     }
   };
   cancelLookup.current=cancel;
   return cancel;
 },[id,refresh]);

 const approved=new Set(conversation.context?.recipient.id===recipient?conversation.context.ranges.map(r=>r.path):[]);
 const packages=inventory?.packages??[];
 const current=packages.find(p=>p.root===scope);
 const prefix=current&&scope!=='.'?scope+'/':'';
 const term=query.trim().toLowerCase();
 const matches=inventory?.paths.filter(path=>path.startsWith(prefix)&&path.toLowerCase().includes(term))??[];
 const checks=new Set(repo.checks);
 const available=matches.filter(p=>checks.has(p)).length;
 const stacks=current?.stacks??[...new Set(packages.flatMap(item=>item.stacks))];
 return <>
   <div className="inventory-heading">
     <strong>{stacks.length?stacks.join(' · '):inventory?'Project files':'Working files'}</strong>
     <button type="button" disabled={disabled||(!inventory&&!error)} onClick={()=>{
       setInventory(undefined);setError('');setLimit(100);setRefresh(n=>n+1);
     }}>Refresh files</button>
   </div>
   {error&&<p role="alert">{error}</p>}
   {!inventory&&!error&&<div className="context-progress"><span role="status">Reading local file names…</span>
     <button type="button" onClick={()=>{cancelLookup.current();setError('File lookup cancelled. Refresh to try again.');}}>Cancel file lookup</button></div>}
   {inventory&&<>
     {packages.some(p=>p.root!=='.')&&<label>Package folder
       <select value={current?.root??''} onChange={e=>{setScope(e.target.value);setLimit(100);}}>
         <option value="">Entire workspace</option>
         {packages.filter(p=>p.root!=='.').map(p=><option key={p.root} value={p.root}>{p.root} · {p.stacks.join(', ')}</option>)}
       </select>
     </label>}
     <p className="summary-caption">{repo.discussionOnly?'Read only. Open a smaller folder to edit.':
       repo.empty?'Describe your app in Chat.':
       !repo.checks.length?'Auto repairs need a Node, Python or Go test.':
       'Choose files to share in Context.'}</p>
     <label htmlFor="workspace-file-search"><span className="sr-only">Find a file</span><input id="workspace-file-search" type="search" value={query}
       onChange={e=>{setQuery(e.target.value);setLimit(100);}} placeholder="Find a file or path"/></label>
     <p className="summary-caption" role="status">{matches.length} {matches.length===1?'file':'files'} · {available} {available===1?'check':'checks'} · {inventory.omitted} excluded</p>
     <div className="workspace-file-list" role="region" aria-label="Local project files" tabIndex={0}>
       {matches.slice(0,limit).map(path=><button className="summary-file" type="button" disabled={disabled} key={path} title={path} onClick={()=>onOpen(path)}>
         <svg width="15" height="15" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="M5 3h9l5 5v13H5zM14 3v5h5M8 13h8M8 17h5"/></svg>
         <span>{path}</span>{checks.has(path)&&<small>Check</small>}{approved.has(path)&&<small>Approved</small>}
       </button>)}
     </div>
     {matches.length>limit&&<button type="button" onClick={()=>setLimit(value=>value+100)}>Load more files</button>}
     {!matches.length&&<p>No matching files. Check the folder, search or exclusions in Context.</p>}
   </>}
 </>;
}
