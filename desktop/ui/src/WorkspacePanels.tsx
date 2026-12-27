import {ProjectFiles} from './ProjectFiles';
import React,{useState} from 'react';
import type {Conversation,Profile,Recent,Repository,Run} from './types';
import {runTitle} from './run-state';
import {plannedFiles,latestChecks,boardColumns,boardState,taskLabel} from './task-view';

function Glyph({kind}:{kind:'file'|'check'|'folder'|'activity'}){return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={kind==='check'?'m5 12 4 4L19 6':kind==='folder'?'M3 6h7l2 2h9v12H3V6Z':kind==='activity'?'M3 12h4l3-7 4 14 3-7h4':'M6 3h8l4 4v14H6V3Zm8 0v5h4'}/></svg>;}

type SummaryProps={conversation:Conversation|null;run:Run|null;repo:Repository|null;profile?:Profile;status:string;onContext:()=>void;onFiles:()=>void;onChanges:()=>void;onChecks:()=>void;onActivity:()=>void;onPlan:()=>void};
export function TaskSummary({conversation,run,repo,profile,status,...actions}:SummaryProps){
 const files=plannedFiles(conversation),checks=latestChecks(run),sources=[...new Set(conversation?.context&&profile&&conversation.context.recipient.id===profile.id?conversation.context.ranges.map(range=>range.path):[])];
 if(!conversation)return <section className="task-summary"><h2>Your workspace</h2><p>Open a project and start a task. Its source, progress and review evidence will appear here.</p></section>;
 const tasks=conversation.leadResume?.tasks;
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
  <section><h3>Integration</h3><p className="summary-caption">{conversation.plan?.plan?'Combined checks passed. Review both the changes and the evidence before delivery.':conversation.busy?'Waiting for independent checks.':'Review the goal and send again. Verified work will be rechecked locally.'}</p>
  {conversation.plan?.plan&&<button type="button" onClick={actions.onChanges}>Review changes</button>}</section>
 </section>;
 return <section className="task-summary">
  <h2>{conversation.title}</h2><span className={'summary-status '+(run?.git?.published?'verified':'')} role="status">{status}</span>
  <dl className="summary-metadata"><div><dt>Provider</dt><dd>{profile?<><img src={'./providers/'+(profile.provider==='antigravity'?'google':'openai')+'.svg'} alt=""/>{profile.provider==='antigravity'?'Antigravity':'Codex'}</>:'Choose an account'}</dd></div><div><dt>Account</dt><dd>{profile?.name||'Not selected'}</dd></div><div><dt>Workspace</dt><dd>{run?(conversation.folderMode?'Private folder snapshot':'Private Git worktree'):'No execution started'}</dd></div>{repo?.branch&&<div><dt>Branch</dt><dd title={repo.branch}>{repo.branch}</dd></div>}{conversation.turn&&conversation.turn.accountName!==profile?.name&&<div><dt>Last response</dt><dd>{conversation.turn.accountName}</dd></div>}</dl>
  <section><div className="panel-section-heading"><h3>Files</h3><button type="button" onClick={actions.onFiles}>View all</button></div>
   {files.length?<><p className="summary-caption">{run?.git?.published?'Published private result':'Planned changes; inspect the exact review before delivery.'}</p>{files.slice(0,5).map(file=><button className="summary-file" key={file.path} type="button" onClick={actions.onChanges}><Glyph kind="file"/><span title={file.path}>{file.path}</span><small>{file.kind}</small></button>)}</>:sources.length?sources.slice(0,5).map(path=><button className="summary-file" key={path} type="button" onClick={actions.onContext}><Glyph kind="file"/><span title={path}>{path}</span><small>Approved</small></button>):<p className="summary-caption">No files shared with this task.</p>}
   <button type="button" className="text-action" onClick={actions.onContext}>Review project context</button>
  </section>
  <section><div className="panel-section-heading"><h3>Checks</h3><button type="button" onClick={actions.onChecks}>View checks</button></div>{checks.length?checks.slice(0,5).map(check=><div className="summary-check" key={check.task+':'+check.id}><span className={check.status==='passed'?'verified':'check-other'}><Glyph kind={check.status==='passed'?'check':'activity'}/></span><span>{check.id}</span><small>{check.status}</small></div>):<p className="summary-caption">No current independent check results recorded.</p>}</section>
  <section className="summary-actions"><button type="button" onClick={actions.onActivity}>Activity details</button>{conversation.plan&&<button type="button" onClick={actions.onPlan}>Inspect plan</button>}</section>
 </section>;
}

export function TaskFiles({conversation,repo,disabled,onContext,onOpen,onChanges,recipient}:{conversation:Conversation|null;repo:Repository|null;disabled:boolean;onContext:()=>void;onOpen:(path:string)=>void;onChanges:()=>void;recipient:string}){
 const planned=plannedFiles(conversation);
 return <section className="task-files"><h2>Files</h2><p>Browse file names locally. Reading a preview does not share it with an account.</p><button type="button" onClick={onContext} disabled={!conversation}>Manage approved context</button>{planned.length>0&&<section><h3>Planned changes <small>{planned.length}</small></h3>{planned.map(file=><button className="summary-file" type="button" key={file.path} onClick={onChanges}><Glyph kind="file"/><span>{file.path}</span><small>{file.kind}</small></button>)}</section>}{conversation&&repo&&<ProjectFiles key={JSON.stringify([conversation.id,conversation.contextExcluded])} {...{conversation,repo,disabled,onOpen,recipient}}/>}</section>;
}

export function TaskBrowser({ready,disabled,onPreview}:{ready:boolean;disabled:boolean;onPreview:()=>void}){return <section className="task-browser"><div className="browser-placeholder"><Glyph kind="folder"/><h2>Browser preview</h2><p>{ready?'Open the verified browser app in its isolated preview window.':'A preview becomes available after a supported browser app has been built, checked and published privately.'}</p>{ready&&<button type="button" className="primary" disabled={disabled} onClick={onPreview}>Open browser preview</button>}</div><p className="summary-caption">Preview does not apply files to your project. Existing preview isolation and network restrictions remain enforced.</p></section>;}

export function WorkSummary({run,onChanges,onChecks}:{run:Run;onChanges:()=>void;onChecks:()=>void}){const checks=latestChecks(run);return <div className="work-summary"><div className="work-rows">{run.tasks.map(task=><div className="work-row" key={task.id} data-state={task.state}><Glyph kind={task.state==='passed'?'check':'activity'}/><span>{run.graph.find(item=>item.id===task.id)?.goal||task.id}</span><small>{task.state}</small></div>)}</div><div className="work-result"><button type="button" onClick={onChanges}>Review changes</button><button type="button" onClick={onChecks}>{checks.length?`${checks.filter(check=>check.status==='passed').length} of ${checks.length} recorded checks passed`:'View checks'}</button><span>{runTitle(run)}</span></div></div>;}

export function TaskBoard({items,current,disabled,onOpen}:{items:Recent[];current?:string;disabled:boolean;onOpen:(id:string)=>void}){const [query,setQuery]=useState('');return <section className="task-board"><header><div><h2>Task board</h2><p>Conversation status across your projects. Open a task to inspect execution and review evidence.</p></div><label className="sr-only" htmlFor="board-search">Search task board</label><input id="board-search" type="search" placeholder="Search tasks…" value={query} onChange={event=>setQuery(event.target.value)}/></header><div className="board-columns">{boardColumns.map(column=>{const rows=items.filter(item=>boardState(item)===column.id&&(item.title+' '+item.name).toLowerCase().includes(query.toLowerCase()));return <section className="board-column" key={column.id} aria-label={column.title}><h3><span className={'task-indicator '+column.id}/>{column.title}<small>{rows.length}</small></h3>{rows.map(item=><button className="board-card" type="button" disabled={disabled} aria-current={current===item.id?'page':undefined} key={item.id} onClick={()=>onOpen(item.id)}><strong>{item.title}</strong><span>{item.name||'Linked run'}</span><small>{taskLabel(item)}</small></button>)}{!rows.length&&<p className="board-empty">No tasks</p>}</section>;})}</div></section>;}
