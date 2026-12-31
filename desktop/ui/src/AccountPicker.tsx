import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import type {Profile, ProviderCapabilities} from './types';
import './picker.css';

const provider = (account: Profile) => account.provider==='antigravity'?'Antigravity':'Codex';
const icon = (account: Profile) => <img src={'./providers/'+(account.provider==='antigravity'?'antigravity':'codex')+'.png'} alt=""/>;
const effortName = (id:string) => ({xhigh:'Extra high',minimal:'Minimal'} as Record<string,string>)[id]||id.charAt(0).toUpperCase()+id.slice(1)||'Default';
const stroke={width:15,height:15,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.7,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true} as const;
const check=<svg {...stroke}><path d="m5 12 4 4L19 6"/></svg>;

export function AccountPicker({profiles,value,onChange,disabled,onManage,automatic,models=[],model='',effort='',onModel,onEffort,connection,onRetry}:{
  automatic?:boolean;profiles:Profile[];value:string;onChange:(id:string)=>void;disabled:boolean;onManage:()=>void;
  models?:ProviderCapabilities['models'];model?:string;effort?:string;onModel?:(id:string)=>void;onEffort?:(effort:string)=>void;
  onRetry?:()=>void;connection?:ProviderCapabilities|null;
}) {
  const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[submenu,setSubmenu]=useState(false);
  const [inspection,setInspection]=useState<{profile?:string;model?:string}|null>(null);
  const trigger=useRef<HTMLButtonElement>(null),search=useRef<HTMLInputElement>(null);
  const panel=useRef<HTMLDivElement>(null),effortButton=useRef<HTMLButtonElement>(null);
  const selected=profiles.find(item=>item.id===value);
  const peers=selected?profiles.filter(item=>provider(item)===provider(selected)):[];
  const term=query.trim().toLowerCase();
  const accounts=profiles.filter(item=>(item.name+' '+provider(item)+' '+(item.provider==='antigravity'?'Google':'ChatGPT')).toLowerCase().includes(term));
  const matches=models.filter(item=>(item.name+' '+item.id).toLowerCase().includes(term));
  const current=models.find(item=>item.id===model);
  const detailProfile=profiles.find(item=>item.id===inspection?.profile)??selected;
  const detailModel=models.find(item=>item.id===inspection?.model)??(detailProfile===selected?current:undefined);
  const detailConnection=detailProfile===selected?connection:null;
  const automaticDetails=automatic&&inspection?.profile==='';
  const title=selected?[provider(selected),selected.name,current?.name,effort].filter(Boolean).join(' · '):value?'Account unavailable':automatic?'Auto account':'Choose agent';
  const label=current?.name||(selected?provider(selected):title);
  const dismiss=(focus=true)=>{
    setSubmenu(false);setOpen(false);setQuery('');setInspection(null);
    if(focus)trigger.current?.focus({preventScroll:true});
  };
  function chooseAccount(id:string){onChange(id);dismiss();}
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
      const left=Math.max(8,Math.min(rect.right-menu.offsetWidth+12,innerWidth-menu.offsetWidth-8));
      menu.style.left=left+'px';
      menu.style.bottom=up?innerHeight-rect.top+6+'px':'auto';
      menu.style.top=up?'auto':rect.bottom+6+'px';
      menu.style.setProperty('--available',Math.max(80,up?above:below)+'px');
      menu.dataset.flyout=left+menu.offsetWidth+210<innerWidth?'right':left>=210?'left':'inside';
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
    if(submenu)panel.current?.querySelector<HTMLButtonElement>('#effort-menu [aria-pressed=true]')?.focus({preventScroll:true});
  },[submenu]);
  function key(e:React.KeyboardEvent){
    if(!open||e.nativeEvent.isComposing)return;
    if(e.key==='Escape'||submenu&&e.key==='ArrowLeft'){
      e.preventDefault();e.stopPropagation();
      if(submenu){setSubmenu(false);effortButton.current?.focus();}else dismiss();
    }else if(e.key==='Enter'&&e.target===search.current){
      e.preventDefault();
      if(term&&matches.length===1&&!accounts.length)chooseModel(matches[0].id);
      else if(term&&accounts.length===1&&!matches.length)chooseAccount(accounts[0].id);
    }else if(e.key==='ArrowRight'&&e.target===effortButton.current){
      e.preventDefault();setSubmenu(true);
    }else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      const selector=submenu?'#effort-menu button':'.picker-scroll button:not(.picker-providers button)';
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
      {selected&&peers.length>1&&<b className="account-number" aria-hidden="true">{peers.indexOf(selected)+1}</b>}
      <span>{label}</span>{current&&effort&&<small>{effortName(effort)}</small>}
      {selected&&<span className="sr-only">{selected.name}</span>}
    </button>
    {open&&<div ref={panel} popover="manual" className="account-picker-panel" id="account-picker-panel" role="dialog" aria-label="Account and model">
      <div className="picker-scroll" onFocus={()=>setSubmenu(false)}>
        <label className="picker-search">
          <svg {...stroke}><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
          <input ref={search} id="account-search" type="search" aria-label="Search agents and models" placeholder="Search agents and models" value={query} onChange={e=>setQuery(e.target.value)}/>
        </label>
        <div className="picker-providers" role="group" aria-label="Agents">{(['codex','antigravity'] as const).map(kind=>{
          const account=profiles.find(item=>(item.provider||'codex')===kind);
          return <button key={kind} type="button" title={kind==='codex'?'Codex':'Antigravity'} aria-label={kind==='codex'?'Select Codex':'Select Antigravity'} aria-pressed={!!selected&&(selected.provider||'codex')===kind} disabled={!account} onClick={()=>{if(account){onChange(account.id);setQuery('');}}}>
            <img src={'./providers/'+kind+'.png'} alt=""/>
          </button>;
        })}<button type="button" aria-label="Manage accounts" onClick={manage}><svg {...stroke}><path d="M4 7h16M4 17h16M9 4v6m6 4v6"/></svg></button></div>
        {selected&&!models.length&&!term&&<div className="picker-catalog-state" role="status">
          <p>{connection?.reason||'Loading available models…'}</p>
          {connection&&<button type="button" onClick={onRetry}>Retry model discovery</button>}
        </div>}
        {automatic&&!term&&<button type="button" aria-pressed={!value} onFocus={()=>setInspection({profile:''})}
          onPointerEnter={()=>setInspection({profile:''})} onClick={()=>chooseAccount('')}>Use automatic selection{!value&&check}</button>}
        {!!accounts.length&&<div className="account-picker-options" role="listbox" aria-label="Connected accounts">{(['Codex','Antigravity'] as const).map(groupName=>{
          const group=accounts.filter(item=>provider(item)===groupName);
          if(!group.length)return null;
          return <div className="picker-account-group" role="group" aria-label={groupName} key={groupName}>
            <div className="picker-section-label" aria-hidden="true">{groupName==='Codex'?'ChatGPT · Codex':'Google · Antigravity'}</div>
            {group.map(item=>{
              const name=provider(item)+' · '+item.name;
              return <button type="button" key={item.id} title={name} aria-label={name} role="option" aria-selected={value===item.id} data-profile={item.id}
                onFocus={()=>setInspection({profile:item.id})} onPointerEnter={()=>setInspection({profile:item.id})} onClick={()=>chooseAccount(item.id)}>
                {icon(item)}
                <strong>{item.name}</strong>
                {value===item.id&&check}
              </button>;
            })}
          </div>;
        })}</div>}
        {!profiles.length&&<button type="button" onClick={manage}>Connect an account</button>}
        {value&&!selected&&!term&&<p role="status">Selected account unavailable. Choose another account.</p>}
        {!accounts.length&&!matches.length&&!!profiles.length&&<p role="status">No matches</p>}
        {(matches.length>0||selected&&model&&!term)&&<div id="provider-model" role="group" aria-label="Models">
          <div className="picker-section-label">Models for {selected?.name}</div>
          {!term&&<button type="button" aria-pressed={!model} onClick={()=>chooseModel('')}>Provider default{!model&&check}</button>}
          {matches.map(item=><button type="button" data-model={item.id} key={item.id} title={item.name} aria-pressed={item.id===model}
            onFocus={()=>setInspection({profile:value,model:item.id})} onPointerEnter={()=>setInspection({profile:value,model:item.id})} onClick={()=>chooseModel(item.id)}>
            <span>{item.name}</span>{model===item.id&&check}
          </button>)}
        </div>}
        {!term&&!!current?.efforts.length&&<div className="picker-rule"><button ref={effortButton} id="provider-effort" type="button" aria-expanded={submenu} aria-controls={submenu?'effort-menu':undefined} onClick={()=>setSubmenu(!submenu)}>
          Effort<small>{effortName(effort)}</small><svg {...stroke}><path d="m9 6 6 6-6 6"/></svg>
        </button></div>}
        {!term&&selected&&model&&!current&&<p className="picker-capability" role="status">Selected model unavailable. Choose a listed model or Provider default.</p>}
        {!term&&!!profiles.length&&<div className="picker-rule"><button type="button" onClick={manage}>Manage accounts</button></div>}
      </div>
      <div className="picker-details" aria-label="Selection details">
        {!automaticDetails&&detailProfile?<>
          <div className="picker-detail-heading">{icon(detailProfile)}<strong>{detailModel?.name||provider(detailProfile)}</strong></div>
          <p>{detailProfile.name}</p>
          <dl>
            <dt>Model</dt><dd>{detailModel?.name||'Provider default'}</dd>
            <dt>Output</dt><dd>{detailConnection?.transport==='codex-app-server'?'Live replies':
              detailProfile.provider==='antigravity'?'Buffered reply':'Depends on connection'}</dd>
            {detailModel?.efforts.length? <><dt>Reasoning effort</dt><dd>{detailModel.efforts.map(effortName).join(', ')}</dd></>:null}
          </dl>
          {detailConnection?.reason&&<p>{detailConnection.reason}</p>}
        </>:<>
          <strong>{automatic?'Auto routing':'Account and model'}</strong>
          <p>{automatic?'Rivytt picks from eligible connected accounts.':'Choose an account to see its available models.'}</p>
        </>}
      </div>
      {submenu&&current&&<div id="effort-menu" role="group" aria-label="Reasoning effort">
        {['',...current.efforts].map(id=><button key={id} type="button" data-effort={id} aria-pressed={effort===id} onClick={()=>{onEffort?.(id);dismiss();}}>
          {effortName(id)}{effort===id&&check}
        </button>)}
      </div>}
    </div>}
  </div>;
}
