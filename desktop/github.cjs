const {createHash}=require('node:crypto');
const {execFile}=require('node:child_process');
const {join}=require('node:path');
const {existsSync}=require('node:fs');
const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
const clean=value=>String(value||'').replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,' ').slice(0,500);
const offline=(row,services)=>!row.project||row.importedScheduler||row.localOnly||services.localOnly||process.env.RIVYTT_LOCAL_ONLY==='1';
const isHead=value=>/^[a-f0-9]{40}$/.test(value||'');
const failedConclusion=value=>['failure','timed_out','cancelled','action_required','startup_failure','stale'].includes(value);
function cli(path,method='GET',data,signal){
 const exe=[join(process.env.ProgramFiles||'C:\\Program Files','GitHub CLI','gh.exe'),
   join(process.env.LOCALAPPDATA||'','Microsoft','WinGet','Packages','GitHub.cli_Microsoft.Winget.Source_8wekyb3d8bbwe','bin','gh.exe')].find(existsSync);
 if(!exe)throw Error('Install GitHub CLI and run gh auth login.');
 const env=Object.fromEntries(Object.entries(process.env).filter(([name])=>/^(systemroot|windir|userprofile|appdata|localappdata|temp|tmp|home)$/i.test(name)));
 return new Promise((resolve,reject)=>{
   const child=execFile(exe,['api','--hostname','github.com','--method',method,path,...(data?['--input','-']:[])],
     {env:{...env,GH_PROMPT_DISABLED:'1',GH_NO_UPDATE_NOTIFIER:'1'},cwd:env.TEMP||__dirname,windowsHide:true,signal,timeout:20000,maxBuffer:2048000},(error,out)=>{
       if(error)return reject(Error('GitHub request failed. Check gh auth status, repository access and branch rules. Refresh before retrying.'));
       try{resolve(out.trim()?JSON.parse(out):null);}catch{reject(Error('Unexpected GitHub response.')); }
     });
   child.stdin.on('error',()=>{});child.stdin.end(data?JSON.stringify(data):'');
 });
}
function github(services,api=cli){
 const locks=new Map();
 return async(row,input,{signal,watch}={})=>{
   const {repo,branch,issue,op,comment}=input;
   if(offline(row,services))throw Error('GitHub unavailable in local-only mode.');
   if(typeof repo!=='string'||typeof branch!=='string'||!/^[\w-]+\/[A-Za-z0-9][\w.-]*$/.test(repo)||!/^[A-Za-z0-9][\w.-]*$/.test(branch)||branch.includes('..')||!Number.isSafeInteger(issue)||issue<1)throw Error('Choose owner/repository, issue and a simple branch name.');
   const request=(path,method,data)=>{
     signal?.throwIfAborted();
     if(offline(row,services))throw Error('GitHub unavailable in local-only mode.');
     return api(path,method,data,signal);
   };
   const root='repos/'+repo,baseKey=repo.toLowerCase()+'/'+branch;
   while(locks.has(baseKey)){
     if(signal)return null;
     await locks.get(baseKey);
   }
   const lock=Promise.withResolvers();
   locks.set(baseKey,lock.promise);
   try{
     const local=()=>services.operation({action:'source-control',repository:row.project,input:{command:'status'},projects:services.projects});
     const read=async()=>{
       const status=signal?undefined:await local();
       const remote=status?.remotes?.find(r=>r.name==='origin')?.push;
       const linked=remote==='https://github.com/'+repo+'.git'&&status.branch===branch&&isHead(status.head);
       if(watch&&status&&!linked)throw Error('Local branch or origin changed.');
       const account=await request('user');
       if(!account.login||watch&&(!account.id||account.id!==watch.accountId))throw Error('GitHub login changed.');
       const refPath=root+'/git/matching-refs/heads/'+branch;
       const [meta,ticket,refs,pulls]=await Promise.all([request(root),request(root+'/issues/'+issue),
         request(refPath),request(root+'/pulls?state=all&head='+repo.split('/')[0]+':'+branch+'&per_page=1')]);
       if(meta.full_name.toLowerCase()!==repo.toLowerCase()||ticket.pull_request||ticket.number!==issue)throw Error('Issue or repository mismatch.');
       if(watch&&(!meta.private||meta.id!==watch.repositoryId))throw Error('Watched repository access changed.');
       const refHead=rows=>rows.find(r=>r.ref==='refs/heads/'+branch)?.object.sha||null;
       const head=refHead(refs);
       if(head&&!isHead(head))throw Error('Unexpected branch head.');
       const pr=pulls[0]?await request(root+'/pulls/'+pulls[0].number):null;
       if(pr&&(pr.head.repo?.id!==meta.id||pr.head.ref!==branch||pr.base.repo?.id!==meta.id||pr.base.ref!==meta.default_branch))throw Error('Pull request destination changed.');
       if(pr&&pr.state==='open'&&pr.head.sha!==head)throw Error('Pull request and branch heads differ. Refresh again.');
       const [checks,combined,reviews,comments,workflows]=await Promise.all([
         head?request(root+'/commits/'+head+'/check-runs'):null,
         head?request(root+'/commits/'+head+'/status'):null,
         pr?request(root+'/pulls/'+pr.number+'/reviews'):[],
         pr?request(root+'/pulls/'+pr.number+'/comments'):[],
         head&&!watch?request(root+'/actions/runs?head_sha='+head+'&branch='+branch+'&per_page=20').catch(()=>null):null]);
       if(watch&&(refHead(await request(refPath))!==head))throw Error('Branch moved during refresh. Refresh again.');
       const runs=checks?.check_runs||[];
       if(runs.some(run=>run.head_sha&&run.head_sha!==head)||combined?.sha&&combined.sha!==head)throw Error('Check head changed.');
       const failed=runs.some(r=>failedConclusion(r.conclusion))||['failure','error'].includes(combined?.state);
       const green=!!head&&!failed&&(runs.length||combined?.total_count)&&runs.length===checks.total_count&&runs.every(r=>r.status!=='in_progress'&&['success','skipped','neutral'].includes(r.conclusion))&&(!combined.total_count||combined.state==='success');
       const retry=(workflows?.workflow_runs||[]).filter(run=>run.head_sha===head&&run.head_branch===branch&&run.head_repository?.id===meta.id&&run.status==='completed'&&failedConclusion(run.conclusion)&&
         Number.isSafeInteger(run.id)&&run.id>0&&Number.isSafeInteger(run.run_attempt)&&run.run_attempt>0).sort((a,b)=>b.id-a.id)[0];
       const link=row.githubLink;
       const prior=link?.repo===repo&&link.branch===branch&&link.issue===issue&&link.head===head&&link.ownerProfile;
       const ownerProfile=watch?.ownerProfile||(prior?link.ownerProfile:row.turn?.profile);
       const owner=watch?.owner||(prior?link.owner:row.turn?.accountName||'Unassigned');
       const bound=linked&&!status.files.length;
       reviews.sort((a,b)=>Number(a.id)-Number(b.id));
       comments.sort((a,b)=>Number(a.id)-Number(b.id));
       const recentComments=comments.filter(comment=>comment.commit_id===head&&comment.user?.id!==account.id);
       const replyTo=recentComments.at(-1)?.in_reply_to_id||recentComments.at(-1)?.id;
       const currentReviews=reviews.filter(review=>review.commit_id===head&&review.user?.id!==account.id);
       const finalDecisions=new Map();
       for(const review of currentReviews){
         if(review.user?.id&&['CHANGES_REQUESTED','APPROVED','DISMISSED'].includes(review.state))
           finalDecisions.set(review.user.id,review.state);
       }
       const blocked=[...finalDecisions.values()].includes('CHANGES_REQUESTED');
       const review=currentReviews.at(-1);
       const fingerprint=hash([head,runs.map(run=>JSON.stringify([run.id,run.status,run.conclusion])).sort(),
         combined?.state,recentComments.map(comment=>[comment.id,comment.updated_at]),review?.id,review?.state,[...finalDecisions].sort()]);
       const view={replyTo,repo,branch,issue,ownerProfile,title:clean(ticket.title),body:clean(ticket.body),account:account.login,accountId:account.id,repositoryId:meta.id,owner,head,local:status?.head,
         base:meta.default_branch,private:meta.private,pr:pr?.number,state:pr?.merged?'merged':pr?.draft?'draft':pr?.state,
         checks:failed?'failed':green?'passed':'pending',review:clean(recentComments.at(-1)?.body||review?.body),feedback:Boolean(recentComments.length||review?.state==='CHANGES_REQUESTED'),fingerprint,retry:retry?{id:retry.id,attempt:retry.run_attempt}:undefined,
         blocked,bound};
       const stamp=hash([row.id,row.revision,view,status?.token,meta.id,ticket.updated_at,pr?.updated_at,pr?.base.sha,pr?.mergeable_state,pr?.head.sha,comments.map(c=>[c.id,c.updated_at])]);
       return {view:{...view,stamp},status,pr,green};
     };
     const first=await read(),v=first.view;
     if(op==='read')return v;
     if(!['push','draft','comment','merge','rerun'].includes(op))throw Error('Unsupported write.');
     if(input.stamp!==v.stamp||!v.bound||!v.private||branch===v.base)throw Error('Refresh a clean private origin and matching feature branch before writing.');
     if(op!=='push'&&(v.head!==v.local||first.pr&&first.pr.head.sha!==v.head))throw Error('HEAD changed. Refresh first.');
     if(['comment','merge'].includes(op)&&first.pr?.state!=='open')throw Error('Open pull request required.');
     if(op==='rerun'&&(!v.retry||v.checks!=='failed'||first.pr?.state!=='open'))throw Error('No failed workflow on this exact PR head.');
     if(op==='draft'&&v.pr)throw Error('Pull request already exists.');
     if(op==='push'&&v.head===v.local)throw Error('Already pushed.');
     if(op==='comment'&&(!comment?.trim()||/gh[pousr]_|github_pat_|sk-|private key|password\s*[:=]/i.test(comment)))throw Error('Enter a reply.');
     if(op==='merge'&&(!first.green||v.blocked||first.pr.draft||first.pr.mergeable_state!=='clean'||first.pr.mergeable!==true))throw Error('Resolve checks, draft, review and branch protections on GitHub first.');
     if(!await services.confirm('Approve GitHub '+op+'?',v.account+' · '+repo+' #'+issue+'\n'+branch+' · '+v.local+' into '+v.base+
       (v.pr?'\nPR #'+v.pr:'')+(op==='comment'?'\n'+comment:'')+(op==='push'?'\nUploads committed history to origin.':'')+(op==='rerun'?'\nWorkflow '+v.retry.id+' attempt '+v.retry.attempt:'')))return v;
     if((await read()).view.stamp!==v.stamp)throw Error('Remote or local state changed. Review again.');
     if(['push','merge'].includes(op)){
       await services.requireCheck(row,first.status);
       if((await local()).token!==first.status.token)throw Error('HEAD changed during checks.');
       if((await read()).view.stamp!==v.stamp)throw Error('Remote changed during verification. Refresh and review.');
     }
     const key=hash([op,baseKey,v.accountId??v.account,v.repositoryId,v.pr??null,
       op==='push'?v.local:op==='draft'?v.base:v.head,
       op==='comment'?[v.replyTo,comment.trim()]:op==='rerun'?v.retry:null]);
     await services.core.effect(row.id,'github-'+op,async()=>{
       if(op==='push')return services.operation({action:'source-control',repository:row.project,projects:services.projects,input:{command:'push',token:first.status.token,branch,remote:'origin',github:repo,expectedHead:v.local}});
       if(op==='draft')return request(root+'/pulls','POST',{title:'Resolve #'+issue,body:'Closes #'+issue,head:branch,base:v.base,draft:true});
       if(op==='comment')return request(root+(v.replyTo?'/pulls/'+v.pr+'/comments/'+v.replyTo+'/replies':'/issues/'+v.pr+'/comments'),'POST',{body:comment});
       if(op==='rerun')return request(root+'/actions/runs/'+v.retry.id+'/rerun-failed-jobs','POST');
       if(op==='merge'){
         const result=await request(root+'/pulls/'+v.pr+'/merge','PUT',{sha:v.head});
         if(!result.merged)throw Error('Merge declined.');
         return result;
       }
       throw Error('Unsupported GitHub operation.');
     },key);
     return (await read()).view;
   }finally{locks.delete(baseKey);lock.resolve();}
 };
}
module.exports={github,cli,offline};
