const {writeFileSync}=require('node:fs');
const {setTimeout:delay}=require('node:timers/promises');
const assert=require('node:assert/strict');
module.exports=async({window,app,dialog,smokeFile,setupSmoke:s,conversations})=>{
 const wc=window.webContents,ev=code=>wc.executeJavaScript(code,true),row=()=>conversations.get(s.id);
 const report={packaged:app.isPackaged,dialogs:0,resume:s.resume};
 const wait=async expr=>{
   const stop=Date.now()+160000;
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

   async function send(goal,kind){
    const start=Date.now(),revision=row().revision;
    await compose(goal);
    await click('.send-button:enabled');
    while((row().revision===revision||row().delivery?.state==='running')&&row().turn?.status!=='error'&&Date.now()-start<155000)await delay(100);
    await wait('document.querySelector("[aria-label=Delivery")?.innerText.includes("Open app")&&'+
      'document.querySelector("#composer").value===""');
    assert.equal(row().delivery.state,'complete',row().delivery.stage);
    assert.equal(row().draft.appContract.kind,kind);
    const {attempts,corrected,revision:hash}=row().draft.appContract;report[kind]={attempts,corrected,hash};
    await click('[aria-label=Delivery] .primary');
    const windows=require('electron').BrowserWindow;
    let preview;
    for(let i=0;i<100&&!preview;i++){
      await delay(100);
      preview=windows.getAllWindows().find(w=>w.webContents.getURL().startsWith('rivytt-preview:')&&!w.webContents.isLoading());
    }
    assert.ok(preview,'Missing verified preview');
    assert.equal(await preview.webContents.executeJavaScriptInIsolatedWorld(999,[{code:'!!document.getElementById('+JSON.stringify(kind==='tip'?'calculate':kind==='ledger'?'save':'export')+')'}]),true);
    preview.destroy();
    if(kind==='ledger')assert.match(report.ledger.corrected,/combined filters/);
   }
   if(s.repair){
    await compose(s.goal);await click('.send-button:enabled');
    await click('[aria-label="Permission"] .primary');
    await wait('document.querySelector("[aria-label=Delivery]")?.innerText.includes("View changes")');
    assert.equal(row().delivery.state,'complete');
    report.repair=row().delivery.commit;
   }else await send(s.goal,s.kind);
   if(s.kind==='ledger'){await send('Add CSV export.','ledger-csv');assert.equal(row().messages.filter(m=>m.role==='user').length,2);}
   report.passed=true;
 }catch(error){report.error=error.message;report.state=row().turn?.stage;report.detail=await ev('document.body.innerText.slice(-800)');}
 writeFileSync(smokeFile,JSON.stringify(report));app.exit();
};
