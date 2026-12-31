import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import type {Profile, ProviderCapabilities} from './types';
import './picker.css';

const provider = (account: Profile) => account.provider==='antigravity'?'Antigravity':'Codex';
const icon = (account: Profile) => <img src={'./providers/'+(account.provider==='antigravity'?'antigravity':'codex')+'.png'} alt=""/>;
const effortName = (id:string) => ({xhigh:'Extra high',minimal:'Minimal'} as Record<string,string>)[id]||id.charAt(0).toUpperCase()+id.slice(1)||'Default';
const stroke={width:15,height:15,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.7,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true} as const;
const check=<svg {...stroke}><path d="m5 12 4 4L19 6"/></svg>;
const effortOrder=['none','minimal','low','medium','high','xhigh','max'];

function EffortSlider({levels,effort,model,onChange}:{levels:string[];effort:string;model:string;onChange:(value:string)=>void}){
  const drag=useRef<number|null>(null);
  const track=useRef<HTMLDivElement>(null);
  const [position,setPosition]=useState<number|null>(null);
  const last=levels.length-1;
  const selected=Math.max(0,levels.indexOf(effort));
  const progress=last?(position??selected/last):0;
  const preview=position===null?effort:levels[Math.round(progress*last)];
  function point(event:React.PointerEvent<HTMLInputElement>){
    const rect=(track.current??event.currentTarget).getBoundingClientRect();
    return Math.max(0,Math.min(1,(event.clientX-rect.left)/Math.max(1,rect.width)));
  }
  function cancel(){drag.current=null;setPosition(null);}
  function cancelPointer(event:React.PointerEvent<HTMLInputElement>){
    if(drag.current===event.pointerId)cancel();
  }
  return <div id="effort-menu" role="group" aria-label="Reasoning effort">
    <div className="effort-heading">
      <div><strong>{effortName(preview)}</strong><span>{model}</span></div>
      <button type="button" aria-label="Reset effort" title="Reset effort" onClick={()=>onChange('')}>
        <svg {...stroke}><path d="M4 11a8 8 0 1 1 2 6m-2-11v5h5"/></svg>
      </button>
    </div>
    <div className="effort-slider" data-dragging={position!==null} style={{'--effort-position':`${progress*100}%`} as React.CSSProperties}>
      <div ref={track} className="effort-track" aria-hidden="true">
        <i className="effort-fill"/>
        {levels.map((level,index)=><i key={level} className="effort-step" style={{left:`${last?index/last*100:0}%`}}/>)}
        <i className="effort-thumb"/>
      </div>
      <input type="range" min={0} max={Math.max(1,last)} value={selected}
        aria-label={`Reasoning effort for ${model}`} aria-valuetext={effortName(preview)}
        onPointerDown={event=>{
          if(event.button!==0||!event.isPrimary)return;
          event.preventDefault();
          event.currentTarget.focus({preventScroll:true});
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current=event.pointerId;
          setPosition(point(event));
        }}
        onPointerMove={event=>{if(drag.current===event.pointerId)setPosition(point(event));}}
        onPointerUp={event=>{
          if(drag.current!==event.pointerId)return;
          const next=levels[Math.round(point(event)*last)];
          cancel();
          onChange(next);
        }}
        onPointerCancel={cancelPointer} onLostPointerCapture={cancelPointer}
        onChange={event=>{if(drag.current===null)onChange(levels[event.currentTarget.valueAsNumber]||levels[0]);}}
        onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();onChange(levels[selected]);}}}/>
    </div>
  </div>;
}

export function AccountPicker({profiles,value,onChange,disabled,onManage,models=[],model='',effort='',onModel,onEffort,connection,onRetry}:{
  profiles:Profile[];value:string;onChange:(id:string)=>void;disabled:boolean;onManage:()=>void;
  models?:ProviderCapabilities['models'];model?:string;effort?:string;onModel?:(id:string)=>void;onEffort?:(effort:string)=>void;
  onRetry?:()=>void;connection?:ProviderCapabilities|null;
}) {
  const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[submenu,setSubmenu]=useState(false);
  const [accountsOpen,setAccountsOpen]=useState(false);
  const accountButton=useRef<HTMLButtonElement>(null);
  const trigger=useRef<HTMLButtonElement>(null),search=useRef<HTMLInputElement>(null);
  const panel=useRef<HTMLDivElement>(null),effortButton=useRef<HTMLButtonElement>(null);
  const selected=profiles.find(item=>item.id===value);
  const peers=selected?profiles.filter(item=>provider(item)===provider(selected)):[];
  const term=query.trim().toLowerCase();
  const matches=models.filter(item=>(item.name+' '+item.id).toLowerCase().includes(term));
  const current=models.find(item=>item.id===model);
  // Antigravity leaves the worker model unpinned until the user picks a model or effort.
  const effortModel=current||(!model&&selected?.provider==='antigravity'?models.find(item=>item.efforts.length):undefined);
  const levels=[...(effortModel?.efforts||[])].sort((a,b)=>effortOrder.indexOf(a)-effortOrder.indexOf(b));
  const shownEffort=effort||(selected?.provider==='antigravity'?effortModel?.efforts[0]||'':'');
  function chooseEffort(next:string){
    if(!effortModel)return;
    if(!current&&next)onModel?.(effortModel.id);
    onEffort?.(next);
  }
  const title=selected?[provider(selected),selected.name,current?.name,effort].filter(Boolean).join(' · '):value?'Account unavailable':'Choose agent';
  const label=current?.name||(selected?provider(selected):title);
  const dismiss=(focus=true)=>{
    setAccountsOpen(false);setSubmenu(false);setOpen(false);setQuery('');
    if(focus)trigger.current?.focus({preventScroll:true});
  };
  function chooseAccount(id:string){
    onChange(id);setQuery('');setAccountsOpen(false);accountButton.current?.focus();
  }
  function chooseModel(id:string){if(id!==model)onModel?.(id);dismiss();}

  // Use the top layer so the popup stays clear of clipped panes and resized sidebars.
  useLayoutEffect(()=>{
    const anchor=trigger.current,menu=panel.current;
    if(!open||!menu||!anchor)return;
    const position=()=>{
      const rect=anchor.getBoundingClientRect();
      if(!rect.width){dismiss(false);return;}
      const above=rect.top-54,below=innerHeight-rect.bottom-14;
      const up=above>=Math.min(350,below);
      // Effort text changes the button width. Keep the picker anchored to its fixed edge.
      const left=Math.max(8,Math.min(rect.left,innerWidth-menu.offsetWidth-8));
      menu.style.left=left+'px';
      menu.style.bottom=up?innerHeight-rect.top+6+'px':'auto';
      menu.style.top=up?'auto':rect.bottom+6+'px';
      menu.style.setProperty('--available',Math.max(80,up?above:below)+'px');
    };
    menu.showPopover();position();search.current?.focus({preventScroll:true});
    const observer=new ResizeObserver(position);
    observer.observe(anchor);observer.observe(menu);
    const outside=(event:Event)=>{
      if(event.target instanceof Node&&!menu.contains(event.target)&&!anchor.contains(event.target))dismiss(false);
    };
    document.addEventListener('pointerdown',outside);
    document.addEventListener('focusin',outside);
    window.addEventListener('resize',position);
    return ()=>{
      observer.disconnect();
      document.removeEventListener('pointerdown',outside);
      document.removeEventListener('focusin',outside);
      window.removeEventListener('resize',position);
      if(menu.matches(':popover-open'))menu.hidePopover();
    };
  },[open]);
  useEffect(()=>{
    function shortcut(e:KeyboardEvent){
      if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key.toLowerCase()==='m'&&!e.repeat&&
        trigger.current?.getClientRects().length&&!document.querySelector('dialog[open]')){
        e.preventDefault();trigger.current.click();
      }
    }
    window.addEventListener('keydown',shortcut);
    return ()=>window.removeEventListener('keydown',shortcut);
  },[]);
  useEffect(()=>{if(disabled)dismiss(false);},[disabled]);
  useLayoutEffect(()=>{
    if(submenu)panel.current?.querySelector<HTMLInputElement>('#effort-menu input')?.focus({preventScroll:true});
  },[submenu]);
  useLayoutEffect(()=>{
    if(accountsOpen)panel.current?.querySelector<HTMLButtonElement>('#agent-accounts [aria-pressed=true]')?.focus();
  },[accountsOpen]);
  function key(e:React.KeyboardEvent){
    if(!open||e.nativeEvent.isComposing)return;
    if(e.key==='Escape'){
      e.preventDefault();e.stopPropagation();
      if(accountsOpen){setAccountsOpen(false);accountButton.current?.focus();}
      else if(submenu){setSubmenu(false);effortButton.current?.focus();}else dismiss();
    }else if(e.key==='Enter'&&e.target===search.current){
      e.preventDefault();
      if(term&&matches.length===1)chooseModel(matches[0].id);
    }else if(e.key==='ArrowRight'&&e.target===effortButton.current){
      e.preventDefault();setSubmenu(true);
    }else if(!submenu&&(e.key==='ArrowDown'||e.key==='ArrowUp')){
      const selector=accountsOpen?'#agent-accounts button':'.picker-scroll button:not(.picker-providers button)';
      const buttons=Array.from(panel.current!.querySelectorAll<HTMLButtonElement>(selector));
      if(!buttons.length)return;
      e.preventDefault();
      const index=buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next=index<0?(e.key==='ArrowDown'?0:buttons.length-1):(index+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;
      buttons[next].focus();
    }
  }
  const manage=()=>{dismiss();onManage();};
  return <div className="account-picker" onKeyDown={key}>
    <button ref={trigger} id="account" type="button" title={title+' (Ctrl+Shift+M)'} aria-label={title}
      className="account-picker-trigger" aria-haspopup="dialog" aria-expanded={open} aria-keyshortcuts="Control+Shift+M"
      aria-controls={open?'account-picker-panel':undefined} disabled={disabled} onClick={()=>open?dismiss():setOpen(true)}>
      {selected?icon(selected):<svg {...stroke}><path d="M12 3v4M8 12v2m8-2v2M3 12H1m22 0h-2"/><rect x="3" y="7" width="18" height="13" rx="4"/></svg>}
      <span>{label}</span>{current&&shownEffort&&<small>{effortName(shownEffort)}</small>}
      {selected&&<span className="sr-only">{selected.name}</span>}
    </button>
    {open&&<div ref={panel} popover="manual" className="account-picker-panel" id="account-picker-panel" role="dialog" aria-label="Account and model">
      <div className="picker-scroll" onFocus={event=>{if(!effortButton.current?.contains(event.target))setSubmenu(false);}}>
        <label className="picker-search">
          <svg {...stroke}><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
          <input ref={search} id="account-search" type="search" aria-label="Search agents and models" placeholder="Search agents and models" value={query} onChange={e=>setQuery(e.target.value)}/>
        </label>
        <div className="picker-providers" role="group" aria-label="Agents">{(['codex','antigravity'] as const).map(kind=>{
          const account=selected&&(selected.provider||'codex')===kind?selected:profiles.find(item=>(item.provider||'codex')===kind);
          return <button key={kind} type="button" title={kind==='codex'?'Codex':'Antigravity'} aria-label={kind==='codex'?'Select Codex':'Select Antigravity'} aria-pressed={!!selected&&(selected.provider||'codex')===kind} disabled={!account} onClick={()=>{if(account){onChange(account.id);setQuery('');setAccountsOpen(false);}}}>
            <img src={'./providers/'+kind+'.png'} alt=""/>
          </button>;
        })}
          {selected&&<button ref={accountButton} type="button" className="picker-account-trigger" aria-label="Agent account"
            aria-expanded={accountsOpen} aria-controls={accountsOpen?'agent-accounts':undefined} title={selected.name}
            onClick={()=>setAccountsOpen(!accountsOpen)}>
            <span>{selected.name}</span><svg {...stroke}><path d="m6 9 6 6 6-6"/></svg>
          </button>}
          <button type="button" aria-label="Manage accounts" onClick={manage}><svg {...stroke}><path d="M4 7h16M4 17h16M9 4v6m6 4v6"/></svg></button>
        </div>
        {accountsOpen&&<div id="agent-accounts" role="group" aria-label="Connected accounts">
          {peers.map(item=><button key={item.id} type="button" aria-pressed={item.id===value} onClick={()=>chooseAccount(item.id)}>
            {icon(item)}<span>{item.name}</span>{item.id===value&&check}
          </button>)}
        </div>}
        {selected&&!models.length&&!term&&<div className="picker-catalog-state" role="status">
          <p>{connection?.reason||'Loading available models…'}</p>
          {connection&&<button type="button" onClick={onRetry}>Retry model discovery</button>}
        </div>}
        {!profiles.length&&<button type="button" onClick={manage}>Connect an account</button>}
        {value&&!selected&&!term&&<p role="status">Selected account unavailable. Choose an agent above.</p>}
        {term&&!matches.length&&<p role="status">No matching models</p>}
        {(matches.length>0||selected&&model&&!term)&&<div id="provider-model" role="group" aria-label="Models">
          <div className="picker-section-label">Models for {selected?.name}</div>
          {matches.map(item=><button type="button" data-model={item.id} key={item.id} title={item.name} aria-pressed={item.id===model}
            onClick={()=>chooseModel(item.id)}>
            <span>{item.name}</span>{model===item.id&&check}
          </button>)}
        </div>}
        {!term&&!!levels.length&&<div className="picker-rule"><button ref={effortButton} id="provider-effort" type="button" aria-expanded={submenu} aria-controls={submenu?'effort-menu':undefined} onClick={()=>{setAccountsOpen(false);setSubmenu(!submenu);}}>
          Effort<small>{current?effortName(shownEffort):'Choose effort'}</small><svg {...stroke}><path d="m9 6 6 6-6 6"/></svg>
        </button></div>}
        {!term&&selected&&model&&!current&&<p className="picker-capability" role="status">Selected model unavailable. Choose a listed model.</p>}
      </div>
      {submenu&&effortModel&&levels.length>0&&<EffortSlider key={effortModel.id} levels={levels} effort={shownEffort} model={effortModel.name} onChange={chooseEffort}/>}
    </div>}
  </div>;
}
