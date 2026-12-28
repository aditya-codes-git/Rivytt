import { useCallback, useEffect, useRef, useState } from 'react';
import type { GitHubWatch, SourceStatus } from './types';

import {GitHub} from './GitHub';
type Props = {issue?:number;watch?:GitHubWatch;route:(text:string,owner?:string,auto?:boolean)=>void; id?:string;disabled:boolean;onBusy:(busy:boolean)=>void;onChanged:()=>Promise<void> };
export function SourceControl({issue,watch,route,id,disabled,onBusy,onChanged}:Props) {
  const [status,setStatus]=useState<SourceStatus>(),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false),[refreshing,setRefreshing]=useState(false),[message,setMessage]=useState(''),[branch,setBranch]=useState('');
  const [remote,setRemote]=useState(''),[target,setTarget]=useState(''),[url,setUrl]=useState(''),[remoteName,setRemoteName]=useState('origin');
  const [preview,setPreview]=useState<{path:string;diff:string;truncated:boolean}>(),[count,setCount]=useState(100);
  const inFlight=useRef(false),alive=useRef(true);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;onBusy(false);};},[onBusy]);
  const refresh=useCallback(async(quiet=false)=>{
    if(!id||inFlight.current)return;
    inFlight.current=true;setRefreshing(true);onBusy(true);if(!quiet)setError('');
    try{const next=await window.rivyttDesktop.workspace({action:'source-control',id,command:'status'}) as SourceStatus;
      if(alive.current)setStatus(previous=>previous?.token===next.token?previous:next);
    }catch(error){if(alive.current&&!quiet)setError(String(error));}finally{inFlight.current=false;if(alive.current){setRefreshing(false);onBusy(false);}}
  },[id,onBusy]);
  useEffect(()=>{void refresh();},[refresh]);
  useEffect(()=>{const focus=()=>{if(!disabled)void refresh(true);};window.addEventListener('focus',focus);return()=>window.removeEventListener('focus',focus);},[refresh,disabled]);
  useEffect(()=>{if(status){setRemote(previous=>status.remotes.some(item=>item.name===previous)?previous:status.remotes[0]?.name||'');}},[status]);
  useEffect(()=>{setTarget(status?.branch||'');},[status?.branch]);
  async function execute(command:string,data:Record<string,unknown>={}) {
    if(!id||!status||busy||disabled)return;
    if(inFlight.current){setError('Source Control is refreshing. Retry when it finishes.');return;}
    inFlight.current=true;setBusy(true);onBusy(true);setError('');setNotice('');
    try{
      const result=await window.rivyttDesktop.workspace({action:'source-control',id,command,token:status.token,...data});
      if(!alive.current)return;
      if(command==='diff')setPreview(result as typeof preview);
      else{
        const next=result as SourceStatus;setStatus(next);setPreview(undefined);
        if(next.cancelled){setNotice('Action cancelled.');return;}
        if(command==='commit')setMessage('');if(command==='create-branch')setBranch('');
        await onChanged();
        if(alive.current)setNotice(next.backup?'Discard backup: '+next.backup:({commit:'Commit recorded locally.',push:'Push completed.',pull:'Fast-forward pull completed.',fetch:'Fetched remote refs.',init:'Repository initialized. Stage files for your first commit.'} as Record<string,string>)[command]||'Source Control refreshed.');
      }
    }catch(error){if(alive.current)setError((error instanceof Error?error.message:String(error)).replace(/^Error invoking remote method '[^']+': Error: /,''));}
    finally{inFlight.current=false;if(alive.current){setBusy(false);onBusy(false);}}
  }
  const locked=busy||refreshing||disabled;
  const staged=status?.files.filter(file=>![' ','?'].includes(file.index))||[];
  const changes=status?.files.filter(file=>file.untracked||file.worktree!==' ')||[];
  function group(title:string,files:SourceStatus['files'],isStaged:boolean){return <section className="source-group"><h3>{title}<span>{files.length}</span></h3>
    {files.slice(0,count).map(file=><div className={`source-file ${file.conflict?'source-conflict':''}`} key={file.path}>
      <button className="source-path" title={file.path} disabled={locked} onClick={()=>void execute('diff',{path:file.path,staged:isStaged})}>{file.path}<span aria-label={file.conflict?'Conflict':isStaged?'Staged':'Changed'}>{file.conflict?'!':isStaged?file.index:file.worktree==='?'?'U':file.worktree}</span></button>
      <div className="source-file-actions"><button disabled={locked} aria-label={`${isStaged?'Unstage':'Stage'} ${file.path}`} title={isStaged?'Unstage':'Stage'} onClick={()=>void execute(isStaged?'unstage':'stage',{path:file.path})}>{isStaged?'−':'+'}</button>
      {!isStaged&&<button disabled={locked} aria-label={`Discard ${file.path}`} title="Discard with backup" onClick={()=>void execute('discard',{path:file.path})}>↶</button>}</div>
    </div>)}
    {files.length>count&&<button onClick={()=>setCount(count+100)}>Load more files</button>}
    {!files.length&&<p className="source-empty">{isStaged?'No staged changes.':'Working tree clean.'}</p>}
  </section>;}
  return <section className="source-control" aria-label="Manual Source Control" aria-busy={locked}>
    <header><h2>Source Control</h2><button disabled={!id||locked} aria-label="Refresh Source Control" title="Refresh" onClick={()=>{setError('');void refresh();}}>↻</button></header>
    <p className="source-scope">Your project folder · Manual actions</p>
    <div className="source-scroll">
    {id&&status?.git&&<GitHub watch={watch} initial={issue} key={id+':'+status.branch} id={id} status={status} disabled={locked} route={route}/>}
    {status&&<p className="source-location" title={status.root}>{status.root}</p>}
    {error&&<p className="source-error" role="alert">{error}</p>}{notice&&<p className="source-notice" role="status">{notice}</p>}
    {!id?<p>Open a project folder first.</p>:!status?<p role="status">Reading project…</p>:!status.git?<>
      <p>This folder works without Git. Planning uses private snapshots. Applying a verified result requires your approval.</p>
      {status.parentRepository&&<p>This selected folder is inside another repository. Open that repository’s root for its Git controls.</p>}
      <button disabled={locked||!status.available} onClick={()=>void execute('init')}>Initialize repository</button>
      {!status.available&&<p>Install Git to enable these optional controls and private execution snapshots.</p>}
    </>:<>
      <div className="source-branch">{status.branch||'Detached HEAD'}{status.unborn&&<span> · No commits yet</span>}</div>
      <label htmlFor="commit-message">Commit message<textarea id="commit-message" value={message} maxLength={4096} rows={3} placeholder="Describe staged changes" onChange={event=>setMessage(event.target.value)} disabled={locked}/></label>
      <button className="primary source-commit" disabled={locked||!message.trim()||!staged.length||status.files.some(file=>file.conflict)} onClick={()=>void execute('commit',{message})}>Commit staged changes</button>
      {group('Staged changes',staged,true)}{group('Changes',changes,false)}
      {preview&&<section className="source-preview"><h3>{preview.path}</h3><pre tabIndex={0}>{preview.diff||'No textual diff.'}</pre>{preview.truncated&&<p>Preview truncated. Use an external diff tool for the complete file.</p>}<button onClick={()=>setPreview(undefined)}>Close diff</button></section>}
      <details className="source-branches"><summary>Branches</summary><label>Switch branch<select aria-label="Switch branch" value={status.branch||''} disabled={locked||status.unborn||!!status.files.length} onChange={event=>void execute('switch-branch',{branch:event.target.value})}><option value="" disabled>Choose branch</option>{status.branches.map(name=><option key={name}>{name}</option>)}</select></label>
        {!!status.files.length&&<p>Commit or move changes before switching branches.</p>}
        <label>New branch<input aria-label="New branch name" value={branch} maxLength={120} onChange={event=>setBranch(event.target.value)} disabled={locked}/></label><button disabled={locked||!branch.trim()} onClick={()=>void execute('create-branch',{branch:branch.trim()})}>Create & switch branch</button>
      </details>
      <details className="source-remotes" open><summary>Remotes & sync</summary>
        {status.remotes.length>0&&<><label>Remote<select aria-label="Git remote" value={remote} disabled={locked} onChange={event=>setRemote(event.target.value)}>{status.remotes.map(item=><option key={item.name} value={item.name}>{item.name}</option>)}</select></label>
          <p className="source-remote-url">{status.remotes.find(item=>item.name===remote)?.push}</p><label>Push to branch<input aria-label="Push branch" value={target} onChange={event=>setTarget(event.target.value)} disabled={locked} maxLength={120}/></label>
          <div className="source-sync"><button disabled={locked||!remote||!status.head||!status.branch||!target} onClick={()=>void execute('push',{remote,branch:target})}>Push</button><button disabled={locked||!remote} onClick={()=>void execute('fetch',{remote})}>Fetch</button><button disabled={locked||!remote||!status.upstream||!!status.files.length} onClick={()=>void execute('pull',{remote})}>Pull</button></div>
          {status.upstream&&<p>Upstream: {status.upstream}</p>}</>}
        <details><summary>Add remote</summary><label>Remote name<input aria-label="Remote name" value={remoteName} maxLength={64} onChange={event=>setRemoteName(event.target.value)} disabled={locked}/></label><label>Remote URL<input aria-label="Remote URL" value={url} maxLength={2048} placeholder="https://host/owner/repository.git" onChange={event=>setUrl(event.target.value)} disabled={locked}/></label><button disabled={locked||!url.trim()||!remoteName.trim()} onClick={()=>void execute('add-remote',{remote:remoteName.trim(),url:url.trim()})}>Add remote</button></details>
      </details><p className="source-help">Uses your Git identity and existing Git credentials. Agent work stays in its private workspace. Pull is fast-forward only.</p>
    </>}
    </div>
  </section>;
}
