import React, {useState} from 'react';
import type {Recent} from './types';

export function ProjectNavigation({items,current,disabled,onOpen}:{items:Recent[];current?:string;disabled:boolean;onOpen:(id:string)=>void}) {
  const [query,setQuery]=useState(''),[closed,setClosed]=useState<Record<string,boolean>>({});
  const groups=new Map<string,{name:string;items:Recent[]}>();
  for(const item of items){const key=item.projectKey||item.name||item.id;const group=groups.get(key)||{name:item.name||'Linked runs',items:[]};group.items.push(item);groups.set(key,group);}
  return <div className="project-navigation">
    <label className="sr-only" htmlFor="task-search">Find projects and tasks</label>
    <input id="task-search" type="search" placeholder="Find a task…" value={query} onChange={event=>setQuery(event.target.value)}/>
    {!items.length&&<p>Open a folder to start your first task.</p>}
    {[...groups].map(([key,group])=>{
      const visible=group.items.filter(item=>(group.name+' '+item.title).toLowerCase().includes(query.toLowerCase()));
      if(!visible.length)return null;
      return <section className="project-group" key={key}>
        <button className="project-group-heading" type="button" aria-expanded={Boolean(query)||!closed[key]} aria-controls={'project-'+key} title={group.name} onClick={()=>setClosed({...closed,[key]:!closed[key]})}>
          <span aria-hidden="true">{!query&&closed[key]?'›':'⌄'}</span><span>{group.name}</span><small>{group.items.length}</small>
        </button>
        <nav id={'project-'+key} aria-label={group.name+' tasks'} hidden={!query&&closed[key]}>{visible.map(item=><button type="button" key={item.id} title={item.title} disabled={disabled} aria-current={item.id===current?'page':undefined} onClick={()=>onOpen(item.id)}>
          <span className={'task-indicator '+(item.status||'idle')} aria-hidden="true"/><span className="task-name">{item.title}</span>
          {item.status&&<span className="sr-only">{item.status==='working'?'Working':item.status==='attention'?'Needs attention':item.status==='stopped'?'Stopped':'Reply ready'}</span>}
        </button>)}</nav>
      </section>;
    })}
    {items.length>0&&![...groups.values()].some(group=>group.items.some(item=>(group.name+' '+item.title).toLowerCase().includes(query.toLowerCase())))&&<p>No matching tasks. Try another name.</p>}
  </div>;
}
