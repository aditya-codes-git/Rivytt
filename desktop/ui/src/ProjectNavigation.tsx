import {boardState,taskLabel} from './task-view';
import React, {useState} from 'react';
import type {Recent} from './types';
import {DisclosureChevron} from './DisclosureChevron';

export function ProjectNavigation({items,current,disabled,onOpen,onBlocker,onSearch,resume,search,pins=[]}:{pins?:string[];items:Recent[];current?:string;disabled:boolean;onOpen:(id:string)=>void;search?:string;onBlocker?:(id:string)=>void;onSearch?:()=>void;resume?:Recent}) {
  const [localQuery,setQuery]=useState(''),[closed,setClosed]=useState<Record<string,boolean>>({}),query=search??localQuery;
  const groups=new Map<string,{name:string;path?:string;items:Recent[]}>();
  for(const item of items){const key=item.projectPath===''&&item.name==='Standalone'?'standalone':item.projectKey||item.name||item.id;const group=groups.get(key)||{name:item.name||'Linked runs',path:item.projectPath,items:[]};group.items.push(item);groups.set(key,group);}
  const pinned=items.filter(item=>pins.includes(item.id)&&[item.name,item.title].join(' ').toLowerCase().includes(query.toLowerCase()));
  const attention=items.filter(item=>boardState(item)==='attention'&&[item.name,item.title].join(' ').toLowerCase().includes(query.toLowerCase()));
  return <div className="project-navigation">
    {onSearch&&<button type="button" className="rail-search" onClick={onSearch}>Search workspace <kbd>Ctrl+P</kbd></button>}
    {!query&&resume&&<button type="button" className="rail-resume" disabled={disabled} title={resume.title} onClick={()=>onOpen(resume.id)}>Resume previous task</button>}
    {onBlocker&&attention.length>0&&<details className="rail-group" open><summary>Needs you <span>{attention.length}</span></summary>
      {attention.slice(0,8).map(item=><button key={item.id} type="button" title={item.title} disabled={disabled}
        aria-label={item.title+' · '+taskLabel(item)} onClick={()=>onBlocker(item.id)}>{item.title}<small>{taskLabel(item)}</small></button>)}
      {attention.length>8&&<button type="button" onClick={onSearch}>See all in search</button>}
    </details>}
    {pinned.length>0&&<details className="rail-group" open><summary>Pinned</summary>
      {pinned.slice(0,12).map(item=><button type="button" key={item.id} title={item.title} disabled={disabled}
        aria-current={item.id===current?'page':undefined} onClick={()=>onOpen(item.id)}>{item.title}</button>)}
    </details>}
    {search===undefined&&<><label className="sr-only" htmlFor="task-search">Find projects and tasks</label><input id="task-search" type="search" placeholder="Find a task…" value={query} onChange={event=>setQuery(event.target.value)}/></>}
    {!items.length&&<p className="empty-projects">No recent tasks</p>}
    {[...groups].map(([key,group])=>{
      const visible=group.items.filter(item=>(group.name+' '+item.title).toLowerCase().includes(query.toLowerCase()));
      if(!visible.length)return null;
      return <section className="project-group" key={key}>
        <button className="project-group-heading" type="button" aria-expanded={Boolean(query)||!closed[key]} aria-controls={'project-'+key} title={group.path||group.name} onClick={()=>setClosed(previous=>({...previous,[key]:!previous[key]}))}>
          <DisclosureChevron expanded={Boolean(query)||!closed[key]}/>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M3 6h7l2 2h9v12H3V6Z"/></svg><span className="project-name">{group.name}{group.path&&[...groups.values()].filter(item=>item.name===group.name).length>1&&<small className="project-location">{group.path.split(/[\\/]/).slice(-3,-1).join('/')}</small>}</span><small>{group.items.length}</small>
        </button>
        <nav id={'project-'+key} aria-label={group.name+' tasks'} hidden={!query&&closed[key]}>{visible.map(item=><button type="button" key={item.id} title={item.title} aria-label={item.status?item.title+'. '+taskLabel(item):item.title} disabled={disabled} aria-current={item.id===current?'page':undefined} onClick={()=>onOpen(item.id)}>
          <span className={'task-indicator '+(item.status||'idle')} aria-hidden="true"/><span className="task-name">{pins.includes(item.id)&&<span aria-label="Pinned">★ </span>}{item.title}</span>
        </button>)}</nav>
      </section>;
    })}
    {items.length>0&&![...groups.values()].some(group=>group.items.some(item=>(group.name+' '+item.title).toLowerCase().includes(query.toLowerCase())))&&<p>No matching tasks. Try another name.</p>}
  </div>;
}
