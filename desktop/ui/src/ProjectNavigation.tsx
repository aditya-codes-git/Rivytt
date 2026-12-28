import {boardState,taskLabel} from './task-view';
import React,{useState} from 'react';
import type {Recent} from './types';
import {DisclosureChevron} from './DisclosureChevron';

type Props={items:Recent[];current?:string;disabled:boolean;onOpen:(id:string)=>void;search:string;pins:string[];onNew:()=>void;onProject:()=>void};
export function ProjectNavigation({items,current,disabled,onOpen,search,pins,onNew,onProject}:Props){
  const [closed,setClosed]=useState<Record<string,boolean>>({});
  const query=search.trim().toLowerCase();
  const expanded=(id:string)=>Boolean(query)||!closed[id];
  const toggle=(id:string)=>setClosed(old=>({...old,[id]:!old[id]}));
  const groups=new Map<string,Recent[]>(),sessions:Recent[]=[],pinned:Recent[]=[];
  for(const item of items){
    if(query&&![item.name,item.title].join(' ').toLowerCase().includes(query))continue;
    if(pins.includes(item.id))pinned.push(item);
    if(!item.projectPath){sessions.push(item);continue;}
    const key=item.projectKey||item.id;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key)!.push(item);
  }
  const row=(item:Recent)=><button className="session-row" type="button" key={item.id} title={item.title}
    aria-label={item.title+'. '+taskLabel(item)} disabled={disabled} aria-current={item.id===current?'page':undefined} onClick={()=>onOpen(item.id)}>
    <span className="task-name">{item.title}</span>
    <span title={taskLabel(item)} className={'task-indicator '+boardState(item)} aria-hidden="true"/>
  </button>;
  const heading=(title:string,action:string,fn:()=>void)=><div className="rail-heading">
    <button type="button" aria-expanded={expanded(title)} onClick={()=>toggle(title)}>{title}<DisclosureChevron expanded={expanded(title)}/></button>
    <button type="button" className={title==='Sessions'?'new-task':'add-project'} title={action} aria-label={action} disabled={disabled} onClick={fn}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="1.2"/></svg>
    </button>
  </div>;
  return <div className="project-navigation">
    {pinned.length>0&&<details className="rail-group" open><summary>Pinned</summary>{pinned.map(row)}</details>}
    {heading('Sessions','New task',onNew)}
    {expanded('Sessions')&&sessions.length>0&&<section className="project-group"><nav aria-label="Sessions">{sessions.map(row)}</nav></section>}
    {heading('Projects','Choose project',onProject)}
    {expanded('Projects')&&Array.from(groups,([key,group])=>{
      const {name,projectPath}=group[0];
      const duplicate=Array.from(groups.values()).some(g=>g!==group&&g[0].name===name);
      return <section key={key} className="project-group">
        <button className="project-group-heading" type="button" aria-expanded={expanded(key)} aria-controls={'project-'+key}
          title={projectPath} onClick={()=>toggle(key)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 7q0-2 2-2h5l2 2h7q2 0 2 2v9q0 2-2 2H5q-2 0-2-2Z"/>
          </svg>
          <span className="project-name">{name}{duplicate&&<small className="project-location">{projectPath?.split(/[\\/]/).slice(-3,-1).join('/')}</small>}</span>
          <DisclosureChevron expanded={expanded(key)}/>
        </button>
        <nav id={'project-'+key} aria-label={name+' tasks'} hidden={!expanded(key)}>{group.map(row)}</nav>
      </section>;
    })}
    {query&&!groups.size&&!sessions.length&&<p>No matching tasks</p>}
  </div>;
}
