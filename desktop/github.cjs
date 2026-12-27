const {createHash}=require('node:crypto');
const {execFile}=require('node:child_process');
const {join}=require('node:path');
const {existsSync}=require('node:fs');
const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
const clean=value=>String(value||'').replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,' ').slice(0,500);
function cli(path,method='GET',data){
 const exe=[join(process.env.ProgramFiles||'C:\\Program Files','GitHub CLI','gh.exe'),
   join(process.env.LOCALAPPDATA||'','Microsoft','WinGet','Packages','GitHub.cli_Microsoft.Winget.Source_8wekyb3d8bbwe','bin','gh.exe')].find(existsSync);
 if(!exe)throw Error('Install GitHub CLI and run gh auth login.');
 const env=Object.fromEntries(Object.entries(process.env).filter(([name])=>/^(systemroot|windir|userprofile|appdata|localappdata|temp|tmp|home)$/i.test(name)));
 return new Promise((resolve,reject)=>{
   const child=execFile(exe,['api','--hostname','github.com','--method',method,path,...(data?['--input','-']:[])],
     {env:{...env,GH_PROMPT_DISABLED:'1',GH_NO_UPDATE_NOTIFIER:'1'},cwd:env.TEMP||__dirname,windowsHide:true,timeout:20000,maxBuffer:2048000},(error,out)=>{
       if(error)return reject(Error('GitHub request failed. Check gh auth status, repository access and branch rules. Refresh before retrying.'));
       try{resolve(JSON.parse(out));}catch{reject(Error('Unexpected GitHub response.')); }
     });
   child.stdin.on('error',()=>{});child.stdin.end(data?JSON.stringify(data):'');
 });
}
function github(services,api=cli){
 const locks=new Set();
 return async(row,input)=>{
   const {repo,branch,issue,op,comment}=input;
   if(!row.project||row.importedScheduler||row.localOnly||services.localOnly||process.env.RIVYTT_LOCAL_ONLY==='1')throw Error('GitHub unavailable in local-only mode.');
   if(typeof repo!=='string'||typeof branch!=='string'||!/^[\w-]+\/[A-Za-z0-9][\w.-]*$/.test(repo)||!/^[A-Za-z0-9][\w.-]*$/.test(branch)||branch.includes('..')||!Number.isSafeInteger(issue)||issue<1)throw Error('Choose owner/repository, issue and a simple branch name.');
   const root='repos/'+repo,baseKey=repo.toLowerCase()+'/'+branch;
   if(locks.has(baseKey))throw Error('GitHub action in progress.');
   locks.add(baseKey);
   try{
     const local=()=>services.operation({action:'source-control',repository:row.project,input:{command:'status'},projects:services.projects});
     const read=async()=>{
       const [account,meta,ticket,refs,pulls,status]=await Promise.all([api('user'),api(root),api(root+'/issues/'+issue),
         api(root+'/git/matching-refs/heads/'+branch),api(root+'/pulls?state=all&head='+repo.split('/')[0]+':'+branch+'&per_page=1'),local()]);
       if(meta.full_name.toLowerCase()!==repo.toLowerCase()||ticket.pull_request||ticket.number!==issue||!account.login)throw Error('Issue or repository mismatch.');
       const head=refs.find(r=>r.ref==='refs/heads/'+branch)?.object.sha||null;
       const pr=pulls[0]?await api(root+'/pulls/'+pulls[0].number):null;
       if(pr&&(pr.head.repo?.id!==meta.id||pr.head.ref!==branch||pr.base.repo?.id!==meta.id||pr.base.ref!==meta.default_branch))throw Error('Pull request destination changed.');
       const [checks,combined,reviews,comments]=await Promise.all([head?api(root+'/commits/'+head+'/check-runs'):null,
         head?api(root+'/commits/'+head+'/status'):null,pr?api(root+'/pulls/'+pr.number+'/reviews'):[],pr?api(root+'/pulls/'+pr.number+'/comments'):[]]);
       const runs=checks?.check_runs||[];
       const failed=runs.some(r=>['failure','timed_out','cancelled','action_required'].includes(r.conclusion))||['failure','error'].includes(combined?.state);
       const green=!!head&&!failed&&(runs.length||combined?.total_count)&&runs.length===checks.total_count&&runs.every(r=>['success','skipped','neutral'].includes(r.conclusion))&&(!combined.total_count||combined.state==='success');
       const link=row.githubLink;
       const prior=link?.repo===repo&&link.branch===branch&&link.issue===issue&&link.head===head&&link.ownerProfile;
       const ownerProfile=prior?link.ownerProfile:row.turn?.profile;
       const owner=prior?link.owner:row.turn?.accountName||'Unassigned';
       const remote=status.remotes?.find(r=>r.name==='origin')?.push;
       const bound=remote==='https://github.com/'+repo+'.git'&&status.branch===branch&&!!status.head&&!status.files.length;
       const replyTo=comments.at(-1)?.in_reply_to_id||comments.at(-1)?.id;
       const view={replyTo,repo,branch,issue,ownerProfile,title:clean(ticket.title),body:clean(ticket.body),account:account.login,owner,head,local:status.head,
         base:meta.default_branch,private:meta.private,pr:pr?.number,state:pr?.merged?'merged':pr?.draft?'draft':pr?.state,
         checks:failed?'failed':green?'passed':'pending',review:clean(comments.at(-1)?.body||reviews.at(-1)?.body),
         blocked:reviews.some(r=>r.state==='CHANGES_REQUESTED'&&r.commit_id===head),bound};
       const stamp=hash([row.id,row.revision,view,status.token,meta.id,ticket.updated_at,pr?.updated_at,pr?.base.sha,pr?.mergeable_state,pr?.head.sha,comments.map(c=>[c.id,c.updated_at])]);
       return {view:{...view,stamp},status,pr,green};
     };
     const first=await read(),v=first.view;
     if(op==='read')return v;
     if(!['push','draft','comment','merge'].includes(op))throw Error('Unsupported write.');
     if(input.stamp!==v.stamp||!v.bound||!v.private||branch===v.base)throw Error('Refresh a clean private origin and matching feature branch before writing.');
     if(op!=='push'&&(v.head!==v.local||first.pr&&first.pr.head.sha!==v.head))throw Error('HEAD changed. Refresh first.');
     if(['comment','merge'].includes(op)&&first.pr?.state!=='open')throw Error('Open pull request required.');
     if(op==='draft'&&v.pr)throw Error('Pull request already exists.');
     if(op==='push'&&v.head===v.local)throw Error('Already pushed.');
     if(op==='comment'&&(!comment?.trim()||/gh[pousr]_|github_pat_|sk-|private key|password\s*[:=]/i.test(comment)))throw Error('Enter a reply.');
     if(op==='merge'&&(!first.green||v.blocked||first.pr.draft||first.pr.mergeable_state!=='clean'||first.pr.mergeable!==true))throw Error('Resolve checks, draft, review and branch protections on GitHub first.');
     if(!await services.confirm('Approve GitHub '+op+'?',v.account+' · '+repo+' #'+issue+'\n'+branch+' · '+v.local+' into '+v.base+
       (v.pr?'\nPR #'+v.pr:'')+(op==='comment'?'\n'+comment:'')+(op==='push'?'\nUploads committed history to origin.':'')))return v;
     if((await read()).view.stamp!==v.stamp)throw Error('Remote or local state changed. Review again.');
     if(['push','merge'].includes(op)){
       await services.requireCheck(row,first.status);
       if((await local()).token!==first.status.token)throw Error('HEAD changed during checks.');
       if((await read()).view.stamp!==v.stamp)throw Error('Remote changed during verification. Refresh and review.');
     }
     const key=hash([op,v.stamp,op==='comment'?comment:null]);
     await services.core.effect(row.id,'github-'+op,async()=>{
       if(op==='push')return services.operation({action:'source-control',repository:row.project,projects:services.projects,input:{command:'push',token:first.status.token,branch,remote:'origin',github:repo,expectedHead:v.local}});
       if(op==='draft')return api(root+'/pulls','POST',{title:'Resolve #'+issue,body:'Closes #'+issue,head:branch,base:v.base,draft:true});
       if(op==='comment')return api(root+(v.replyTo?'/pulls/'+v.pr+'/comments/'+v.replyTo+'/replies':'/issues/'+v.pr+'/comments'),'POST',{body:comment});
       if(op==='merge'){
         const result=await api(root+'/pulls/'+v.pr+'/merge','PUT',{sha:v.head});
         if(!result.merged)throw Error('Merge declined.');
         return result;
       }
       throw Error('Unsupported GitHub operation.');
     },key);
     return (await read()).view;
   }finally{locks.delete(baseKey);}
 };
}
module.exports={github,cli};
