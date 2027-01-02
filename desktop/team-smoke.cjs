// Installed disposable-profile demo. Use the visible composer and permission
// controls, then independently inspect the journal behind the result.
const assert=require('node:assert/strict');
const {writeFileSync}=require('node:fs');
const {setTimeout:delay}=require('node:timers/promises');

module.exports=async({window,dialog,app,smokeFile,setupSmoke,conversations})=>{
 const {id,route,live,goal,verify}=setupSmoke,wc=window.webContents;
 const row=()=>conversations.get(id);
 const ev=script=>wc.executeJavaScript(script,true);
 const report={route,packaged:app.isPackaged,live,passed:false,dialogs:0,decisions:verify?1:0};
 const save=()=>writeFileSync(smokeFile,JSON.stringify(report,null,2));
 const capture=async suffix=>writeFileSync(smokeFile+'.'+suffix+'.png',(await wc.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());
 const old=dialog.showMessageBox;
 const wait=async(code,ms=30000)=>{
   const until=Date.now()+ms;
   while(!await ev('Boolean('+code+')')){
     if(report.dialogs||Date.now()>until||row().turn?.status==='error'||row().delivery?.state==='attention')
       throw Error('Stopped at '+report.stage);
     await delay(100);
   }
 };
 const access='document.querySelector(".team-disclosure")';
 const shown='document.querySelector("#main-panel-Checks .team-result")';
 const ready='document.querySelector(".chat-delivery")?.dataset.deliveryState==="complete"';
 try{
   report.stage='opening';
   assert.equal(conversations.rows.length,1);
   if(verify)assert.ok(['running','complete'].includes(row().delivery?.state)&&row().draft?.team);
   else assert.ok(!row().messages.length&&!row().run&&!row().delivery);
   if(live)assert.ok(app.isPackaged&&process.env.RIVYTT_TEAM_CALLS==='5');
   dialog.showMessageBox=async()=>{report.dialogs++;return {response:1};};
   await wait('document.querySelector(".project-group nav button:enabled")');
   await ev('document.querySelector(".project-group nav button:enabled").click();true');
   const start=Date.now();
   if(verify){
     report.stage='reopening saved delivery';
     await wait(ready,190000);
   }
   if(!verify){
     report.stage='selecting account';
     await wait('document.querySelector(".task-breadcrumb h1")?.innerText==="Fix checkout totals" && document.querySelector("#composer:read-write") && document.querySelector("#account .sr-only")');
     if(route!=='antigravity')await wait('document.querySelector("#account").textContent.includes("6.2")');
     report.stage='writing prompt';
     await ev('(()=>{const box=document.querySelector("#composer");box.focus();Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(box,'+JSON.stringify(goal)+');box.dispatchEvent(new Event("input",{bubbles:true}));return true})()');
     await wait('document.querySelector(".send-button:enabled")');
     report.stage='submitting';
     await ev('document.querySelector(".send-button:enabled").click();true');
     await wait(access+' || document.querySelector(".notice.error")',90000);
     assert.ok(await ev('!!'+access));
     await ev(access+'.querySelector("summary").click();true');
     const detail=await ev(access+'.innerText');
     assert.ok(detail.includes('service.cjs')&&detail.includes('ui.cjs')&&detail.includes('Review combined edits'));
     assert.equal(detail.includes(' (Codex)'),route!=='antigravity');
     assert.equal(detail.includes(' (Antigravity)'),route!=='codex');
     assert.match(detail,/Up to [3-5] calls total/);
     await ev(access+'.querySelector("summary").click();true');
     await delay(250);
     assert.equal(await ev('document.querySelectorAll(".message.user").length'),1);
     assert.equal(await ev('document.querySelector("#composer").value'),'');
     assert.equal(await ev('!!document.querySelector(".composer-project-row,.empty-thread")'),false);
     await capture('scope');
     if(setupSmoke.cancel){
       assert.ok(!live);
       report.stage='canceling scope';
       await ev('document.querySelector(".execution-card .actions button:last-child").click();true');
       await wait('!'+access+' && document.querySelector("#composer:read-write") && document.querySelector(".send-button:enabled")');
       assert.equal(await ev('document.querySelector("#composer").value'),goal);
       assert.equal(await ev('document.querySelectorAll(".message.user").length'),0);
       assert.equal(row().messages.length,0);
       assert.ok(!row().run&&!row().delivery&&!row().turn);
       assert.equal(report.dialogs,0);
       Object.assign(report,{passed:true,stage:'canceled',restored:true});
       return;
     }
     report.decisions++;report.stage='verifying';save();
     await ev('document.querySelector(".execution-card .actions .primary").click();true');
     await wait('!'+access);
     await wait(ready+' || '+access+' || document.querySelector(".notice.error")',live?820000:190000);
   }
   report.stage='checking chat';
   assert.ok(await ev(ready));
   assert.equal(await ev('document.querySelector("#composer").value'),'');
   assert.equal(row().messages.filter(m=>m.role==='user').length,1);
   assert.equal(row().delivery.state,'complete');
   assert.match(row().delivery.commit,/^[0-9a-f]{40,64}$/);
   assert.equal(row().delivery.starter,false);
   assert.equal(report.dialogs,0);
   const history=await ev('window.rivyttDesktop.workspace('+JSON.stringify({version:1,id,action:'goal-history'})+')');
   assert.equal(history.length,1);
   const [receipt]=history;
   assert.equal(receipt.state,'complete');
   const team=row().delivery.team,steps=receipt.steps;
   assert.equal(team.files,2);
   assert.equal(team.checks,3);
   assert.equal(team.accounts,route==='mixed'?2:1);
   assert.equal(team.provider,route==='antigravity'?'antigravity':'codex');
   assert.ok(steps.length<=receipt.budget&&receipt.budget<=5&&steps.length===team.calls);
   const workers=steps.filter(step=>step.kind==='worker');
   assert.equal(workers.length,2);
   assert.ok(workers.every(step=>step.outcome.status==='verified'&&step.outcome.model));
   assert.deepEqual([...new Set(workers.map(step=>step.outcome.provider))].sort(),
     route==='mixed'?['antigravity','codex']:[route]);
   assert.equal(workers.some(step=>step.outcome.overlapMs>0),route==='mixed');
   assert.equal(steps.at(-1).kind,'review');
   assert.equal(steps.at(-1).outcome.status,'verified');
   assert.equal(steps.at(-1).outcome.artifact,team.candidate);
   const chat=await ev('document.querySelector(".chat-delivery").innerText');
   assert.ok(chat.includes('unchanged'));
   assert.equal(await ev('document.querySelectorAll(".team-result").length'),0);
   assert.equal(await ev('document.querySelector("#main-panel-Chat").scrollWidth<=document.querySelector("#main-panel-Chat").clientWidth+1'),true);
   await capture('chat');
   await ev('document.querySelector(\'button[aria-label="Details"]\').click();true');
   const checks='[...document.querySelectorAll(".flyout-options button")].find(button=>button.textContent.trim()==="Checks")';
   await wait(checks);
   await ev('('+checks+').click();true');
   await wait(shown);
   assert.equal(await ev(shown+'.querySelector("[title]").title'),team.reviewer);
   const detailButton=shown+'.querySelector("details summary")';
   await ev(detailButton+'.focus();'+detailButton+'.click();true');
   const files=await ev(shown+'.innerText');
   for(const name of ['service.cjs','ui.cjs','service.test.cjs','ui.test.cjs','integration.test.cjs'])
     assert.ok(files.includes(name));
   assert.equal(files.includes('Codex'),route!=='antigravity');
   assert.equal(files.includes('Antigravity'),route!=='codex');
   assert.ok(await ev('document.activeElement==='+detailButton));
   await ev('document.documentElement.dataset.theme="light";true');
   await delay(180);
   await capture('files');
   await ev(detailButton+'.click();document.documentElement.dataset.theme="dark";true');
   report.fileDetails=true;
   report.stage='inspecting changes';
   await ev('document.querySelector("#main-tab-Changes").click();true');
   await wait('document.querySelector("#main-panel-Changes")?.innerText.includes("service.cjs")');
   await ev('document.querySelector("#main-tab-Checks").click();true');
   await wait('document.querySelector("#main-panel-Checks")?.innerText.trim()');
   await ev('document.querySelector("#main-tab-Chat").click();true');
   await wait(ready);
   Object.assign(report,{passed:true,stage:'complete',...(verify?{reopened:true}:{elapsedMs:Date.now()-start}),team,
     steps:steps.map(({kind,outcome})=>({kind,status:outcome.status,ms:outcome.adapterMs,overlap:outcome.overlapMs,
       provider:outcome.provider,model:outcome.model,effort:outcome.effort}))});
 }catch(error){
   report.failure=error.message.slice(0,200);
   report.location=error.stack?.split('\n').find(line=>line.includes('team-smoke.cjs'))?.split('team-smoke.cjs').at(-1);
   report.turn=row().turn?.stage;report.delivery=row().delivery?.stage;
   report.notice=await ev('document.querySelector(".notice.error")?.innerText.slice(0,240)').catch(()=>undefined);
   report.ui=await ev('({account:!!document.querySelector("#account .sr-only"),text:document.querySelector("#composer")?.value.length,title:document.querySelector(".task-breadcrumb h1")?.innerText})').catch(()=>undefined);
   await capture('failure').catch(()=>{});
 }finally{save();dialog.showMessageBox=old;app.quit();}
};
