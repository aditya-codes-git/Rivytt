const {writeFileSync,readFileSync}=require('node:fs');
const {existsSync,readdirSync}=require('node:fs');
const {join,dirname}=require('node:path');
const assert=require('node:assert/strict');
const {setTimeout:delay}=require('node:timers/promises');
module.exports=async({window,dialog,app,smokeFile,setupSmoke,conversations})=>{
 const wc=window.webContents,ev=code=>wc.executeJavaScript(code,true);
 const resume=process.env.RIVYTT_LIVE_EXPENSE==='resume';
 const live=resume||process.env.RIVYTT_LIVE_EXPENSE==='once';
 const wait=async code=>{
   const stop=Date.now()+(live?220000:15000);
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
   if(live){
     assert.ok(app.isPackaged);
     assert.equal(profiles[0].provider,'antigravity');
     assert.equal(profiles[0].launcher.args.length,0);
     assert.deepEqual(readdirSync(row().project),[]);
     if(resume){assert.ok(row().run);assert.equal(row().messages[0].text,prompt);}else assert.equal(row().messages.length,0);
   }else assert.ok(profiles[0].launcher.args.includes('--chat-review'));
   assert.equal(row().project,join(root,'safe-project'));
   if(!resume)row().title='New task';
   conversations.save();
   let count=resume?1:0;
   dialog.showMessageBox=async(_,options)=>{
     if(live){
       if(count===1&&existsSync(smokeFile+'.reviewed')&&['Create this private run?','Confirm private publication decision?','Apply verified changes to your folder?'].includes(options.message))return {response:0};
       assert.match(options.message,/^Allow change with /);
       assert.equal(++count,1);
       return {response:0};
     }
     assert.match(options.message,/Allow change with Fixture Google/);
     return {response:++count===1?1:0};
   };
   await click('.project-group nav button:enabled');
   if(resume){
     const task=row().draft.plan.tasks[0];
     assert.equal(readFileSync(smokeFile+'.reviewed','utf8').trim(),require('node:crypto').createHash('sha256').update(JSON.stringify(task)).digest('hex'));
     await require('./expense-flow.cjs')({ev,wait,click,task,report,project:row().project,smokeFile,resume});
     report.passed=true;
     return;
   }
   await click('.empty-thread-actions button[aria-label="Try Auto"]:enabled');
   await ev('document.querySelector("#composer").focus();true');
   await wc.insertText(prompt);
   await wait('document.querySelector("#mode").value==="auto"');
   await wait('document.querySelector(".auto-goal strong")?.textContent==="Change"');
   await click('.send-button:enabled');
   if(live){
     await wait('document.querySelector(".message.user")');
     await wait(value+'===""');
     await wait('document.querySelector("#composer:enabled")&&document.querySelector(".message.assistant:not(:has(.thinking))")');
     const task=row().draft?.plan?.tasks[0];
     if(!task)throw Error(row().messages.at(-1)?.text.slice(0,200)||'No draft');
     assert.deepEqual(readdirSync(row().project),[]);
     writeFileSync(smokeFile+'.draft',JSON.stringify(task));
     const deadline=Date.now()+240000;
     while(!existsSync(smokeFile+'.reviewed')){
       if(Date.now()>deadline)throw Error('Awaiting independent review');
       await delay(300);
     }
     assert.equal(readFileSync(smokeFile+'.reviewed','utf8').trim(),require('node:crypto').createHash('sha256').update(JSON.stringify(task)).digest('hex'));
     await require('./expense-flow.cjs')({ev,wait,click,task,report,project:row().project,smokeFile});
     report.passed=true;
     return;
   }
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
   assert.match(report.failure,/Antigravity stopped before sending a final response/);
   assert.equal(report.pending,'pending');
   await delay(350);
   writeFileSync(smokeFile+'.png',(await wc.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());
   await click('.expand-prompt');
   assert.equal(await ev('document.querySelector(".message.user .message-text").textContent'),prompt);
   await click('.reply-actions button');
   await wait(value+'==='+JSON.stringify(prompt));
   assert.equal(row().messages.length,2);
   report.passed=true;
 }catch(e){report.error=e.message;report.visible=await ev('document.body.innerText.slice(-900).replace(/[^ ]+@[^ ]+/g,"account")');}
 finally{dialog.showMessageBox=original;writeFileSync(smokeFile,JSON.stringify(report));app.quit();}
};
