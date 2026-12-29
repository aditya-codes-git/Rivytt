const {writeFileSync,readFileSync}=require('node:fs');
const {join,dirname}=require('node:path');
const assert=require('node:assert/strict');
const {setTimeout:delay}=require('node:timers/promises');
module.exports=async({window,dialog,app,smokeFile,setupSmoke,conversations})=>{
 const wc=window.webContents,ev=code=>wc.executeJavaScript(code,true);
 const wait=async code=>{
   const stop=Date.now()+15000;
   while(!await ev('Boolean('+code+')')){
     if(Date.now()>stop)throw Error(code);
     await delay(50);
   }
 };
 const click=async selector=>{
   const el='document.querySelector('+JSON.stringify(selector)+')';
   await wait(el);
   await ev(el+'.click();true');
 };
 const prompt=`Build a complete personal expense tracker from scratch.

The app should let me:
- Add an expense with an amount, category, date, and optional note.
- Edit and delete expenses.
- See total spending and spending by category.
- Filter expenses by category and date range.
- Keep my data after closing and reopening the app.

Make it responsive for desktop and mobile. Use a clean, polished interface with clear empty states and validation. It should run locally without an API key or external account.

Choose an appropriate stack. Create the files, run the app, and test the main flows. Fix any failures you find. Show me the result and explain how to run it. Ask me only if you need a decision you cannot reasonably make yourself.`;
 const original=dialog.showMessageBox;
 const row=()=>conversations.get(setupSmoke.id);
 const value='document.querySelector("#composer").value';
 const report={packaged:app.isPackaged};
 try{
   const root=dirname(smokeFile);
   const profiles=Object.values(JSON.parse(readFileSync(join(root,'smoke-user-data','profiles.json'))));
   assert.equal(profiles.length,1);
   assert.ok(profiles[0].launcher.args.includes('--chat-review'));
   assert.equal(row().project,join(root,'safe-project'));
   row().title='New task';
   conversations.save();
   let count=0;
   dialog.showMessageBox=async(_,options)=>{
     assert.match(options.message,/Allow change with Fixture Google/);
     return {response:++count===1?1:0};
   };
   await click('.project-group nav button:enabled');
   await click('.empty-thread-actions button[aria-label="Try Auto"]:enabled');
   await ev('document.querySelector("#composer").focus();true');
   await wc.insertText(prompt);
   await wait('document.querySelector("#mode").value==="auto"');
   await wait('document.querySelector(".auto-goal strong")?.textContent==="Change"');
   await click('.send-button:enabled');
   await wait('document.body.innerText.includes("Canceled. Nothing sent.")');
   assert.equal(await ev(value),prompt);
   assert.equal(row().messages.length,0);
   await click('.send-button:enabled');
   await wait('document.querySelector(".message.user")');
   await wait(value+'===""');
   report.pending=row().messages.at(-1).status;
   await wait('document.querySelector(".reply-actions button")');
   assert.equal(await ev(value),'');
   assert.ok(!await ev('localStorage.getItem("rivytt-draft:"+ '+JSON.stringify(setupSmoke.id)+')'));
   assert.equal(count,2);
   report.failure=row().messages.at(-1).text;
   assert.match(report.failure,/Invalid Antigravity response/);
   assert.equal(report.pending,'pending');
   await delay(350);
   writeFileSync(smokeFile+'.png',(await wc.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());
   await click('.expand-prompt');
   assert.equal(await ev('document.querySelector(".message.user .message-text").textContent'),prompt);
   await click('.reply-actions button');
   await wait(value+'==='+JSON.stringify(prompt));
   assert.equal(row().messages.length,2);
   report.passed=true;
 }catch(e){report.error=e.message;report.visible=await ev('document.body.innerText.slice(-900)');}
 finally{dialog.showMessageBox=original;writeFileSync(smokeFile,JSON.stringify(report));app.quit();}
};
