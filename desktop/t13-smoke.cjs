const assert=require('node:assert/strict');
const {readFileSync,writeFileSync}=require('node:fs');
const {join,dirname}=require('node:path');
const {setTimeout:delay}=require('node:timers/promises');
const {BrowserWindow}=require('electron');

module.exports=async({window,dialog,app,smokeFile,setupSmoke})=>{
 const wc=window.webContents,second=process.env.RIVYTT_T13_REOPEN==='1',steps=[];
 let stage='open';
 const originalConfirm=dialog.showMessageBox;
 dialog.showMessageBox=async()=>({response:0});
 const ev=code=>wc.executeJavaScript(code,true);
 const call=(action,extra)=>ev('window.rivyttDesktop.workspace('+JSON.stringify({version:1,action,id:setupSmoke.task,...extra})+')');
 const advanced=(op,extra)=>call('advanced-workspace',{op,...extra});
 async function wait(condition,ms=18000){
   const end=Date.now()+ms;
   while(Date.now()<end){if(await ev('Boolean('+condition+')'))return;await delay(85);}
   throw Error('T13 timeout '+condition+' · '+(await ev('document.body.innerText')).slice(-900));
 }
 async function click(selector){
   const target='document.querySelector('+JSON.stringify(selector)+')';
   await wait(target+'&&!'+target+'.disabled');await ev(target+'.click();true');
 }
 async function caption(label){
   const target='[...document.querySelectorAll(".advanced-workspace button")].find(b=>b.textContent.trim()==='+JSON.stringify(label)+'&&!b.disabled)';
   await wait(target);await ev('('+target+').click();true');
 }
 const key=(keyCode,modifiers=[])=>{wc.sendInputEvent({type:'keyDown',keyCode,modifiers});wc.sendInputEvent({type:'keyUp',keyCode,modifiers});};
 async function shot(name){
   window.show();await delay(350);
   const image=await wc.capturePage(undefined,{stayHidden:true,stayAwake:true});
   if(image.isEmpty())throw Error('Empty screenshot');
   writeFileSync(smokeFile+'.'+name+'.png',image.toPNG());
 }
 async function showPreviewFrame(){
   const preview=BrowserWindow.getAllWindows().find(view=>view!==window&&view.webContents.getURL().startsWith('rivytt-preview:'));
   assert.ok(preview,'Private preview window did not open');
   preview.showInactive();
   await preview.webContents.executeJavaScript('document.body.offsetHeight');
   await delay(650);
   await caption('Capture frame');
   await wait('document.querySelector(".advanced-preview img")?.complete');
 }
 async function heap(){
   wc.debugger.attach('1.3');
   try{
     await wc.debugger.sendCommand('HeapProfiler.collectGarbage');
     return (await wc.debugger.sendCommand('Runtime.getHeapUsage')).usedSize;
   }finally{wc.debugger.detach();}
 }
 try{
   if(second){
     await wait('document.querySelector("#main-tab-Workspace")?.getAttribute("aria-selected")==="true"');
     await wait('document.querySelector(".advanced-artifact")?.textContent.includes("Fixture workspace note")');
     await wait('document.activeElement.dataset.advancedFocus==="artifact-content"');
     assert.match(await ev('document.querySelector("#advanced-session-panel").getAttribute("aria-labelledby")'),/^advanced-session-/);
     await shot('restored-artifact');
     await click('#advanced-tab-Discussion');
     assert.equal(await ev('document.querySelector("[data-advanced-focus=side-composer]").value'),'Unsent on purpose');
     await click('#advanced-tab-Compare');
     assert.equal(await ev('document.querySelector("[data-advanced-focus=width]").value'),'61');
     await caption('Capture frame');
     await wait('document.querySelector(".advanced-preview")?.textContent.includes("Start a private preview")');
     await call('dev',{op:'start'});await showPreviewFrame();
     const receipt=JSON.parse(readFileSync(smokeFile+'.stage.json','utf8'));
     assert.deepEqual(receipt.artifact,await advanced('artifact',receipt.artifactQuery));
     steps.push('Reopened the same discussion, artifact focus, unsent draft and split width after restart. Reconnected a fresh preview explicitly.');
     writeFileSync(smokeFile,JSON.stringify({...receipt,passed:true,steps:[...receipt.steps,...steps]},null,2));
     return;
   }
   const node='[...document.querySelectorAll(".project-group nav button")].find(button=>button.title==="Activity board changes")';
   await wait(node+'&&!('+node+').disabled');
   await ev('('+node+').click();true');
   await wait('document.querySelector("h1").textContent==="Activity board changes"');
   assert.equal(await ev('document.querySelector("#main-tab-Chat").getAttribute("aria-selected")'),'true');
   assert.equal(await ev('document.querySelector(".advanced-workspace")'),null);
   await click('#main-tab-Workspace');
   await wait('document.querySelectorAll(".advanced-worker").length===2');
   const initial=await heap();
   for(let i=0;i<12;i++){
     await click('#main-tab-Chat');await click('#main-tab-Workspace');
     await wait('document.querySelector("#advanced-panel")');
   }
   const idleDelta=(await heap())-initial;
   assert.ok(idleDelta<8*1024*1024,'Heap growth '+idleDelta+' bytes');
   await call('dev',{op:'start'});
   await showPreviewFrame();
   const width='[data-advanced-focus=width]';
   await ev(`(()=>{const e=document.querySelector('${width}');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'61');e.dispatchEvent(new Event('input',{bubbles:true}));return e.value;})()`);
   await wait('JSON.parse(localStorage.getItem('+JSON.stringify('rivytt-advanced:'+setupSmoke.task)+')).width===61');
   await shot('comparison');
   steps.push('Compared two worker panels beside the granted private preview; checked bounded idle heap across twelve workspace toggles.');
   stage='fork';
   await ev('document.querySelector("#advanced-tab-Compare").focus();true');
   key('Right');await wait('document.activeElement.id==="advanced-tab-Discussion"');
   await wait('document.querySelectorAll(".advanced-list button").length===2');
   await caption('Fork reply 1');
   await wait('document.querySelector("[data-advanced-focus=side-composer]")&&document.querySelector(".advanced-transcript")?.textContent.includes("Earlier checkpoint")');
   assert.doesNotMatch(await ev('document.querySelector(".advanced-transcript").textContent'),/Later checkpoint/);
   const composer='[data-advanced-focus=side-composer]';
   stage='side send';
   const fill=async text=>{await wait('document.querySelector('+JSON.stringify(composer)+')');await ev('document.querySelector('+JSON.stringify(composer)+').focus();true');await wc.insertText(text);};
   await fill('Summarize the activity board in one line.');
   await caption('Send discussion');
   await wait('document.querySelector(".advanced-transcript")?.textContent.includes("Fixture workspace note")');
   await fill('Unsent on purpose');
   await caption('Dock beside changes');
   await wait('document.querySelector(".advanced-layout")?.dataset.docked==="true"&&document.querySelectorAll(".advanced-worker").length===2&&document.querySelector(".advanced-discussion")');
   await shot('docked');
   const parent=await advanced('view');
   const session=parent.sessions[0].id;
   const active=await advanced('view',{session});
   const item=active.artifacts[0];
   const artifactQuery={session,message:item.id,token:item.token};
   const artifact=await advanced('artifact',artifactQuery);
   stage='review and resources';
   await click('#advanced-tab-Review');
   await caption('Measure usage');
   await wait('document.querySelector("#advanced-panel")?.textContent.includes("resident memory")');
   assert.match(await ev('document.querySelector("#advanced-panel").textContent'),/Review changes/);
   await shot('review');
   stage='artifact';
   await click('#advanced-tab-Artifacts');
   await click('[data-advanced-focus="artifact-'+item.id+'"]');
   await wait('document.querySelector(".advanced-artifact")?.textContent.includes("<img")');
   assert.equal(await ev('document.querySelector(".advanced-artifact").children.length'),0);
   await ev('document.querySelector(".advanced-artifact").focus();true');
   await shot('artifact');
   const expectedFocus=await ev('document.activeElement.dataset.advancedFocus');
   const savedFocus=await ev('JSON.parse(localStorage.getItem('+JSON.stringify('rivytt-advanced:'+setupSmoke.task)+')).focus');
   assert.equal(expectedFocus,'artifact-content');
   assert.equal(savedFocus,expectedFocus);
   stage='accessibility';
   await ev(readFileSync(setupSmoke.axePath,'utf8')+';true');
   const audit=await ev('axe.run(document.querySelector(".advanced-workspace"),{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21aa"]}}).then(r=>r.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})))');
   assert.deepEqual(audit,[]);
   const wire=readFileSync(join(dirname(smokeFile),'provider-input'),'utf8');
   assert.doesNotMatch(wire,/Earlier checkpoint|Later checkpoint|Ready for review/);
   for(const [path,text] of Object.entries(setupSmoke.files))assert.equal(readFileSync(join(setupSmoke.project,path),'utf8'),text);
   steps.push('Forked an older reply, sent an independent discussion and displayed its artifact as literal text. Reviewed scoped resources and inbox.');
   writeFileSync(smokeFile+'.stage.json',JSON.stringify({packaged:app.isPackaged,steps,idleDelta,artifactQuery,artifact,audit,savedFocus},null,2));
 }catch(error){
   writeFileSync(smokeFile,JSON.stringify({passed:false,second,stage,error:error.stack,steps,focus:await ev('document.activeElement?.dataset.advancedFocus').catch(()=>null)},null,2));
   await shot('failure').catch(()=>{});process.exitCode=1;
 }finally{dialog.showMessageBox=originalConfirm;app.quit();}
};
