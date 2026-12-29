const {writeFileSync}=require('node:fs');
const {setTimeout:delay}=require('node:timers/promises');
const assert=require('node:assert/strict');
module.exports=async({window,app,dialog,smokeFile,setupSmoke:s,conversations})=>{
 const wc=window.webContents,ev=code=>wc.executeJavaScript(code,true),row=()=>conversations.get(s.id);
 const report={packaged:app.isPackaged,dialogs:0,resume:s.resume};
 const wait=async expr=>{
   const stop=Date.now()+75000;
   while(!await ev('Boolean('+expr+')')){
     if(Date.now()>stop||row().turn?.status==='error'||row().delivery?.state==='attention'||report.dialogs)throw Error(expr);
     await delay(60);
   }
 };
 const click=async selector=>{
   const expr='document.querySelector('+JSON.stringify(selector)+')';
   await wait(expr);
   await ev(expr+'.click();true');
 };
 const compose=async text=>{await click('#composer:enabled');await wc.insertText(text);};
 try{
   dialog.showMessageBox=async()=>{report.dialogs++;return {response:1};};
   await click('.project-group nav button:enabled');
   if(!s.resume){
     await compose(s.goal);
     await click('.send-button:enabled');
     await click('[aria-label="Permission"] .primary');
     await wait('document.body.innerText.includes("Request 1 of")');
     assert.equal(await ev('document.querySelector("#composer").value'),'');
     await compose(s.correction);
     await click('.composer-toolbar .primary');
     await wait('document.querySelector("[aria-label=Delivery]")?.innerText.includes("Running independent checks")');
     assert.ok(row().messages.some(m=>m.steered&&m.text===s.correction));
     const events=row().messages.find(m=>m.repair).repair;
     report.stages=events.map(e=>e.stage.split(' · ')[0]);
     assert.ok(events.some(e=>e.stage.startsWith('Candidate 1')&&e.status==='failed'));
     assert.ok(events.some(e=>e.stage.startsWith('Fresh check')&&e.status==='exited'));
   }else{
     await wait('document.querySelector("[aria-label=Delivery]")?.innerText.includes("View changes")');
     assert.equal(row().delivery.state,'complete');
     await click('[aria-label=Delivery] .actions button');
     await wait('document.querySelector("#main-panel-Changes:not([hidden])")');
     report.commit=row().delivery.commit;
     await click('.home-link');
     await wait('document.querySelector(".app").dataset.home==="true"');
     await compose('What is the final cost in cents?');
     await click('.send-button:enabled');
     const standalone='[...document.querySelectorAll("button")].find(b=>b.innerText.trim()==="Send as standalone chat")';
     await wait(standalone);
     await ev(standalone+'.click();true');
     await wait('document.body.innerText.includes("56 cents")&&document.querySelector("#composer:enabled")');
     assert.equal(conversations.rows.find(r=>r.standalone)?.messages.length,2);
     report.standalone=true;
   }
   report.passed=true;
 }catch(error){report.error=error.message;report.state=row().turn?.stage;report.detail=await ev('document.body.innerText.slice(-480)');}
 writeFileSync(smokeFile,JSON.stringify(report));app.exit();
};
