// Manual live test for a disposable private fixture. Never part of npm test.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {cli,github} from '../desktop/github.cjs';
import {sourceControl} from '../desktop/source-control.mjs';
import supervise from '../desktop/core-supervisor.cjs';

const repo='aditya-codes-git/rivytt-s5-fixture-e8a99e99',root='repos/'+repo;
assert.equal(process.env.RIVYTT_PHASE2_PRIVATE_FIXTURE,repo);
const branch='rv-phase2-'+randomUUID().slice(0,8);
const base=await cli(root);
assert.ok(base.private&&base.full_name===repo&&base.default_branch==='main'&&base.permissions.push);
assert.equal((await cli(root+'/actions/workflows')).total_count,0);
const dir=mkdtempSync(join(tmpdir(),'rv-phase2-remote-'));
const project=join(dir,'owner'),git=(...args)=>execFileSync('git',['-c','credential.helper=','-c','credential.helper=!gh auth git-credential',...args],
 {cwd:dir,windowsHide:true,timeout:45000,env:{...process.env,GIT_TERMINAL_PROMPT:'0'}}).toString().trim();
git('clone','--quiet','--single-branch','--branch','main','https://github.com/'+repo+'.git',project);
const local=(...args)=>git('-C',project,...args);
const original=local('rev-parse','HEAD');
local('switch','-qc',branch);
const file=join(project,'phase2.txt');
async function push(text){
 const meta=await cli(root);
 assert.ok(meta.id===base.id&&meta.private&&local('branch','--show-current')===branch);
 writeFileSync(file,text+'\n');
 local('add','--','phase2.txt');
 local('-c','user.name=Rivytt Fixture','-c','user.email=fixture@example.invalid','-c','commit.gpgsign=false','commit','-qm','Synthetic checkout '+text);
 local('push','-q','-u','origin','HEAD:refs/heads/'+branch);
 return local('rev-parse','HEAD');
}
const status=(sha,state)=>cli(root+'/statuses/'+sha,'POST',{state,context:'rivytt/phase2-fixture',description:'Synthetic status for Rivytt revision tests'});
const core=supervise(process.execPath,dir);
const workspace=github({core,operation:m=>sourceControl(m.repository,m.input,join(dir,'backups')),confirm:async title=>title==='Approve GitHub draft?'});
const row={id:randomUUID(),revision:1,project};
const call=(op='read',stamp)=>workspace(row,{repo,branch,op,issue:1,stamp});
let pr;
try{
 const first=await push('pending');
 console.log({branch,first});
 await status(first,'failure');
 const failed=await call();
 assert.equal(failed.checks,'failed');assert.equal(failed.head,first);assert.ok(failed.bound&&failed.private);
 const draft=await call('draft',failed.stamp);
 pr=draft.pr;assert.ok(pr&&draft.state==='draft');
 const review=await cli(root+'/pulls/'+pr+'/reviews','POST',{commit_id:first,event:'COMMENT',body:'Synthetic review: update the fixture before verification.'});
 assert.equal(review.commit_id,first);
 const stale=await call();
 const second=await push('verified');
 await assert.rejects(call('comment',stale.stamp),/Refresh|changed/);
 const pending=await call();assert.equal(pending.head,second);assert.equal(pending.checks,'pending');
 await status(second,'success');
 const green=await call(),again=await call();
 assert.equal(green.checks,'passed');assert.equal(green.head,second);
 assert.equal(green.fingerprint,again.fingerprint);assert.ok(!green.feedback&&!green.review);
 console.log({pr,second,failed:failed.checks,pending:pending.checks,verified:green.checks,duplicateStable:true});
}finally{
 core.close();
 const pull=(await cli(root+'/pulls?state=open&head='+repo.split('/')[0]+':'+branch))[0];
 if(pull&&pull.head.repo.id===base.id&&pull.head.ref===branch&&pull.draft){
  const closed=await cli(root+'/pulls/'+pull.number,'PATCH',{state:'closed'});
  assert.ok(!closed.merged&&closed.state==='closed');console.log({closed:closed.number});
 }
 assert.equal((await cli(root+'/git/ref/heads/main')).object.sha,original);
}
