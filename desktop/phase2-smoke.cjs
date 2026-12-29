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

   async function send(goal,kind){
    await compose(goal);
    await click('.send-button:enabled');
    await wait('document.querySelector("[aria-label=Delivery]")?.innerText.includes("Open app")&&'+
      'document.querySelector("#composer").value===""');
    assert.equal(row().delivery.state,'complete');
    assert.equal(row().draft.appContract.kind,kind);
    report[kind]=row().draft.appContract;
    if(kind==='ledger')assert.match(report.ledger.corrected,/combined filters/);
   }
   await send(s.goal,s.kind);
   report.passed=true;
 }catch(error){report.error=error.message;report.state=row().turn?.stage;report.detail=await ev('document.body.innerText.slice(-800)');}
 writeFileSync(smokeFile,JSON.stringify(report));app.exit();
};
