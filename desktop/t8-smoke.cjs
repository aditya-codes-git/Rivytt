const assert=require('node:assert/strict');
const {writeFileSync,readFileSync}=require('node:fs');
const {setTimeout:delay}=require('node:timers/promises');

module.exports=async({window,dialog,ipcMain,app,smokeFile,setupSmoke,conversations})=>{
 const wc=window.webContents;
 const phases=[],audits=[];
 const transcript='The minimum expense filter hides amounts equal to the cutoff. Fix the boundary.';
 const originalPicker=dialog.showOpenDialog,originalConfirm=dialog.showMessageBox;
 let recordings=0;
 dialog.showOpenDialog=async()=>({canceled:false,filePaths:[setupSmoke.project]});
 dialog.showMessageBox=async()=>({response:0});
 ipcMain.removeHandler('desktop:voice');
 ipcMain.handle('desktop:voice',(_event,action)=>{if(action==='open'){recordings++;return transcript;}return null;});
 const ev=code=>wc.executeJavaScript(code,true);
 async function wait(expression){
   for(let index=0;index<350;index++){
     if(await ev('Boolean('+expression+')'))return;
     await delay(50);
   }
   throw Error('T8 deadline '+expression+' · '+(await ev('document.body.innerText')).slice(-1250));
 }
 const key=(keyCode,modifiers=[])=>{
   wc.sendInputEvent({type:'keyDown',keyCode,modifiers});
   if(!modifiers.length&&keyCode==='Space')wc.sendInputEvent({type:'char',keyCode:' '});
   wc.sendInputEvent({type:'keyUp',keyCode,modifiers});
 };
 const keyTarget=async selector=>{
   const target='document.querySelector('+JSON.stringify(selector)+')';
   await wait(target+'&&'+target+'.getClientRects().length');
   await ev(target+'.focus();true');
 };
 async function palette(query){
   key('P',['control']);
   await wait('document.activeElement.getAttribute("aria-label")==="Search commands and tasks"');
   await wc.insertText(query);
 }
 async function shot(name){
   await delay(120);
   const image=await wc.capturePage(undefined,{stayHidden:true,stayAwake:true});
   writeFileSync(smokeFile+'.'+name+'.png',image.toPNG());
 }
 const command=(action,data)=>ev('window.rivyttDesktop.workspace('+JSON.stringify({version:1,action,...data})+')');
 try{
   await wait('document.querySelector(".project-group nav button:enabled")');
   await palette('New task');key('Return');
   await wait('document.activeElement.id==="composer"&&!document.querySelector("#composer").disabled');
   const row=conversations.rows.find(item=>item.project===setupSmoke.project);
   assert.ok(row);const id=row.id;
   assert.equal(await ev('document.querySelector("#mode").value==="auto"&&document.querySelector("#mode").getClientRects().length===0'),true);
   assert.equal(await ev('document.querySelector("#workspace-inspector").inert'),true);
   await shot('first-run');
   await palette('Dictate request');key('Return');
   await wait('document.querySelector("#composer").value==='+JSON.stringify(transcript));
   assert.equal(recordings,1);assert.equal(row.messages.length,0);
   await shot('dictated-draft');
   phases.push('keyboard open project and offline transcript handoff');

   await command('local-draft',{id,revision:row.revision,check:'pricing.test.cjs',
     edits:[{path:'pricing.cjs',fileHash:setupSmoke.fixtureHash,after:'module.exports=(amount,min)=>amount>=min;\n'}]});
   await wait('document.querySelector("#main-tab-Changes")?.innerText.includes("1")');
   key('2',['alt']);
   await wait('document.activeElement.id==="changes-heading"');
   key('Tab');
   await wait('document.activeElement.matches(".change-task summary")');key('Return');
   await wait('document.querySelector(".change-task details")?.open');
   const railWidth=()=>ev('Number(document.querySelector(".pane-resizer.navigation")?.getAttribute("aria-valuenow"))');
   const initialWidth=await railWidth();
   await keyTarget('.pane-resizer.navigation');key('Right');
   await wait('Number(document.querySelector(".pane-resizer.navigation").getAttribute("aria-valuenow"))==='+String(initialWidth+10));
   await shot('before-switch');

   await palette('Review the stalled check');
   key('Tab');await wait('document.activeElement.innerText.includes("Needs you")');
   key('Space');await wait('document.activeElement.getAttribute("aria-pressed")==="true"');key('Tab');await wait('document.activeElement.innerText.includes("Review the stalled check")');
   key('Return');await wait('document.querySelector("h1").textContent==="Review the stalled check"&&document.activeElement.id==="checks-heading"');
   await shot('blocker');
   await keyTarget('.pane-resizer.navigation');key('Right');
   await wait('Number(document.querySelector(".pane-resizer.navigation").getAttribute("aria-valuenow"))==='+String(initialWidth+20));
   await palette('Resume previous task');key('Return');
   await wait('document.activeElement.id==="changes-heading"&&document.querySelector(".change-task details")?.open');
   assert.equal(await railWidth(),initialWidth+10);
   await shot('resumed-diff');
   key('1',['alt']);await wait('document.activeElement.id==="composer"&&document.querySelector("#composer").value==='+JSON.stringify(transcript));
   phases.push('keyboard blocker link and resume restore exact diff and unsent draft');

   await palette('pricing.cjs');
   key('Return');await wait('document.querySelector("dialog")?.getAttribute("aria-label")==="Local file preview"');
   key('Escape');await wait('!document.querySelector("dialog[open]")');
   await palette('expense-demo');key('Tab');key('Tab');
   await wait('document.activeElement.innerText.includes("expense-demo")');
   key('Tab');await wait('document.activeElement.getAttribute("aria-label")?.startsWith("Pin ")');
   key('Space');await wait('document.activeElement.getAttribute("aria-label")?.startsWith("Unpin ")');
   key('Escape');await wait('document.querySelector(".rail-group summary")');
   assert.ok(await ev('[...document.querySelectorAll(".rail-group summary")].some(el=>el.textContent==="Pinned")'));
   phases.push('unified search opens a file and pins a task');

   const start=performance.now();
   for(let i=0;i<100;i++){
     const changes=i%2===0;
     key(changes?'2':'1',['alt']);
     await wait('document.activeElement.id==='+JSON.stringify(changes?'changes-heading':'composer'));
   }
   const switchesMs=performance.now()-start;
   assert.equal(await ev('document.querySelector("#composer").value'),transcript);
   phases.push('100 alternating keyboard switches with focus and draft intact');

   await ev(readFileSync(setupSmoke.axePath,'utf8')+';true');
   wc.debugger.attach('1.3');
   try{
     await wc.debugger.sendCommand('Accessibility.enable');
     await wc.debugger.sendCommand('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
     assert.equal(await ev('matchMedia("(prefers-reduced-motion: reduce)").matches'),true);
     for(const [scale,theme] of [[1.25,'dark'],[1.5,'light'],[2,'dark'],[2,'light']]){
       wc.setZoomFactor(scale);
       await ev(`document.documentElement.dataset.theme=${JSON.stringify(theme)};document.documentElement.dataset.effects='off';true`);
       await delay(150);
       assert.equal(await ev('document.documentElement.scrollWidth<=innerWidth'),true);
       if(scale===2){
         assert.equal(await ev('document.querySelector(".rail-search").getClientRects().length===0'),true);
         await ev('document.querySelector("[aria-controls=project-sidebar]").click();true');
         await wait('document.querySelector(".rail-search").getClientRects().length>0');
         await ev('document.querySelector("[aria-controls=project-sidebar]").click();true');
       }
       assert.equal(await ev('(()=>{const r=document.querySelector(".send-button").getBoundingClientRect();return r.width>0&&r.bottom<=innerHeight+1&&r.right<=innerWidth+1})()'),true);
       const audit=await ev('axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21aa"]}}).then(r=>({violations:r.violations.map(v=>({id:v.id,targets:v.nodes.map(node=>node.target)})),incomplete:r.incomplete.length}))');
       assert.deepEqual(audit.violations,[]);
       const {nodes}=await wc.debugger.sendCommand('Accessibility.getFullAXTree');
       for(const name of ['Message Rivytt','Dictate request','Send message'])assert.ok(nodes.some(node=>!node.ignored&&node.name?.value===name),name);
       await shot(theme+'-'+scale);
       audits.push({scale,theme,...audit});
     }
   }finally{wc.debugger.detach();}
   phases.push('both themes, reduced motion, enlarged layouts and accessibility tree');

   wc.setZoomFactor(1);
   await keyTarget('#composer');
   await wc.insertText(' ');key('A',['control']);await wc.insertText('What is the expected cutoff?');
   key('Return');
   await wait('document.body.innerText.includes("Google fixture answer.")');
   await keyTarget('#composer');await wc.insertText('What should the cutoff include next?');key('Return');
   await wait('document.querySelector(".stop-turn:enabled")&&document.querySelector(".working-note")?.textContent.includes("Provider")');
   await ev('document.querySelector(".stop-turn").click();true');
   await wait('document.body.innerText.includes("Interrupted · incomplete")&&!document.querySelector("#composer").disabled');
   const timings=await ev('JSON.parse(localStorage.getItem("rivytt-ui-timing")||"[]")');
   const ack=timings.filter(entry=>entry.stage==='acknowledgement-painted').map(entry=>entry.ms);
   assert.equal(ack.length,2);
   assert.ok(Math.max(...ack)<100,'Send acknowledgement: '+ack.join(', '));
   const stop=timings.find(entry=>entry.stage==='stop-requested');
   const confirmed=timings.find(entry=>entry.stage==='stop-confirmed'&&entry.requestId===stop?.requestId);
   const stopMs=confirmed&&stop?confirmed.ms-stop.ms:Infinity;
   assert.ok(stopMs<250,'Stop confirmation: '+stopMs);
   phases.push('Auto acknowledgement and Stop meet local budgets');
   writeFileSync(smokeFile,JSON.stringify({passed:true,packaged:app.isPackaged,phases,audits,switchesMs,ack,stopMs},null,2));
   app.exit(0);
 }catch(error){
   writeFileSync(smokeFile,JSON.stringify({passed:false,error:error.stack,phases,audits},null,2));
   await shot('failure').catch(()=>{});app.exit(1);
 }finally{dialog.showOpenDialog=originalPicker;dialog.showMessageBox=originalConfirm;}
};
