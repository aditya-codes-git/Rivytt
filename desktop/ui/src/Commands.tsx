import React,{useEffect,useRef,useState} from 'react';
import {boardState,taskLabel} from './task-view';
import type {Recent} from './types';

type Props={items:Recent[];pins:string[];onPin:(id:string)=>void;onTask:(id:string)=>void;actions:Record<string,()=>void>;busy:boolean};
export function Commands({items,pins,onPin,onTask,actions,busy}:Props){
 const [query,setQuery]=useState(''),[attention,setAttention]=useState(false);
 const search=useRef<HTMLInputElement>(null);
 useEffect(()=>{search.current?.focus();},[]);
 const match=(text:string)=>text.toLowerCase().includes(query.trim().toLowerCase());
 const options=attention?[]:Object.keys(actions).filter(match);
 const tasks=items.filter(item=>(!attention||boardState(item)==='attention')&&match([item.title,item.name].join(' ')))
   .sort((a,b)=>Number(pins.includes(b.id))-Number(pins.includes(a.id)));
 return <section className="commands" onKeyDown={e=>{
   if(!['ArrowDown','ArrowUp'].includes(e.key))return;
   const targets=[...e.currentTarget.querySelectorAll<HTMLElement>('input, button:enabled:not(.pin)')];
   const next=targets.indexOf(document.activeElement as HTMLElement)+(e.key==='ArrowDown'?1:-1);
   e.preventDefault();targets[(next+targets.length)%targets.length]?.focus();
 }}>
 <input type="search" ref={search} aria-label="Search commands and tasks" value={query} placeholder="Search commands, tasks or projects" onChange={e=>setQuery(e.target.value)}
  onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){if(options.length)actions[options[0]]();else if(!busy&&tasks.length)onTask(tasks[0].id);}}}/>
 <button aria-pressed={attention} onClick={()=>setAttention(!attention)}>Needs you · {items.filter(t=>boardState(t)==='attention').length}</button>
 {options.map(label=><button key={label} onClick={actions[label]}>{label}</button>)}
 {!tasks.length&&!options.length&&<p>No matches</p>}
 {tasks.map(t=><div key={t.id}>
   <button disabled={busy} onClick={()=>onTask(t.id)}><strong>{t.title}</strong><small>{t.name} · {taskLabel(t)}</small></button>
   <button className="pin" aria-label={(pins.includes(t.id)?'Unpin ':'Pin ')+t.title} aria-pressed={pins.includes(t.id)} onClick={()=>onPin(t.id)}>{pins.includes(t.id)?'Unpin':'Pin'}</button>
 </div>)}
 </section>;
}
