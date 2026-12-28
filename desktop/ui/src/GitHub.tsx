import React,{useState} from 'react';
import type {GitHubWatch,SourceStatus} from './types';
type Issue={repo:string;branch:string;issue:number;account:string;title:string;body:string;owner:string;ownerProfile?:string;head:string|null;local:string|null;checks:string;pr?:number;state:string;review:string;stamp:string;bound:boolean;private:boolean;blocked:boolean;retry?:{id:number;attempt:number}};
export function GitHub({id,status,route,initial,watch,disabled}:{initial?:number;watch?:GitHubWatch;disabled:boolean;id:string;status:SourceStatus;route:(text:string,owner?:string,auto?:boolean)=>void}){
 const [repo,setRepo]=useState(()=>status.remotes.find(r=>r.name==='origin')?.push.match(/^https:\/\/github\.com\/([^/]+\/[^/]+)\.git$/)?.[1]||'');
 const [issue,select]=useState(initial?String(initial):''),[comment,reply]=useState(''),[view,set]=useState<Issue>(),[busy,lock]=useState(false),[error,fail]=useState('');
 const [criterion,setCriterion]=useState(watch?.criterion||'');
 const branch=status.branch;
 const latest=watch?.latest;
 const current=view?.local===status.head&&(view?.head===latest?.head||!watch?.enabled);
 async function request(op:string){
   if(busy||disabled)return;
   lock(true);fail('');
   try{
     if(op==='route'){
       const draft=await window.rivyttDesktop.workspace({version:1,action:'github',op,id,head:latest?.head}) as {text:string;owner:string};
       route(draft.text,draft.owner,true);
       return;
     }
     if(op==='unwatch'){
       await window.rivyttDesktop.workspace({version:1,action:'github',op,id});
       return;
     }
     const result=await window.rivyttDesktop.workspace({version:1,action:'github',op,id,repo,issue:Number(issue),branch,
       ...(view&&op!=='read'?{stamp:view.stamp}:{}),...(op==='comment'?{comment}:{}),...(op==='watch'?{criterion}:{})}) as Issue;
     if(op!=='watch')set(result);if(op==='comment')reply('');
   }catch(e){set(undefined);fail((e as Error).message);}finally{lock(false);}
 }
 return <details open={initial?true:undefined}><summary>GitHub</summary><fieldset disabled={busy||disabled}>
 <p>Uses your GitHub CLI sign-in. Background refresh is off until you enable it for this task.</p>
 {watch&&<section aria-label="GitHub watch">
   <p role="status">{watch.enabled?'Watching PR checks':watch.reason||'Watch stopped'}</p>
   {watch.enabled&&<button onClick={()=>void request('unwatch')}>Stop watching</button>}
   {latest&&<details open={latest.checks==='failed'||latest.review}><summary>Check evidence · {latest.checks}</summary>
     <p>Assigned to {watch.owner}</p>
     <p title={latest.head||undefined}>Commit {latest.head}</p>
     <p><strong>Original goal</strong> {watch.goal}</p>
     <p><strong>Acceptance criterion</strong> {watch.criterion}</p>
     {watch.enabled&&latest.head&&(latest.checks==='failed'||latest.review)&&<button onClick={()=>void request('route')}>Draft follow-up · {watch.owner}</button>}
   </details>}
 </section>}
 <label>Repository<input disabled={watch?.enabled} value={repo} placeholder="owner/repo" onChange={e=>{setRepo(e.target.value);set(undefined)}}/></label>
 <label>Issue number<input disabled={watch?.enabled} type="number" min={1} value={issue} onChange={e=>{select(e.target.value);set(undefined)}}/></label>
 <button disabled={!branch||!repo||!issue} onClick={()=>void request('read')}>{busy?'Checking…':'Load issue'}</button>
 {error&&<p role="alert">{error}</p>}
 {view&&<><p>{view.account} · {branch} · {view.head?.slice(0,8)||'unpublished'}</p>
 <strong>#{view.issue} {view.title}</strong><p>{view.body}</p>
 <p>{view.pr?'PR #'+view.pr+' '+view.state:'No PR'} · Checks {view.checks}</p>
 {view.review&&<blockquote>{view.review}</blockquote>}
 {!watch?.enabled&&<button onClick={()=>route('Review GitHub issue #'+view.issue+' on branch '+view.branch+' at '+(view.head||'the local commit')+'. Ask for the verified issue requirements before editing.',view.ownerProfile)}>Draft task · {view.owner}</button>}
 {!watch?.enabled&&view.pr&&view.private&&view.bound&&['open','draft'].includes(view.state)&&<div>
   <label>Acceptance criterion for CI<input value={criterion} maxLength={240} onChange={event=>setCriterion(event.target.value)} /></label>
   <button disabled={!current||!criterion.trim()} onClick={()=>void request('watch')}>Watch PR checks</button>
 </div>}
 {!view.private||!view.bound?<p>Writes require a clean private feature branch matching HTTPS origin.</p>:<>
 <p>Run local checks on this commit before push or merge. Each write requires approval.</p>
 {status.head!==view.head?<button disabled={!current} onClick={()=>void request('push')}>Review push</button>:!view.pr?<button onClick={()=>void request('draft')}>Create draft PR</button>:view.state!=='merged'&&<>
 <label>PR reply<textarea maxLength={1024} value={comment} onChange={e=>reply(e.target.value)}/></label>
 <button disabled={!comment.trim()||!current} onClick={()=>void request('comment')}>Review reply</button>
 <button disabled={!current||view.state!=='open'||view.blocked||view.checks!=='passed'} onClick={()=>void request('merge')}>Review merge</button>
 {view.retry&&view.checks==='failed'&&<button disabled={!current} onClick={()=>void request('rerun')}>Review CI retry</button>}
 {!current&&<p>Branch head changed. Load the issue again before writing.</p>}
 {view.state==='draft'&&<p>Mark ready on GitHub, then reload the issue.</p>}</>}
 </>}</>}</fieldset></details>;
}
