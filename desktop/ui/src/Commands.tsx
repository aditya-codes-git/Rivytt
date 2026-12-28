import React,{useState} from 'react';
import {boardState,taskLabel} from './task-view';
import type {Recent} from './types';

type Props={items:Recent[];pins:string[];onPin:(id:string)=>void;onTask:(id:string)=>void;actions:Record<string,()=>void>;files?:{path:string;open:()=>void}[];onBlocker?:(id:string)=>void;busy:boolean};
export function Commands({items,pins,onPin,onTask,onBlocker,actions,files=[],busy}:Props){
 const [query,setQuery]=useState(''),[attention,setAttention]=useState(false);
 const match=(text:string)=>text.toLowerCase().includes(query.trim().toLowerCase());
 const options=attention?[]:Object.keys(actions).filter(match);
 const tasks=items.filter(item=>(!attention||boardState(item)==='attention')&&match([item.title,item.name,item.projectPath,item.blocker].join(' ')))
   .sort((a,b)=>Number(pins.includes(b.id))-Number(pins.includes(a.id)));
 const matches=query.trim()&&!attention?files.filter(file=>match(file.path)).slice(0,12):[];
 return <section className="commands" onKeyDown={e=>{
   if((e.key==='Enter'||e.key===' ')&&e.target instanceof HTMLButtonElement){
     e.preventDefault();
     if(!e.target.disabled)e.target.click();
     return;
   }
   if(!['ArrowDown','ArrowUp'].includes(e.key))return;
   const targets=[...e.currentTarget.querySelectorAll<HTMLElement>('input, button:enabled:not(.pin)')];
   const next=targets.indexOf(document.activeElement as HTMLElement)+(e.key==='ArrowDown'?1:-1);
   e.preventDefault();targets[(next+targets.length)%targets.length]?.focus();
 }}>
 <input type="search" data-dialog-focus aria-label="Search commands and tasks" value={query} placeholder="Search commands, tasks, projects or files" onChange={e=>setQuery(e.target.value)}
  onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();if(options.length)actions[options[0]]();else if(!busy&&tasks.length)(attention&&onBlocker?onBlocker:onTask)(tasks[0].id);else if(!busy&&matches.length)matches[0].open();}}}/>
 <button aria-pressed={attention} onClick={()=>setAttention(!attention)}>Needs you · {items.filter(t=>boardState(t)==='attention').length}</button>
 {options.map(label=><button key={label} onClick={actions[label]}>{label}</button>)}
 {!tasks.length&&!options.length&&!matches.length&&<p>No matches</p>}
 {tasks.map(t=><div key={t.id}>
   <button disabled={busy} onClick={()=>(attention&&onBlocker?onBlocker:onTask)(t.id)}><strong>{t.title}</strong><small>{t.name} · {taskLabel(t)}</small></button>
   <button className="pin" aria-label={(pins.includes(t.id)?'Unpin ':'Pin ')+t.title} aria-pressed={pins.includes(t.id)} onClick={()=>onPin(t.id)}>{pins.includes(t.id)?'Unpin':'Pin'}</button>
 </div>)}
 {matches.map(file=><button type="button" key={file.path} disabled={busy} onClick={file.open}><strong>{file.path}</strong><small>Current project file</small></button>)}
 </section>;
}
