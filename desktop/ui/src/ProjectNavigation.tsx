import {boardState,taskLabel} from './task-view';
import React,{useState} from 'react';
import type {Recent,SavedProject} from './types';
import {DisclosureChevron} from './DisclosureChevron';

type Props={items:Recent[];projects:SavedProject[];current?:string;disabled:boolean;onOpen:(id:string)=>void;search:string;pins:string[];onNew:()=>void;onProject:()=>void;onProjectChat:(key:string)=>void;onDelete:(scope:'chat'|'project',id:string)=>void};
export function ProjectNavigation({items,projects,current,disabled,onOpen,search,pins,onNew,onProject,onProjectChat,onDelete}:Props){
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
  const visibleProjects=projects.filter(project=>groups.has(project.key)||!query||project.name.toLowerCase().includes(query));
  const remove=(scope:'chat'|'project',id:string,name:string)=><button className="rail-delete" type="button" disabled={disabled}
    aria-label={`Delete ${scope} ${name}`} title={`Delete ${scope}`} onClick={()=>onDelete(scope,id)}>
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 3v7m4-7v7"/>
    </svg>
  </button>;
  const row=(item:Recent)=><div className="rail-deletable" key={item.id}><button className="session-row" type="button" title={item.title}
    aria-label={item.title+'. '+taskLabel(item)} disabled={disabled} aria-current={item.id===current?'page':undefined} onClick={()=>onOpen(item.id)}>
    <span className="task-name">{item.title}</span>
    <span title={taskLabel(item)} className={'task-indicator '+boardState(item)} aria-hidden="true"/>
  </button>{remove('chat',item.id,item.title)}</div>;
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
    {expanded('Projects')&&visibleProjects.map(({key,name,path:projectPath})=>{
      const group=groups.get(key)||[];
      const duplicate=visibleProjects.some(other=>other.key!==key&&other.name===name);
      return <section key={key} className="project-group">
        <div className="rail-deletable">
        <button className="project-group-heading" type="button" aria-expanded={expanded(key)} aria-controls={'project-'+key}
          title={projectPath} onClick={()=>toggle(key)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 7q0-2 2-2h5l2 2h7q2 0 2 2v9q0 2-2 2H5q-2 0-2-2Z"/>
          </svg>
          <span className="project-name">{name}{duplicate&&<small className="project-location">{projectPath?.split(/[\\/]/).slice(-3,-1).join('/')}</small>}</span>
          <DisclosureChevron expanded={expanded(key)}/>
        </button>
        {remove('project',key,name)}
        </div>
        <nav id={'project-'+key} aria-label={name+' tasks'} hidden={!expanded(key)}>
          {group.length?group.map(row):!query&&<button className="project-new-chat" type="button" disabled={disabled} onClick={()=>onProjectChat(key)}>New chat</button>}
        </nav>
      </section>;
    })}
    {query&&!visibleProjects.length&&!sessions.length&&<p>No matching tasks</p>}
  </div>;
}
