const {writeFileSync}=require('node:fs');
const {randomUUID}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const assert=require('node:assert/strict');

module.exports=async({window,app,smokeFile,dialog,setupSmoke,conversations})=>{
 const {tasks,goal,live}=setupSmoke,wc=window.webContents;
 const recovering=live&&process.env.RIVYTT_INVENTORY_BUDGET==='13';
 const report={packaged:app.isPackaged,runs:[],reserved:0,passed:false};
 const save=()=>writeFileSync(smokeFile,JSON.stringify(report,null,2));
 const ev=code=>wc.executeJavaScript(code,true);
 const wait=async code=>{
   for(let i=0;i<150;i++){if(await ev('Boolean('+code+')'))return;await delay(100);}
   throw Error('Deadline '+code.slice(0,60));
 };
 const old=dialog.showMessageBox;
 try{
   if(live)assert.ok(app.isPackaged&&(recovering||process.env.RIVYTT_INVENTORY_BUDGET==='18'));
   for(const task of tasks){
     const {route,id}=task;
     const expected=recovering&&route==='one'?1:6;
     const run={route,status:'started'};
     report.runs.push(run);
     save();
     const call=payload=>ev('window.rivyttDesktop.workspace('+JSON.stringify({version:1,id,...payload})+')');
     dialog.showMessageBox=async(_window,{message,detail,cancelId})=>{
       const recipients=[...String(detail).matchAll(/^[\w/-]+\.cjs · .+ \((one|two)\) · /gm)].map(m=>m[1]);
       if(message!=='Approve private assignments once?'||!detail?.startsWith(task.path+'\n')||run.approved||
          recipients.length!==expected||!detail.includes(expected+' initial requests')||detail.includes('repair request')||
          (route==='mixed'?new Set(recipients).size!==2:recipients.some(key=>key!==route))||
          report.reserved+expected>(recovering?13:live?18:6))return {response:cancelId};
       report.reserved+=expected;run.approved=true;run.recipients=recipients;save();
       return {response:0};
     };
     const button='[...document.querySelectorAll(".project-group nav button")].find(b=>b.title==='+JSON.stringify(task.title)+')';
     await wait(button);
     await ev('('+button+').click();true');
     await wait('document.querySelector("#composer")&&!document.querySelector("#composer").disabled');
     if(!live&&setupSmoke.latency){
       report.ms=[];
       for(let i=0;i<50;i++){
         const text='What is '+i+' plus one? Reply briefly.';
         await ev('(()=>{const t=document.querySelector("#composer");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(t,'+JSON.stringify(text)+');t.dispatchEvent(new Event("input",{bubbles:true}));return true})()');
         await delay(60);
         await ev('document.querySelector("#composer").form.requestSubmit();true');
         await wait('!document.querySelector("#composer").disabled&&!document.querySelector("#composer").value');
         const row=conversations.get(id);
         assert.equal(row.turn.status,'complete');
         assert.equal(row.messages.filter(m=>m.role==='user').length,i+1);
         const timing=await ev('JSON.parse(localStorage.getItem("rivytt-ui-timing")).find(r=>r.requestId==='+JSON.stringify(row.turn.id)+'&&r.stage==="acknowledgement-painted")');
         report.ms.push(timing.ms);save();
       }
       report.p95=[...report.ms].sort((a,b)=>a-b)[47];
       assert.ok(report.p95<=200);
       report.passed=true;return;
     }
     if(!live&&setupSmoke.controls){
       await require('./phase3-controls.cjs')({window,ev,wait,call,dialog,goal,task,conversations,report,save,smokeFile,axePath:setupSmoke.axePath});
       return;
     }
     const started=performance.now();
     const reply=await call({action:'goal-submit',text:goal,requestId:randomUUID(),...(route==='mixed'?{}:{pin:route})});
     run.elapsed=Math.round(performance.now()-started);
     const [receipt,prior]=await call({action:'goal-history'});
     const steps=receipt?.steps||[];
     run.workers=steps.map(({n,started,finished,outcome})=>({n,started,finished,status:outcome.status,ms:outcome.adapterMs,bytes:outcome.requestBytes,overlap:outcome.overlapMs}));
     run.status=receipt?.state||'blocked';
     save();
     assert.ok(run.approved&&run.status==='complete'&&reply.conversation?.turn.status==='complete');
     assert.equal(steps.length,expected);
     assert.ok(steps.every(s=>s.kind==='worker'&&s.outcome.status==='verified'));
     assert.equal(steps.some(s=>s.outcome.overlapMs>0),route==='mixed');
     const plan=conversations.get(id).draft.plan;
     assert.equal(plan.tasks.length,6);
     for(const item of plan.tasks)for(const parent of item.dependsOn){
       const lease=key=>{
         const n=[1,2,3,4,9,10][Number(key.split('-')[1])-1];
         const step=steps.find(s=>s.n===n)||(expected===1&&prior.steps.find(s=>s.n===n));
         assert.equal(step.outcome.status,'verified');
         return step;
       };
       assert.ok(lease(parent).finished<=lease(item.id).started);
     }
     await wait('document.querySelector("#main-tab-Changes")&&!document.querySelector("#main-tab-Changes").disabled');
     await ev('document.querySelector("#main-tab-Changes").click();true');
     await delay(500);
     writeFileSync(smokeFile+'.'+route+'.png',(await wc.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());
   }
   report.passed=true;
 }catch(error){report.error=(!live?String(error.message).slice(0,180):error.name)+' '+error.stack?.split('\n').find(line=>line.includes('inventory-smoke.cjs'));}
 finally{save();dialog.showMessageBox=old;app.quit();}
};
