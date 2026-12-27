import React, { useEffect, useRef, useState } from 'react';
import type { Profile } from './types';
import { DisclosureChevron } from './DisclosureChevron';

export function AccountPicker({profiles,value,onChange,disabled,onManage,automatic}:{automatic?:boolean;profiles:Profile[];value:string;onChange:(id:string)=>void;disabled:boolean;onManage:()=>void}) {
  const [open,setOpen]=useState(false),[query,setQuery]=useState('');
  const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),search=useRef<HTMLInputElement>(null);
  const selected=profiles.find(item=>item.id===value);
  const filtered=profiles.filter(item=>(item.name+' '+(item.provider==='antigravity'?'Google Antigravity':'ChatGPT Codex')).toLowerCase().includes(query.toLowerCase()));
  useEffect(()=>{if(!open)return;setQuery('');search.current?.focus();const close=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))setOpen(false);};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close);},[open]);
  useEffect(()=>{if(disabled)setOpen(false);},[disabled]);
  const choose=(id:string)=>{onChange(id);setOpen(false);trigger.current?.focus();};
  return <div className="account-picker" ref={root} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node))setOpen(false);}} onKeyDown={event=>{
    if(open&&event.key==='Enter'&&event.target===search.current){event.preventDefault();if(filtered[0])choose(filtered[0].id);}
    if(event.key==='Escape'){event.stopPropagation();setOpen(false);trigger.current?.focus();}
    if(open&&['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();const buttons=[...root.current!.querySelectorAll<HTMLButtonElement>('[role=option]')];if(!buttons.length)return;const index=buttons.indexOf(document.activeElement as HTMLButtonElement);buttons[(index+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus();}
  }}>
    <button ref={trigger} id="account" type="button" className="account-picker-trigger" aria-haspopup="dialog" aria-expanded={open} aria-controls={open?'account-picker-panel':undefined} disabled={disabled} onClick={()=>setOpen(!open)}>
      {selected&&<img src={'./providers/'+(selected.provider==='antigravity'?'google':'openai')+'.svg'} alt=""/>}<span>{selected?.name||(automatic?(value?'Pinned account unavailable':'Auto account'):'Choose AI account')}</span><DisclosureChevron className="account-chevron" expanded={open}/>
    </button>
    {open&&<div className="account-picker-panel" id="account-picker-panel" role="dialog" aria-label="Choose AI account">
      <header><strong>Plans & replies</strong><p>{automatic?'Pin a recipient or let Auto choose.':'Choose one account. Approved edits run locally.'}</p></header>
      {automatic&&<button type="button" onClick={()=>choose('')}>Use automatic selection</button>}
      <label className="sr-only" htmlFor="account-search">Find an account</label><input ref={search} id="account-search" type="search" placeholder="Find an account…" value={query} onChange={event=>setQuery(event.target.value)}/>
      <div className="account-picker-options" role={filtered.length?"listbox":"group"} aria-label="Connected accounts">{(['codex','antigravity'] as const).map(provider=>{
        const accounts=filtered.filter(item=>(item.provider||'codex')===provider);
        return accounts.length?<div role="group" aria-label={provider==='codex'?'ChatGPT through Codex':'Google through Antigravity'} key={provider}><h3 aria-hidden="true">{provider==='codex'?'ChatGPT · Codex':'Google · Antigravity'}</h3>{accounts.map(item=><button type="button" role="option" aria-selected={value===item.id} data-profile={item.id} key={item.id} onClick={()=>choose(item.id)}>
          <img src={'./providers/'+(provider==='antigravity'?'google':'openai')+'.svg'} alt=""/><span><strong>{item.name}</strong><small>{item.session==='rivytt'?'Separate Rivytt sign-in':provider==='antigravity'?'Current Google login':'Linked existing login'}</small></span><span aria-hidden="true">{value===item.id?'✓':''}</span>
        </button>)}</div>:null;
      })}</div>
      {!filtered.length&&<p>{profiles.length?'No matching accounts.':'Connect Google or ChatGPT to begin.'}</p>}
      <footer><button type="button" onClick={()=>{setOpen(false);onManage();}}>Manage accounts</button><span>No automatic account switching</span></footer>
    </div>}
  </div>;
}
