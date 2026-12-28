import React, { useEffect, useRef, useState } from 'react';
import type { Profile, ProviderCapabilities } from './types';
import { DisclosureChevron } from './DisclosureChevron';

export function AccountPicker({profiles,value,onChange,disabled,onManage,automatic,models=[],model='',effort='',onModel,onEffort}:{
  automatic?:boolean;profiles:Profile[];value:string;onChange:(id:string)=>void;disabled:boolean;onManage:()=>void;
  models?:ProviderCapabilities['models'];model?:string;effort?:string;onModel?:(id:string)=>void;onEffort?:(effort:string)=>void;
}) {
  const [open,setOpen]=useState(false),[query,setQuery]=useState('');
  const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),search=useRef<HTMLInputElement>(null);
  const selected=profiles.find(item=>item.id===value);
  const filtered=profiles.filter(item=>(item.name+' '+(item.provider==='antigravity'?'Google Antigravity':'ChatGPT Codex')).toLowerCase().includes(query.toLowerCase()));
  const matches=models.filter(item=>(item.name+' '+item.id).toLowerCase().includes(query.trim().toLowerCase()));
  const visibleModels=matches.length?models.filter(item=>item.id===model||matches.includes(item)):[];
  const modelName=models.find(item=>item.id===model)?.name;
  const label=modelName?[selected?.name,modelName,effort].filter(Boolean).join(' · '):selected?.name||(automatic?(value?'Pinned account unavailable':'Auto account'):'Choose AI account');
  const efforts=models.find(item=>item.id===model)?.efforts||[];
  useEffect(()=>{if(!open)return;setQuery('');search.current?.focus();const close=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))setOpen(false);};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close);},[open]);
  useEffect(()=>{if(disabled)setOpen(false);},[disabled]);
  const choose=(id:string)=>{onChange(id);setOpen(false);trigger.current?.focus();};
  return <div className="account-picker" ref={root} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node))setOpen(false);}} onKeyDown={event=>{
    if(open&&event.key==='Enter'&&event.target===search.current){
      event.preventDefault();
      if(query.trim()&&matches.length===1&&onModel){onModel(matches[0].id);setOpen(false);trigger.current?.focus();}
      else if(filtered[0])choose(filtered[0].id);
    }
    if(event.key==='Escape'){event.stopPropagation();setOpen(false);trigger.current?.focus();}
    if(open&&['ArrowDown','ArrowUp'].includes(event.key)&&!(event.target instanceof HTMLSelectElement)){
      const buttons=[...root.current!.querySelectorAll<HTMLButtonElement>('[role=option]')];if(!buttons.length)return;
      event.preventDefault();const index=buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next=index<0?(event.key==='ArrowDown'?0:buttons.length-1):(index+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;
      buttons[next].focus();
    }
  }}>
    <button ref={trigger} id="account" type="button" title={label} className="account-picker-trigger" aria-haspopup="dialog" aria-expanded={open} aria-controls={open?'account-picker-panel':undefined} disabled={disabled} onClick={()=>setOpen(!open)}>
      {selected&&<img src={'./providers/'+(selected.provider==='antigravity'?'google':'openai')+'.svg'} alt=""/>}<span>{label}</span><DisclosureChevron className="account-chevron" expanded={open}/>
    </button>
    {open&&<div className="account-picker-panel" id="account-picker-panel" role="dialog" aria-label="Account and model">
      {automatic&&<button type="button" onClick={()=>choose('')}>Use automatic selection</button>}
      <label className="sr-only" htmlFor="account-search">Search accounts and models</label><input ref={search} id="account-search" type="search" placeholder="Search accounts and models…" value={query} onChange={event=>setQuery(event.target.value)}/>
      <div className="account-picker-options" role={filtered.length?"listbox":"group"} aria-label="Connected accounts">{(['codex','antigravity'] as const).map(provider=>{
        const accounts=filtered.filter(item=>(item.provider||'codex')===provider);
        return accounts.length?<div role="group" aria-label={provider==='codex'?'ChatGPT through Codex':'Google through Antigravity'} key={provider}><h3 aria-hidden="true">{provider==='codex'?'ChatGPT · Codex':'Google · Antigravity'}</h3>{accounts.map(item=><button type="button" role="option" aria-selected={value===item.id} data-profile={item.id} key={item.id} onClick={()=>choose(item.id)}>
          <img src={'./providers/'+(provider==='antigravity'?'google':'openai')+'.svg'} alt=""/><span><strong>{item.name}</strong></span><span aria-hidden="true">{value===item.id?'✓':''}</span>
        </button>)}</div>:null;
      })}</div>
      {!!profiles.length&&!filtered.length&&!visibleModels.length&&<p>No matches</p>}
      {!!visibleModels.length&&<div className="model-options">
        <label htmlFor="provider-model">Model</label><select id="provider-model" value={model} onChange={event=>onModel?.(event.target.value)}>
          <option value="">Provider default</option>{visibleModels.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        {!!efforts.length&&<><label htmlFor="provider-effort">Effort</label><select id="provider-effort" value={effort} onChange={event=>onEffort?.(event.target.value)}>
          <option value="">Default</option>{efforts.map(item=><option key={item} value={item}>{item}</option>)}
        </select></>}
      </div>}
      <footer><button type="button" onClick={()=>{setOpen(false);onManage();}}>{profiles.length?'Manage accounts':'Connect an account'}</button></footer>
    </div>}
  </div>;
}
