const {writeFileSync,readdirSync}=require('node:fs');
const assert=require('node:assert/strict');
const {setTimeout:delay}=require('node:timers/promises');
module.exports=async({window,dialog,app,smokeFile,setupSmoke,conversations})=>{
 const wc=window.webContents,ev=code=>wc.executeJavaScript(code,true);
 const row=()=>conversations.get(setupSmoke.id);
 const report={packaged:app.isPackaged,dialogs:0};
 const wait=async code=>{
   const stop=Date.now()+95000;
   while(!await ev('Boolean('+code+')')){
     if(Date.now()>stop||row().delivery?.state==='attention'||row().turn?.status==='error'||report.dialogs)throw Error(code);
     await delay(100);
   }
 };
 try{
   if(!setupSmoke.resume)assert.deepEqual(readdirSync(row().project),[]);
   dialog.showMessageBox=async()=>{report.dialogs++;return {response:1};};
   await wait('document.querySelector(".project-group nav button:enabled")');
   await ev('document.querySelector(".project-group nav button:enabled").click();true');
   if(!setupSmoke.resume){
   await wait('document.querySelector("#composer:enabled")&&document.querySelector("#mode").value==="auto"');
   await ev('document.querySelector("#composer").focus();true');
   const prompt=`Build a complete personal expense tracker from scratch.

The app should let me:
- Add an expense with an amount, category, date, and optional note.
- Edit and delete expenses.
- See total spending and spending by category.
- Filter expenses by category and date range.
- Keep my data after closing and reopening the app.

Make it responsive for desktop and mobile. Use a clean, polished interface with clear empty states and validation. It should run locally without an API key or external account.

Choose an appropriate stack. Create the files, run the app, and test the main flows. Fix any failures you find. Show me the result and explain how to run it. Ask me only if you need a decision you cannot reasonably make yourself.`;
 await wc.insertText(setupSmoke.expense?prompt:'Build a counter website from scratch.');
   await wait('document.querySelector(".send-button:enabled")');
   await ev('document.querySelector(".send-button:enabled").click();true');
   if(setupSmoke.restart){
     await wait('document.querySelector("[aria-label=Delivery]")?.innerText.includes("Checking changes")');
     writeFileSync(smokeFile,JSON.stringify({restart:true,dialogs:report.dialogs}));app.exit();return;
   }
   }
   await wait('document.querySelector("[aria-label=Delivery]")?.innerText.includes("Open app")');
   await wait('!document.querySelector(".sr-only[role=status]")?.textContent.includes("attention")');
   assert.equal(await ev('document.querySelector("[aria-label=Delivery] .primary").getBoundingClientRect().bottom<=document.querySelector("#main-panel-Chat").getBoundingClientRect().bottom+1'),true);
   assert.equal(report.dialogs,0);
   assert.equal(await ev('document.querySelector("#composer").value'),'');
   report.files=readdirSync(row().project);
   assert.equal(report.files.length,5);
   assert.equal(row().messages.filter(m=>m.role==='user').length,1);
   await ev('document.querySelector("[aria-label=Delivery] .primary").click();true');
   let preview;
   for(let i=0;i<60&&!preview;i++){
     await delay(100);
     preview=require('electron').BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().startsWith('rivytt-preview:'));
   }
   assert.ok(preview);
   const check=s=>preview.webContents.executeJavaScript(s);
   if(setupSmoke.expense){
     assert.equal(await check('document.querySelector("#amount").value="42";document.querySelector("#category").value="Food";document.querySelector("#save-btn").click();document.querySelector("#count").textContent'),'1 expense');
     await preview.loadURL(preview.webContents.getURL());
     assert.match(await check('document.querySelector("#total").textContent'),/42/);
     report.expense=true;
   }else{
   assert.equal(await check('document.querySelector("#add").click();document.querySelector("output").textContent'),'1');
   await preview.loadURL(preview.webContents.getURL());
   assert.equal(await check('document.querySelector("output").textContent'),'1');
   }
   preview.destroy();
   report.resumed=!!setupSmoke.resume;report.passed=true;
 }catch(error){report.error=error.message;report.stage=row().delivery?.stage;report.text=await ev('document.body.innerText.slice(-600)');}
 writeFileSync(smokeFile,JSON.stringify(report));app.exit();
};
