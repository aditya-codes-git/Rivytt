const assert=require('node:assert/strict');
const {readFileSync,writeFileSync}=require('node:fs');
const {join}=require('node:path');
const {randomUUID}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');

module.exports=async({window,dialog,ipcMain,app,smokeFile,setupSmoke,conversations})=>{
 const {tasks:[mixed,serial],goal,capture,accepted,files}=setupSmoke;
 const wc=window.webContents,steps=[],approvals=[],details=[];
 const t12=setupSmoke.t12;
 const live=setupSmoke.t15Live;
 const liveRuns=[];
 let reserved=0;
 if(live&&process.env.RIVYTT_T15_LIVE!=='5')throw Error('T15 live budget missing.');
 const ev=code=>wc.executeJavaScript(code,true);
 const pause=dialog.showMessageBox;
 dialog.showMessageBox=async(_window,options)=>{
   approvals.push(options.message);
   if(live){
     const run=liveRuns.at(-1);
     if(!run||!options.detail?.startsWith(run.path+'\n'))return {response:options.cancelId};
     const owners=[...options.detail.matchAll(/^(?:login\.cjs|analytics\.py) · .+ \((one|two)\) · /gm)].map(match=>match[1]);
     const cost=run.profile==='mixed'?3:1;
     const permitted=cost===3?options.message==='Approve private assignments once?'&&owners.sort().join(',')==='one,two':
       /^Allow ask with .+\?$/.test(options.message)&&options.detail.includes('\nNo project files.');
     if(!permitted||reserved+cost>5)return {response:options.cancelId};
     reserved+=cost;
   }else details.push(options.detail);
   return {response:0};
 };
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
   if(live){
     for(const [index,task] of setupSmoke.tasks.entries()){
       const profile=['codex','antigravity','mixed'][index], mixed=profile==='mixed';
       const run={profile,path:task.path,status:'running'};
       liveRuns.push(run);
       await open(task);
       const start=performance.now(),prior=reserved;
       const reply=await call(task.id,'goal-submit',{text:mixed?goal:'Tell me which Gregorian years are leap years among 1900, 2000, 2023 and 2024. Reply with only comma-separated years.',
         requestId:randomUUID(),...(!mixed&&{pin:index===0?'one':'two'})});
       run.elapsedMs=Math.round(performance.now()-start);
       const receipt=(await call(task.id,'goal-history',{}))[0];
       const workers=receipt?.steps?.filter(step=>['worker','repair-worker'].includes(step.kind))||[];
       run.calls=mixed?workers.length:reserved-prior;
       const message=reply.conversation?.messages.at(-1)?.text||reply.reason||'';
       const verified=mixed?row(task).draft:reply.conversation?.messages.at(-1)?.provider===profile&&message.trim().replace(/[\s.]/g,'')==='2000,2024';
       run.status=receipt?.state==='complete'&&verified?'verified':/capacity|quota|rate.limit/i.test(message)?'capacity':'blocked';
       run.steps=workers.map(({kind,outcome})=>({kind,status:outcome.status,ms:outcome.adapterMs,bytes:outcome.requestBytes}));
       for(const [path,text] of Object.entries(files))assert.equal(readFileSync(join(task.path,path),'utf8'),text);
       if(run.status!=='verified')break;
       if(mixed){
         assert.deepEqual(Object.keys(compare(task)).sort(),Object.keys(accepted).sort());
         await wait('document.querySelector("#main-tab-Changes")?.innerText.includes("2")',20);
         await ev('document.querySelector("#main-tab-Changes").click();true');
       }else await wait('document.querySelector(".message.assistant")?.textContent.includes("2024")',20);
       await shot(profile+'-verified');
     }
     assert.equal(liveRuns.filter(run=>run.status==='verified').length,3,'Live qualification blocked or incomplete.');
     writeFileSync(smokeFile,JSON.stringify({passed:true,packaged:app.isPackaged,reserved,liveRuns},null,2));
     return;
   }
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
   steps.push(t12?'Capacity denial left one verified change and made no automatic fallback call.':
     'transcript intake, parallel dispatch and retained verified change after one worker exited');
   const resumedAt=performance.now();
   await ev('[...document.querySelectorAll(".mode-hint")].find(e=>e.textContent.includes("Resume goal")).click();true');
   await ev('document.querySelector(".composer-area").requestSubmit();true');
   await wait('document.querySelector("#main-tab-Changes")?.innerText.includes("2")',85);
   const resumeMs=Math.round(performance.now()-resumedAt);
   assert.deepEqual(compare(mixed),accepted);
   if(t12){
     const history=await call(mixed.id,'goal-history');
     assert.match(history[0].assignments.join(' '),/Resume after capacity loss/);
     assert.match(history[0].assignments.join(' '),/analytics.py · Fixture Google/);
     assert.equal(history[0].steps.length,1);
   }
   await ev('document.querySelector("#main-tab-Changes").click();true');await shot('verified');
   await open(serial);
   const coldAt=performance.now();
   const result=await call(serial.id,'goal-submit',{text:goal,pin:t12?'two':'one',requestId:randomUUID()});
   const coldMs=Math.round(performance.now()-coldAt);
   assert.equal(result.conversation.turn.status,'complete',result.conversation.messages.at(-1).text);
   assert.deepEqual(compare(serial),compare(mixed));
   let summary;
   if(t12){
     const events=readFileSync(capture+'.routes','utf8').trim().split('\n').map(JSON.parse);
     assert.equal(events.length,5);
     const [recovered,...cold]=events.slice(2);
     assert.equal(recovered.provider,'antigravity');assert.equal(recovered.path,'analytics.py');
     assert.ok(cold.every(event=>event.provider==='antigravity'));
     summary={resumed:{calls:1,bytes:recovered.bytes,ms:resumeMs},cold:{calls:cold.length,bytes:cold.reduce((sum,event)=>sum+event.bytes,0),ms:coldMs}};
     assert.ok(summary.resumed.bytes<summary.cold.bytes);
   }else{
     const events=readFileSync(capture+'.events','utf8').trim().split('\n').map(JSON.parse);
     assert.deepEqual(events.slice(0,4).map(event=>event.status),['start','start','end','end']);
     assert.deepEqual(events.slice(6).map(event=>event.status),['start','end','start','end']);
     assert.equal(events.slice(0,6).filter(e=>e.path==='login.cjs'&&e.status==='start').length,1);
     const overlapMs=Math.min(events[2].at,events[3].at)-Math.max(events[0].at,events[1].at);
     assert.ok(overlapMs>0);summary={overlapMs};
   }
   for(const task of [serial,mixed])for(const [path,text] of Object.entries(files))assert.equal(readFileSync(join(task.path,path),'utf8'),text);
   steps.push('resume rechecked the saved result without calling its worker again, and the single account produced identical changes');
   writeFileSync(smokeFile,JSON.stringify({passed:true,packaged:app.isPackaged,steps,...summary,approvals,...(t12&&{details}),voice:'fixture transcript',providers:'offline fixture peers'},null,2));
 }catch(error){
   writeFileSync(smokeFile,JSON.stringify({passed:false,error:error.stack,steps,approvals,...(live&&{reserved,liveRuns})},null,2));
   await shot('failed').catch(()=>{});process.exitCode=1;
 }finally{dialog.showMessageBox=pause;app.quit();}
};
