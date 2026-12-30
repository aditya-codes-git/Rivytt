const {writeFileSync}=require('node:fs');
const {setTimeout:delay}=require('node:timers/promises');
const assert=require('node:assert/strict');
module.exports=async({window,app,dialog,smokeFile,setupSmoke:s,conversations})=>{
 const wc=window.webContents,ev=code=>wc.executeJavaScript(code,true),row=()=>conversations.get(s.id);
 const report={packaged:app.isPackaged,dialogs:0,resume:s.resume};
 const wait=async expr=>{
   const stop=Date.now()+(s.live?420000:s.repair?315000:160000);
   while(!await ev('Boolean('+expr+')')){
     if(Date.now()>stop||row().turn?.status==='error'||conversations.rows.some(r=>r.delivery?.state==='attention')||report.dialogs)throw Error(expr);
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
   dialog.showMessageBox=async(_,options)=>{
     if(s.repair==='subset'&&['Apply verified changes to your folder?','Restore folder files from backup?'].includes(options.message))return {response:0};
     report.dialogs++;return {response:1};
   };
   await click('.project-group nav button:enabled');

   async function send(goal,kind){
    const start=Date.now(),revision=row().revision;
    await compose(goal);
    await click('.send-button:enabled');
    while((row().revision===revision||row().delivery?.state==='running')&&row().turn?.status!=='error'&&Date.now()-start<(s.live?410000:155000))await delay(100);
    await wait('document.querySelector("[aria-label=Delivery]")?.innerText.includes("Open app")&&'+
      'document.querySelector("#composer").value===""');
    assert.equal(row().delivery.state,'complete',row().delivery.stage);
    assert.equal(row().draft.appContract.kind?.type||row().draft.appContract.kind,kind);
    if(s.live)assert.equal(row().turn.provider,s.live);
    const {attempts,corrected,revision:hash}=row().draft.appContract;report[kind]={attempts,corrected,hash};
    await click('[aria-label=Delivery] .primary');
    const windows=require('electron').BrowserWindow;
    let preview;
    for(let i=0;i<100&&!preview;i++){
      await delay(100);
      preview=windows.getAllWindows().find(w=>w.webContents.getURL().startsWith('rivytt-preview:')&&!w.webContents.isLoading());
    }
    assert.ok(preview,'Missing verified preview');
    const control=kind==='behavior'?'!!document.querySelector("button")':'!!document.getElementById('+JSON.stringify(kind==='tip'?'calculate':kind==='ledger'?'save':'export')+')';
    assert.equal(await preview.webContents.executeJavaScriptInIsolatedWorld(999,[{code:control}]),true);
    preview.destroy();
    if(kind==='behavior')assert.match(report.behavior.corrected,/expected result missing/);
    if(!s.live&&kind==='ledger')assert.match(report.ledger.corrected,/combined filters/);
   }
   if(s.repair){
    await compose(s.goal);await click('.send-button:enabled');
    await click('[aria-label="Permission"] .primary');
    await wait('document.querySelector("[aria-label=Delivery]")?.innerText.includes("View changes")');
    assert.equal(row().delivery.state,'complete');
    report.repair=row().delivery.commit;
    if(s.repair==='subset'){
     const selector='[aria-label=Delivery] details.local-editor';
     await click(selector+' > summary');
     await click(selector+' input[type=checkbox]:nth-of-type(1)');
     await click(selector+' button:enabled');
     await wait('document.body.innerText.includes("Checking selected files against")||document.querySelector("[aria-label=Delivery] [role=alert]")');
     assert.equal(await ev('document.querySelector("[aria-label=Delivery] [role=alert]")?.innerText||""'),'');
     await wait('document.querySelector("[aria-label=Delivery]")?.innerText.includes("Apply to folder")');
     const next=conversations.rows.find(r=>r.id!==s.id&&r.draft?.localSelection);
     assert.ok(next?.delivery?.commit&&next.delivery.commit!==report.repair);
     assert.deepEqual(next.draft.localSelection.writePaths,['cost.cjs']);
     await wait('document.querySelector("[aria-label=Delivery] .actions > button:last-child:enabled")');
     await click('[aria-label=Delivery] .actions > button:last-child');
     await wait('document.querySelector("[aria-label=Delivery]")?.innerText.includes("Restore backup")');
     assert.equal(require('node:fs').readFileSync(require('node:path').join(next.project,'label.cjs'),'utf8'),"module.exports='ticket';");
     assert.equal(require('node:fs').readFileSync(require('node:path').join(next.project,'cost.cjs'),'utf8'),'module.exports=n=>n*3;');
     await click('[aria-label=Delivery] .actions > button:last-child:enabled');
     await wait('document.body.innerText.includes("Original files restored")');
     report.subset=next.delivery.commit;
    }
   }else await send(s.goal,s.kind);
   if(s.kind==='ledger'){await send('Add CSV export.','ledger-csv');assert.equal(row().messages.filter(m=>m.role==='user').length,2);}
   report.passed=true;
 }catch(error){report.error=error.message;report.state=row().turn?.stage;if(!s.live)report.detail=await ev('document.body.innerText.slice(-800)');}
 writeFileSync(smokeFile,JSON.stringify(report));app.exit();
};
