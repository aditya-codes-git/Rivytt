const assert=require('node:assert/strict');
const {setTimeout:delay}=require('node:timers/promises');
const {writeFileSync,realpathSync}=require('node:fs');
const {join,dirname}=require('node:path');
const {randomUUID}=require('node:crypto');

module.exports=async({window,dialog,app,smokeFile,setupSmoke,core})=>{
 const phases=[],approvals=[],accessibility=[];
 const old=dialog.showMessageBox;
 dialog.showMessageBox=async(_window,options)=>{approvals.push(options.message);return {response:0};};
 const ev=code=>window.webContents.executeJavaScript(code,true);
 const id=setupSmoke.id;
 const send=(action,payload={})=>ev('window.rivyttDesktop.workspace('+JSON.stringify({version:1,action,id,...payload})+')');
 const view=()=>send('automation',{op:'view'});
 async function wait(code){
   for(let i=0;i<400;i++){
     if(await ev('Boolean('+code+')'))return;
     await delay(50);
   }
   throw Error('T9 deadline · '+code+' · '+(await ev('document.body.innerText')).slice(-1000));
 }
 const button=(label,scope='document')=>'[...'+scope+'.querySelectorAll("button")].find(b=>b.matches(":enabled")&&b.textContent.trim()==='+JSON.stringify(label)+')';
 async function click(label,scope){const selector=button(label,scope);await wait(selector);await ev('('+selector+').click();true');}
 async function shot(name){await delay(100);writeFileSync(smokeFile+'.'+name+'.png',(await window.webContents.capturePage(undefined,{stayAwake:true,stayHidden:true})).toPNG());}
 const tick=now=>core.goal({op:'automation-test-tick',now});
 try{
   await click('Local report fixture');
   await wait('!document.querySelector("#composer").disabled');
   await click('Automations');
   await wait('document.querySelector(".automation-panel")');
   await click('Preview next run');
   await wait('document.querySelector(".automation-panel").innerText.includes("Next run on this computer")');
   await click('Approve schedule');
   await wait('document.querySelector(".automation-panel article")?.innerText.includes("5 reports left")');
   await shot('daily-schedule');
   const first=(await view()).schedules[0];
   await tick(first.next+120000);
   assert.equal((await view()).receipts[0].state,'missed');
   const due=(await view()).schedules[0].next;
   await tick(due);
   await tick(due);
   let snapshot=await view();
   assert.deepEqual(snapshot.receipts.map(r=>r.state),['complete','missed']);
   assert.deepEqual(snapshot.receipts[0].result,{files:2,checks:1,excluded:1});
   assert.equal(snapshot.schedules[0].remaining,4);
   const receipt=snapshot.receipts[0].id;
   phases.push('sleep skips overdue work and a daily instant runs once');
   const originalPid=core.process.pid;
   core.process.kill();
   for(let index=0;index<150&&(!core.process||core.process.pid===originalPid);index++)await delay(50);
   assert.ok(core.process&&core.process.pid!==originalPid);
   snapshot=await view();
   assert.equal(snapshot.receipts[0].id,receipt);
   await wait('document.querySelector(".automation-panel").innerText.includes("complete")');
   await ev('const row=[...document.querySelectorAll(".automation-panel details")].find(item=>item.textContent.includes("2 eligible files"));row.open=true;row.scrollIntoView({block:"nearest"});true');
   await shot('restart-receipt');
   phases.push('Core restart preserves completed and missed receipts');

   await click('Revoke tool access');
   await wait('document.querySelector(".automation-panel article")?.innerText.includes("Tool access revoked")');
   await click('Disable schedule');
   await tick(snapshot.schedules[0].next);
   assert.equal((await view()).receipts.length,2);
   await ev('document.querySelector(".automation-config").open=true;true');
   await ev(`const select=document.querySelectorAll('.automation-panel select')[1];select.value='check';select.dispatchEvent(new Event('change',{bubbles:true}));true`);
   await click('Approve schedule');
   await wait('document.querySelectorAll(".automation-panel article").length===2');
   const rights=await send('check-review',{check:'app.test.cjs',paths:['app.cjs']});
   const result=await send('check-run',{token:rights.token});
   assert.equal(result.receipt.status,'exited');
   await tick(Date.now());
   await wait('[...document.querySelectorAll(".automation-panel details summary")].filter(item=>item.textContent.startsWith("complete")).length===2');
   if(setupSmoke.phase3){
     const schedule=await send('automation',{op:'create',trigger:'daily',clock:'14:30',zone:'UTC',source:'app.cjs',check:'app.test.cjs',budget:2});
     assert.ok(schedule);
     writeFileSync(smokeFile+'.ready','1');
     for(let n=0;n<200&&!require('node:fs').existsSync(smokeFile+'.changed');n++)await delay(50);
     const due=(await view()).schedules.find(r=>r.id===schedule).next;
     await tick(due);
     const receipt=(await view()).receipts.find(r=>r.automation===schedule);
     assert.equal(receipt?.result?.status,'draft',JSON.stringify(receipt));
     await wait('document.querySelector(".automation-panel").textContent.includes("Inspect recovery draft")');
     await ev('Array.from(document.querySelectorAll(".automation-panel details")).find(r=>r.textContent.includes("Inspect recovery draft")).open=true;true');
     await click('Inspect recovery draft');
     await wait('document.querySelector(".automation-panel pre")?.textContent.includes("module.exports=42")');
     await ev('document.querySelector(".automation-panel pre").scrollIntoView();true');
     await require('./phase3-accessibility.cjs')({window,ev,axePath:setupSmoke.axePath,
       name:'Recovery draft',labels:['Inspect recovery draft','Revoke tool access','Stop all automations'],records:accessibility});
     await shot('regression');
     await send('automation',{op:'revoke',schedule});
     const pid=core.process.pid;
     core.process.kill();
     for(let n=0;n<150&&(!core.process||pid===core.process.pid);n++)await delay(50);
     assert.notEqual(core.process.pid,pid);
     await assert.rejects(send('automation',{op:'draft',schedule:receipt.id}));
     assert.equal((await view()).schedules.find(r=>r.id===schedule).authorized,false);
     const project=realpathSync(join(dirname(smokeFile),'safe-project'));
     const active=(await view()).schedules.find(r=>r.trigger==='check'&&r.enabled&&r.authorized);
     assert.ok(active,'Revoking the regression grant must preserve the unrelated report');
     const event=()=>core.goal({op:'automation-event',project,event:randomUUID()});
     const count=async()=> (await view()).receipts.filter(r=>r.automation===active.id&&r.state==='complete').length;
     const before=await count();
     await event();
     await tick(Date.now());
     assert.equal(await count(),before+1);
     await click('Stop all automations');
     await wait('document.querySelector(".automation-panel").innerText.includes("All automations stopped")');
     await event();
     await tick(Date.now());
     assert.equal(await count(),before+1);
     await click('Resume automations');
     await wait('document.querySelector(".automation-panel").innerText.includes("Global stop is off")');
     await tick(Date.now());
     assert.equal(await count(),before+1,'No catch-up run after resume');
     await event();
     await tick(Date.now());
     assert.equal(await count(),before+2);
     assert.equal((await view()).schedules.find(r=>r.id===schedule).authorized,false);
     await assert.rejects(send('automation',{op:'draft',schedule:receipt.id}));
     phases.push('regression access stays revoked while reports stop and resume without catch-up');
   }
   await click('Stop all automations');
   await wait('document.querySelector(".automation-panel").innerText.includes("All automations stopped")');
   assert.equal((await view()).stopped,true);
   await shot('stopped');
   assert.deepEqual(approvals,['Approve a local repository report?','Approve a local repository report?',...(setupSmoke.phase3?['Approve scheduled private checks?','Resume local automations?']:[])]);
   phases.push('revocation and disable fence dispatch, real local check triggers one report, global stop persists');
   writeFileSync(smokeFile,JSON.stringify({passed:true,packaged:app.isPackaged,phases,approvals,accessibility},null,2));
   core.close();app.exit(0);
 }catch(error){
   writeFileSync(smokeFile,JSON.stringify({passed:false,error:error.stack,phases,accessibility},null,2));
   await shot('failure').catch(()=>{});core.close();app.exit(1);
 }finally{dialog.showMessageBox=old;}
};
