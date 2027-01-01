import {ProjectFiles} from './ProjectFiles';
import './workspace-detail.css';
import React,{useEffect,useState} from 'react';
import type {Conversation,Profile,Recent,Repository,Run} from './types';
import {runTitle} from './run-state';
import {plannedFiles,latestChecks,boardColumns,boardState,taskLabel} from './task-view';

function Glyph({kind}:{kind:'file'|'check'|'folder'|'activity'}){return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={kind==='check'?'m5 12 4 4L19 6':kind==='folder'?'M3 6h7l2 2h9v12H3V6Z':kind==='activity'?'M3 12h4l3-7 4 14 3-7h4':'M6 3h8l4 4v14H6V3Zm8 0v5h4'}/></svg>;}

type SummaryProps={conversation:Conversation|null;run:Run|null;repo:Repository|null;profile?:Profile;status:string;onContext:()=>void;onFiles:()=>void;onChanges:()=>void;onChecks:()=>void;onActivity:()=>void;onPlan:()=>void};
export function TaskSummary({conversation,run,repo,profile,status,...actions}:SummaryProps){
 const files=plannedFiles(conversation),checks=latestChecks(run),sources=[...new Set(conversation?.context&&profile&&conversation.context.recipient.id===profile.id?conversation.context.ranges.map(range=>range.path):[])];
 if(!conversation)return <section className="task-summary"><h2>Your workspace</h2><p>Open a project to see task details.</p></section>;
 const tasks=conversation.leadResume?.tasks;
 const handoff=conversation.messages.findLast(message=>message.handoff)?.handoff;
 if(tasks&&!run)return <section className="task-summary">
  <h2>{conversation.title}</h2>
  <span className="summary-status" role="status">{conversation.leadResume?.verified}/{tasks.length} tasks verified</span>
  <section aria-label="Auto assignments">
    <h3>Private assignments</h3>
    {tasks.map(task=><div key={task.path}>
      <div className="summary-check"><span className={task.verified?'verified':'check-other'}><Glyph kind={task.verified?'check':'activity'}/></span>
       <span>{task.path}</span><small>{task.verified?'Verified':conversation.busy?'Pending':'Paused'}</small></div>
      <p className="summary-caption">{task.name} · {task.check}{task.after.length?' · Requires '+task.after.join(', '):''}</p>
    </div>)}
  </section>
  <section><h3>Integration</h3><p className="summary-caption">{conversation.plan?.plan?'Checks passed. Review the changes before delivery.':conversation.busy?'Waiting for independent checks.':'Resend the goal to recheck verified work.'}</p>
  {conversation.plan?.plan&&<button type="button" onClick={actions.onChanges}>Review changes</button>}</section>
 </section>;
 return <section className="task-summary">
  <h2>{conversation.title}</h2><span className={'summary-status '+(run?.git?.published?'verified':'')} role="status">{status}</span>
  {handoff&&<section aria-label="Latest handoff">
    <h3>Latest handoff</h3>
    <p>{handoff.recipient} received {handoff.turns} earlier user {handoff.turns===1?'message':'messages'} ({handoff.bytes} bytes).</p>
    <p className="summary-caption">Project snapshot {handoff.revision}</p>
    <details><summary>Shared requirements</summary>
      <ul>{handoff.messages?.map(id=>{const message=conversation.messages.find(item=>item.id===id);return message&&<li key={id}>{message.text}</li>;})}</ul>
      {handoff.sources?.length?<p>Project sources shared · {handoff.sources.join(', ')}</p>:null}
    </details>
  </section>}
  <dl className="summary-metadata"><div><dt>Provider</dt><dd>{profile?<><img src={'./providers/'+(profile.provider==='antigravity'?'google':'openai')+'.svg'} alt=""/>{profile.provider==='antigravity'?'Antigravity':'Codex'}</>:'Choose an account'}</dd></div><div><dt>Account</dt><dd>{profile?.name||'Not selected'}</dd></div><div><dt>Workspace</dt><dd>{run?(conversation.folderMode?'Private folder snapshot':'Private Git worktree'):'Not started'}</dd></div>{repo?.branch&&<div><dt>Branch</dt><dd title={repo.branch}>{repo.branch}</dd></div>}{conversation.turn&&conversation.turn.accountName!==profile?.name&&<div><dt>Last response</dt><dd>{conversation.turn.accountName}</dd></div>}</dl>
  <section><div className="panel-section-heading"><h3>Files</h3><button type="button" onClick={actions.onFiles}>View all</button></div>
   {files.length?<><p className="summary-caption">{run?.git?.published?'Published private result':'Planned changes'}</p>{files.slice(0,5).map(file=><button className="summary-file" key={file.path} type="button" onClick={actions.onChanges}><Glyph kind="file"/><span title={file.path}>{file.path}</span><small>{file.kind}</small></button>)}</>:sources.length?sources.slice(0,5).map(path=><button className="summary-file" key={path} type="button" onClick={actions.onContext}><Glyph kind="file"/><span title={path}>{path}</span><small>Approved</small></button>):<p className="summary-caption">No files shared.</p>}
   <button type="button" className="text-action" onClick={actions.onContext}>Review project context</button>
  </section>
  <section><div className="panel-section-heading"><h3>Checks</h3><button type="button" onClick={actions.onChecks}>View checks</button></div>{checks.length?checks.slice(0,5).map(check=><div className="summary-check" key={check.task+':'+check.id}><span className={check.status==='passed'?'verified':'check-other'}><Glyph kind={check.status==='passed'?'check':'activity'}/></span><span>{check.id}</span><small>{check.status}</small></div>):<p className="summary-caption">No checks recorded.</p>}</section>
  <section className="summary-actions"><button type="button" onClick={actions.onActivity}>Activity details</button>{conversation.plan&&<button type="button" onClick={actions.onPlan}>Inspect plan</button>}</section>
 </section>;
}

export function TaskFiles({conversation,repo,disabled,onContext,onOpen,onChanges,recipient}:{conversation:Conversation|null;repo:Repository|null;disabled:boolean;onContext:()=>void;onOpen:(path:string)=>void;onChanges:()=>void;recipient:string}){
 const planned=plannedFiles(conversation);
 return <section className="task-files"><div className="panel-section-heading"><h2>Files</h2><button type="button" onClick={onContext} disabled={!conversation}>Manage approved context</button></div><p>Local previews stay on this computer.</p>{planned.length>0&&<section><h3>Planned changes <small>{planned.length}</small></h3>{planned.map(file=><button className="summary-file" type="button" key={file.path} onClick={onChanges}><Glyph kind="file"/><span>{file.path}</span><small>{file.kind}</small></button>)}</section>}{conversation&&repo&&<ProjectFiles key={JSON.stringify([conversation.id,conversation.contextExcluded])} {...{conversation,repo,disabled,onOpen,recipient}}/>}</section>;
}

export function TaskBrowser({ready,disabled,onPreview}:{ready:boolean;disabled:boolean;onPreview:()=>void}){
 return <section className="task-browser">
   <h2>Browser preview</h2>
   {ready?<><p>View the private result without applying files.</p>
      <button type="button" className="primary" disabled={disabled} onClick={onPreview}>Open browser preview</button></>:
      <p>Available after a browser app passes checks and is published privately.</p>}
 </section>;
}

export function WorkSummary({run,onChanges,onChecks}:{run:Run;onChanges:()=>void;onChecks:()=>void}){const checks=latestChecks(run);return <div className="work-summary"><div className="work-rows">{run.tasks.map(task=><div className="work-row" key={task.id} data-state={task.state}><Glyph kind={task.state==='passed'?'check':'activity'}/><span>{run.graph.find(item=>item.id===task.id)?.goal||task.id}</span><small>{task.state}</small></div>)}</div><div className="work-result"><button type="button" onClick={onChanges}>Review changes</button><button type="button" onClick={onChecks}>{checks.length?`${checks.filter(check=>check.status==='passed').length} of ${checks.length} recorded checks passed`:'View checks'}</button><span>{runTitle(run)}</span></div></div>;}

function LastUpdated({at,now}:{at?:number;now:number}){
 if(!at||!Number.isFinite(at))return null;
 const date=new Date(at);
 if(Number.isNaN(date.getTime()))return null;
 const minutes=Math.floor((now-at)/60000);
 const label=minutes<1?'Now':minutes<60?minutes+'m ago':minutes<1440?
   Math.floor(minutes/60)+'h ago':minutes<10080?Math.floor(minutes/1440)+'d ago':
   date.toLocaleDateString(undefined,{month:'short',day:'numeric'});
 return <time dateTime={date.toISOString()} title={date.toLocaleString()}>{label}</time>;
}

type BoardProps={items:Recent[];current?:string;disabled:boolean;onOpen:(id:string)=>void};
export function TaskBoard({items,current,disabled,onOpen}:BoardProps){
 const [query,setQuery]=useState('');
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{
   const refresh=window.setInterval(()=>setNow(Date.now()),60000);
   return ()=>window.clearInterval(refresh);
 },[]);
 const term=query.trim().toLowerCase();
 const matches=items.filter(item=>[item.title,item.name,taskLabel(item)].join(' ').toLowerCase().includes(term));
 return <section className="task-board">
   <header>
     <h2>{items.length} {items.length===1?'task':'tasks'}</h2>
     <label className="board-filter">
       <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
         <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
       </svg>
       <input id="board-search" type="search" aria-label="Search task board" placeholder="Search board" value={query} onChange={event=>setQuery(event.target.value)}/>
     </label>
   </header>
   <div className="board-columns">
     {boardColumns.map(column=>{
       const rows=matches.filter(item=>boardState(item)===column.id);
       return <section className="board-column" key={column.id} data-column={column.id} aria-label={column.title}>
         <h3><span aria-hidden="true"/>{column.title}<small>{rows.length}</small></h3>
         {rows.map(item=><button className="board-card" type="button" disabled={disabled}
             aria-current={current===item.id?'page':undefined} key={item.id} onClick={()=>onOpen(item.id)}>
           <span className="board-session"><Glyph kind="file"/><strong>{item.title}</strong></span>
           <span className="board-origin" title={item.projectPath||item.name}>
             <Glyph kind={item.projectPath?'folder':'activity'}/>{item.name||'Linked run'}
           </span>
           <small><span>{taskLabel(item)}</span><LastUpdated at={item.updatedAt} now={now}/></small>
         </button>)}
         {!rows.length&&<p className="board-empty">{term?'No matches':'No tasks'}</p>}
       </section>;
     })}
   </div>
 </section>;
}
