const assert=require('node:assert/strict');
const {readFileSync,writeFileSync}=require('node:fs');
const {join}=require('node:path');
const {randomUUID}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');

module.exports=async({window,dialog,ipcMain,app,smokeFile,setupSmoke,conversations})=>{
 const {tasks:[mixed,serial],goal,capture,accepted,files}=setupSmoke;
 const wc=window.webContents,steps=[],approvals=[];
 const ev=code=>wc.executeJavaScript(code,true);
 const pause=dialog.showMessageBox;
 dialog.showMessageBox=async(_window,options)=>{approvals.push(options.message);return {response:0};};
 ipcMain.removeHandler('desktop:voice');
 ipcMain.handle('desktop:voice',(_event,action)=>action==='open'?goal:null);
 async function wait(expression,seconds=12){
   const stop=Date.now()+seconds*1000;
   while(Date.now()<stop){if(await ev('Boolean('+expression+')'))return;await delay(120);}
   throw Error('T11 deadline '+expression+' · '+(await ev('document.body.innerText')).slice(-1000));
 }
 const shortKey=(keyCode,modifiers=[])=>{wc.sendInputEvent({type:'keyDown',keyCode,modifiers});wc.sendInputEvent({type:'keyUp',keyCode,modifiers});};
 async function open(task){
   await ev('localStorage.setItem('+JSON.stringify('rivytt-auto:'+task.id)+',"on");true');
   const selector='[...document.querySelectorAll(".project-group nav button")].find(button=>button.title==='+JSON.stringify(task.title)+')';
   await wait(selector+'&&!('+selector+').disabled');await ev('('+selector+').click();true');
   await wait('document.querySelector("h1").textContent==='+JSON.stringify(task.title)+'&&!document.querySelector("#composer").disabled');
 }
 async function shot(name){
   await delay(300);
   const png=(await wc.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG();
   writeFileSync(smokeFile+'.'+name+'.png',png);
 }
 const call=(id,action,extra)=>ev('window.rivyttDesktop.workspace('+JSON.stringify({id,action,version:1,...extra})+')');
 const row=task=>conversations.get(task.id);
 const compare=task=>Object.fromEntries(row(task).draft.plan.tasks.flatMap(task=>task.edits.map(edit=>[edit.path,edit.after])));
 try{
   await open(mixed);
   shortKey('P',['control']);
   await wait('document.activeElement.getAttribute("aria-label")==="Search commands and tasks"');
   await wc.insertText('Dictate request');shortKey('Return');
   await wait('document.querySelector("#composer").value==='+JSON.stringify(goal));
   await shot('transcript');
   await ev('document.querySelector(".composer-area").requestSubmit();true');
   await wait('document.body.innerText.includes("Resume goal · 1/2 verified")',85);
   assert.equal(row(mixed).draft,undefined);
   await shot('partial');
   steps.push('transcript intake, parallel dispatch and retained verified change after one worker exited');
   await ev('[...document.querySelectorAll(".mode-hint")].find(e=>e.textContent.includes("Resume goal")).click();true');
   await ev('document.querySelector(".composer-area").requestSubmit();true');
   await wait('document.querySelector("#main-tab-Changes")?.innerText.includes("2")',85);
   assert.deepEqual(compare(mixed),accepted);
   await ev('document.querySelector("#main-tab-Changes").click();true');await shot('verified');
   await open(serial);
   const result=await call(serial.id,'goal-submit',{text:goal,pin:'one',requestId:randomUUID()});
   assert.equal(result.conversation.turn.status,'complete',result.conversation.messages.at(-1).text);
   assert.deepEqual(compare(serial),compare(mixed));
   const events=readFileSync(capture+'.events','utf8').trim().split('\n').map(JSON.parse);
   assert.deepEqual(events.slice(0,4).map(event=>event.status),['start','start','end','end']);
   assert.deepEqual(events.slice(6).map(event=>event.status),['start','end','start','end']);
   assert.equal(events.slice(0,6).filter(e=>e.path==='login.cjs'&&e.status==='start').length,1);
   const overlapMs=Math.min(events[2].at,events[3].at)-Math.max(events[0].at,events[1].at);
   assert.ok(overlapMs>0);
   for(const task of [serial,mixed])for(const [path,text] of Object.entries(files))assert.equal(readFileSync(join(task.path,path),'utf8'),text);
   steps.push('resume rechecked the saved result without calling its worker again, and the single account produced identical changes');
   writeFileSync(smokeFile,JSON.stringify({passed:true,packaged:app.isPackaged,steps,overlapMs,approvals,voice:'fixture transcript',providers:'offline fixture peers'},null,2));
 }catch(error){
   writeFileSync(smokeFile,JSON.stringify({passed:false,error:error.stack,steps,approvals},null,2));
   await shot('failed').catch(()=>{});process.exitCode=1;
 }finally{dialog.showMessageBox=pause;app.quit();}
};
