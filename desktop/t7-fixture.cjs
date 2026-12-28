// Packaged smoke only. GitHub reads and writes use an in-memory fixture.
const assert=require('node:assert/strict');
const {writeFileSync,appendFileSync}=require('node:fs');
const {execFileSync}=require('node:child_process');
const {join}=require('node:path');
const {setTimeout:delay}=require('node:timers/promises');

function fixture({head}){
 const state={head,checks:'success',attempt:1,merge:'clean',reads:0,writes:[],merged:false};
 const root='repos/fixture/rivytt-t7';
 async function api(path,method,data){
   if(method){
     state.writes.push({path,method,data});
     if(path.endsWith('/rerun-failed-jobs')){state.attempt++;state.checks='pending';return null;}
     if(path.endsWith('/merge')){assert.equal(data.sha,state.head);state.merged=true;return {merged:true};}
     if(path.endsWith('/comments'))return {id:233};
     throw Error('Unexpected fixture write');
   }
   state.reads++;
   if(path==='user')return {login:'fixture',id:7};
   if(path===root)return {full_name:'fixture/rivytt-t7',id:42,default_branch:'main',private:true};
   if(path===root+'/issues/1')return {number:1,title:'Price boundary',body:'Untrusted ISSUE_MARKER'};
   if(path===root+'/git/matching-refs/heads/pricing')return [{ref:'refs/heads/pricing',object:{sha:state.head}}];
   if(path.startsWith(root+'/pulls?'))return [{number:2}];
   if(path===root+'/pulls/2')return {number:2,state:state.merged?'closed':'open',merged:state.merged,mergeable_state:state.merge,mergeable:true,
     base:{ref:'main',repo:{id:42}},head:{ref:'pricing',repo:{id:42},sha:state.head}};
   if(path===root+'/pulls/2/reviews'||path===root+'/pulls/2/comments')return [];
   if(path===root+'/commits/'+state.head+'/check-runs')return {total_count:0,check_runs:[]};
   if(path===root+'/commits/'+state.head+'/status')return {sha:state.head,state:state.checks,total_count:1};
   if(path.startsWith(root+'/actions/runs?'))return {workflow_runs:[{id:745,run_attempt:state.attempt,head_sha:state.head,
     head_repository:{id:42},head_branch:'pricing',status:state.checks==='failure'?'completed':'in_progress',conclusion:'failure'}]};
   throw Error('Unexpected fixture read');
 }
 return {state,api};
}

async function demo({window,dialog,app,smokeFile,setupSmoke,conversations,fixture:{state}}){
 const phases=[],approvals=[];
 const original=dialog.showMessageBox;
 dialog.showMessageBox=async(_window,options)=>{approvals.push(options.message);return {response:0};};
 const ev=code=>window.webContents.executeJavaScript(code,true);
 async function wait(expression){
   for(let i=0;i<500;i++){
     if(await ev('Boolean('+expression+')'))return;
     await delay(60);
   }
   throw Error('T7 demo timed out: '+expression+' · '+(await ev('document.body.innerText')).slice(-1700));
 }
 const element=selector=>'document.querySelector('+JSON.stringify(selector)+')';
 async function clickSelector(selector){
   const target=element(selector);
   await wait(target+'&&'+target+'.matches(":enabled")');
   await ev(target+'.click();true');
 }
 const find=label=>'[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==='+JSON.stringify(label)+'&&b.matches(":enabled")&&b.getClientRects().length)';
 async function click(label){appendFileSync(smokeFile+'.steps',label+'\n');const button=find(label);await wait(button);await ev('('+button+').click();true');}
 async function set(selector,value){
   await wait('document.querySelector('+JSON.stringify(selector)+')');
   await ev(`(()=>{const field=document.querySelector(${JSON.stringify(selector)});
     Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field),'value').set.call(field,${JSON.stringify(value)});
     field.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
 }
 const command=(op,extra={})=>ev('window.rivyttDesktop.workspace('+JSON.stringify({version:1,id:setupSmoke.id,...op,...extra})+')');
 async function shot(name){await delay(180);writeFileSync(smokeFile+'.'+name+'.png',(await Promise.race([window.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true}),delay(5000).then(()=>{throw Error('Capture deadline');})])).toPNG());}
 const repo='fixture/rivytt-t7',branch='pricing',issue=1;
 const github=(op,extra)=>command({action:'github',op,repo,branch,issue},extra);
 const git=(...args)=>execFileSync('git',args,{cwd:setupSmoke.project,encoding:'utf8',windowsHide:true}).trim();
 try{
   await click('Keep expense cutoff inclusive');
   await click('Source Control');
   await wait('document.querySelector(".source-control details")');
   await ev('document.querySelector(".source-control details").open=true;true');
   await delay(600);assert.equal(state.reads,0);
   await set('.source-control fieldset input[type=number]','1');
   await click('Load issue');
   await set('.source-control fieldset input[maxlength="240"]','Inclusive minimum keeps the exact boundary.');
   await click('Watch PR checks');
   await wait('document.body.innerText.includes("Watching PR checks")');
   state.checks='failure';
   await click('Board');
   await wait('[...document.querySelectorAll(".board-card")].some(b=>b.innerText.includes("Keep expense cutoff inclusive")&&b.innerText.includes("GitHub"))');
   assert.equal(conversations.rows.find(row=>row.id!==setupSmoke.id).githubWatch,undefined);
   await shot('board');
   await ev('[...document.querySelectorAll(".board-card")].find(b=>b.innerText.includes("Keep expense cutoff inclusive")).click();true');
   await wait('document.body.innerText.includes("Check evidence · failed")');
   await shot('evidence');
   await click('Draft follow-up · Fixture owner');
   await wait('document.querySelector("#composer").value.includes("Inclusive minimum")');
   assert.doesNotMatch(await ev('document.querySelector("#composer").value'),/ISSUE_MARKER/);
   await shot('routed-draft');
   phases.push('CI wakes the right task and routes reviewed evidence to the pinned owner');

   // The fixture supplies a correction for review. Source Control shows the actual local diff.
   writeFileSync(join(setupSmoke.project,'pricing.cjs'),'module.exports=(amount,min)=>amount>=min;\n');
   await click('Source Control');
   await clickSelector('[aria-label="Refresh Source Control"]');

   await clickSelector('.source-path[title="pricing.cjs"]');
   await wait('document.querySelector(".source-preview pre")?.textContent.includes("amount>=min")');
   await shot('diff');
   git('add','pricing.cjs');git('-c','core.hooksPath=','commit','-qm','Include the expense boundary');
   const previousHead=state.head;
   state.head=git('rev-parse','HEAD');state.checks='pending';
   assert.notEqual(state.head,previousHead);
   await wait('document.body.innerText.includes("Check evidence · pending")');
   await assert.rejects(github('merge',{stamp:(await github('read')).stamp}),/Resolve checks/);
   phases.push('new head waits for its own checks');

   const review=await command({action:'check-review',paths:['pricing.cjs'],check:'pricing.test.cjs'});
   const result=await command({action:'check-run',token:review.token});
   assert.equal(result.status,'exited');assert.equal(conversations.get(setupSmoke.id).lastCheck.head,state.head);
   state.checks='failure';
   await wait('document.body.innerText.includes("Check evidence · failed")');
   await clickSelector('[aria-label="Refresh Source Control"]');
   await wait('document.querySelector(".source-control details")');
   await click('Load issue');
   await wait('document.body.innerText.includes("Checks failed")');
   await click('Review CI retry');
   await wait('document.body.innerText.includes("Checks pending")');
   assert.equal(state.writes.length,1);assert.match(state.writes[0].path,/rerun-failed-jobs$/);
   state.checks='success';
   await click('Load issue');
   await set('.source-control fieldset textarea','The inclusive boundary now passes local and CI checks.');
   await click('Review reply');
   await wait('document.querySelector(".source-control fieldset textarea")?.value===""');
   await click('Review merge');
   await wait('document.body.innerText.includes("PR #2 merged")');
   assert.deepEqual(approvals,['Watch this GitHub task?','Approve GitHub rerun?','Approve GitHub comment?','Approve GitHub merge?']);
   assert.equal(state.writes.length,3);
   await shot('merged');
   phases.push('fresh local receipt, retry, reply and merge each pass their approval gate');
   writeFileSync(smokeFile,JSON.stringify({passed:true,packaged:app.isPackaged,phases,approvals,head:state.head},null,2));
   app.exit(0);
 }catch(error){
   await shot('failure').catch(()=>{});
   writeFileSync(smokeFile,JSON.stringify({passed:false,error:error.stack,phases,approvals},null,2));app.exit(1);
 }finally{dialog.showMessageBox=original;}
}
module.exports={fixture,demo};
