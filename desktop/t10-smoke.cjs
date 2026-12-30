const assert=require('node:assert/strict');
const {BrowserWindow}=require('electron');
const {readFileSync,readdirSync,writeFileSync}=require('node:fs');
const {join}=require('node:path');
const {setTimeout:delay}=require('node:timers/promises');
module.exports=async({window,dialog,app,smokeFile,setupSmoke,conversations})=>{
 const phases=[],approvals=[];
 const old=dialog.showMessageBox;
 dialog.showMessageBox=async(_owner,options)=>{approvals.push(options.message);return {response:0};};
 const ev=code=>window.webContents.executeJavaScript(code,true);
 async function wait(view,code,seconds=32){
   const deadline=Date.now()+seconds*1000;
   while(Date.now()<deadline){
     try{if(await view.webContents.executeJavaScript('Boolean('+code+')'))return;}
     catch(error){if(!error.message.includes('Render frame was disposed'))throw error;}
     await delay(90);
   }
   throw Error('T10 deadline '+code+' · '+(await view.webContents.executeJavaScript('document.body.innerText')).slice(-600));
 }
 const command=(id,op,data)=>ev('window.rivyttDesktop.workspace('+JSON.stringify({version:1,action:'dev',id,op,...data})+')');
 const terminal=(id,action,data)=>ev('window.rivyttDesktop.workspace('+JSON.stringify({version:1,id,action,...data})+')');
 const clickButton=async label=>{
   const match='[...document.querySelectorAll("button")].find(button=>button.textContent.trim()==='+JSON.stringify(label)+'&&!button.disabled)';
   await wait(window,match);await ev('('+match+').click();true');
 };
 const openTask=async label=>{
   const target='[...document.querySelectorAll(".project-group nav button")].find(button=>button.title==='+JSON.stringify(label)+'&&!button.disabled)';
   await wait(window,target);await ev('('+target+').click();true');
   await wait(window,'document.querySelector("h1")?.textContent==='+JSON.stringify(label)+'&&!document.querySelector("#composer")?.disabled');
 };
 async function preview(){
   for(let i=0;i<500;i++){
     const view=BrowserWindow.getAllWindows().find(view=>view!==window&&view.webContents.getURL().startsWith('rivytt-preview:'));
     if(view)return view;
     await delay(100);
   }
   throw Error('No checked Browser preview');
 }
 async function shot(view,suffix){
   let error;
   for(let attempt=0;attempt<3;attempt++){
     if(view!==window){view.showInactive();await view.webContents.executeJavaScript('document.body.offsetHeight');}
     await delay(500);
     try{writeFileSync(smokeFile+'.'+suffix+'.png',(await view.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());return;}
     catch(cause){error=cause;}
   }
   throw error;
 }
 async function expense(view,description,amount){
   await view.webContents.executeJavaScript(`(()=>{const fields=document.querySelectorAll('input');const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
   for(const [index,value] of ${JSON.stringify([[0,description],[1,amount]])}){set.call(fields[index],value);fields[index].dispatchEvent(new Event('input',{bubbles:true}));}return true})()`);
   await delay(150);await view.webContents.executeJavaScript("document.querySelector('form').requestSubmit();true");
   await wait(view,'document.body.innerText.includes('+JSON.stringify(description)+')');
 }
 try{
   await openTask('Empty expense folder');
   await ev('document.querySelector("#composer").focus();true');
   assert.equal(await ev('document.activeElement.id'),'composer');
   assert.equal(await ev('document.querySelector("#mode").value'),'auto');
   await ev('document.querySelector("#composer").focus();true');
   await window.webContents.insertText('Build an expense tracker using React and SQLite');
   await ev('document.querySelector(".composer-area").requestSubmit();true');
   const page=await preview();
   await wait(page,'document.querySelector("h1")?.textContent==="Expense tracker"');
   await expense(page,'Lunch','12.34');
   await expense(page,'Tea','2.66');
   await command(setupSmoke.blank,'restart');
   await delay(600);await page.webContents.reload();
   await wait(page,'document.body.innerText.includes("Lunch")&&document.body.innerText.includes("Total $15.00")');
   const tree=await command(setupSmoke.blank,'tree');
   const source=tree.files.find(file=>file.path==='src/Expenses.jsx');
   if(setupSmoke.repairOnly){
     const id=setupSmoke.blank;
     const start=await command(id,'status');
     const broken=source.text.replace('event.preventDefault();','event.preventDefault();\n   if(innerWidth<500){setNotice("Mobile submission blocked");return;}');
     await command(id,'save',{path:source.path,text:broken,revision:tree.revision});
     await shot(page,'before');
     await ev('document.querySelector("#composer").focus();true');
     await window.webContents.insertText('Fix mobile Add expense button, expect Saved.');
     await ev('document.querySelector(".composer-area").requestSubmit();true');
     await wait(window,'document.body.innerText.includes("Private repair verified")||document.querySelector(".notice.error")',110);
     assert.equal(await ev('document.querySelector(".notice.error")?.textContent??null'),null);
     await clickButton('Review repair');
     await wait(window,'document.activeElement.getAttribute("aria-label")==="Verified private repair"');
     const {repair}=await command(id,'status');
     assert.match(repair.evidence[0],/Mobile 392px failed.*Desktop 1280px passed/);
     assert.match(repair.evidence[1],/Mobile 392px passed.*Desktop 1280px passed/);
     assert.equal((await command(id,'tree')).files.find(file=>file.path===source.path).text,broken);
     await assert.rejects(command(id,'repair-apply',{revision:'0'.repeat(64)}),/Review the current repair/);
     await ev('document.querySelector("[aria-label=\\"Verified private repair\\"] summary").click();true');
     await shot(window,'repair-review');
     await clickButton('Apply to private workspace');
     await wait(window,'!document.body.innerText.includes("Apply to private workspace")&&!document.body.innerText.includes("Review repair")');
     assert.equal((await command(id,'status')).instance,start.instance);
     assert.equal((await command(id,'tree')).files.find(file=>file.path===source.path).text,source.text);
     await wait(page,'document.body.innerText.includes("Lunch")&&document.body.innerText.includes("Total $15.00")');
     assert.doesNotMatch(readFileSync(join(require('node:path').dirname(smokeFile),'capture'),'utf8'),/Lunch|Tea|server\.cjs|styles\.css/);
     assert.equal(approvals.filter(text=>text.includes('to repair the private expense preview')).length,1);
     assert.deepEqual(readdirSync(setupSmoke.empty),[]);
     await shot(page,'repaired');
     await command(id,'stop');
     phases.push('mobile repair checked in an isolated build, explicitly applied to the same lease with SQLite rows preserved');
     writeFileSync(smokeFile,JSON.stringify({passed:true,packaged:app.isPackaged,phases,approvals},null,2));
     app.quit();return;
   }
   await command(setupSmoke.blank,'save',{path:source.path,text:source.text.replace('Expense tracker','Private expense ledger'),revision:tree.revision});
   await wait(page,'document.querySelector("h1")?.textContent==="Private expense ledger"&&document.body.innerText.includes("Total $15.00")');
   await shot(page,'empty-expense');
   await command(setupSmoke.blank,'renew');
   assert.deepEqual(readdirSync(setupSmoke.empty),[]);
   await command(setupSmoke.blank,'stop');
   const {text,requestId}=conversations.get(setupSmoke.blank).messages.find(message=>message.role==='user');
   const replay=await terminal(setupSmoke.blank,'goal-submit',{text,requestId});
   assert.match(replay.reason,/workspace stopped/);
   assert.equal((await command(setupSmoke.blank,'status')).ready,false);
   phases.push('typed request, private SQLite restart and hot component reload');

   await openTask('Multi-package fixture');
   await command(setupSmoke.existing,'stack');
   const second=await preview();
   await wait(second,'document.querySelector("h1")?.textContent==="Project expenses"');
   assert.doesNotMatch(await second.webContents.executeJavaScript('document.body.innerText'),/Lunch/);
   await expense(second,'Train','21.05');
   await command(setupSmoke.existing,'restart');
   await delay(600);await second.webContents.reload();
   await wait(second,'document.body.innerText.includes("Train")&&document.body.innerText.includes("Total $21.05")');
   await shot(second,'multi-package');
   await ev(`document.querySelector('button[aria-label="Show inspector"]')?.click();true`);
   await clickButton('Terminal');
   await clickButton('Add terminal');
   await wait(window,'document.querySelector(".task-terminal")?.innerText.includes("Terminal 2")');
   const term=await terminal(setupSmoke.existing,'term-status');
   const two=term.shells[0].key;
   await terminal(setupSmoke.existing,'term-write',{key:term.key,data:"echo shared-fixture > shared.txt\r"});
   await delay(200);
   await terminal(setupSmoke.existing,'term-write',{key:two,data:"cat shared.txt\r"});
   for(let i=0;i<20;i++){
     if((await terminal(setupSmoke.existing,'term-read',{key:two,cursor:0})).text.includes('shared-fixture'))break;
     await delay(100);
   }
   assert.match((await terminal(setupSmoke.existing,'term-read',{key:two,cursor:0})).text,/shared-fixture/);
   await shot(window,'terminals');
   await clickButton('Close terminal');
   await wait(window,'!document.querySelector(".task-terminal")?.innerText.includes("Terminal 2")');
   assert.equal((await terminal(setupSmoke.existing,'term-status')).key,term.key);
   assert.equal((await second.webContents.executeJavaScript('document.querySelector("strong")?.textContent')),'Total $21.05');
   phases.push('two terminal tabs share files and closing one preserves the preview');
   await ev('window.rivyttDesktop.workspace('+JSON.stringify({version:1,action:'context-revoke',id:setupSmoke.existing})+')');
   assert.ok(second.isDestroyed());
   assert.match(readFileSync(join(setupSmoke.project,'src/Expenses.jsx'),'utf8'),/Project expenses/);
   assert.equal(approvals.filter(title=>title.includes('Prepare approved')).length,0);
   phases.push('offline locked multi-package profile, isolated data and revocation');
   await openTask('Native Vite HMR');
   await command(setupSmoke.hot,'vite-hot');
   const hot=await preview();
   await wait(hot,'document.querySelector("h1")?.textContent==="Private hot counter"');
   await hot.webContents.executeJavaScript('window.marker=Date.now();document.querySelector("button").click();true');
   const marker=await hot.webContents.executeJavaScript('window.marker');
   const hotTree=await command(setupSmoke.hot,'tree');
   const module=hotTree.files.find(file=>file.path==='main.ts');
   await command(setupSmoke.hot,'save',{path:module.path,text:module.text.replace('Private hot counter','Module updated in place'),revision:hotTree.revision});
   await wait(hot,'document.querySelector("h1")?.textContent==="Module updated in place"');
   assert.equal(await hot.webContents.executeJavaScript('window.marker'),marker,'Module edit replaced the document');
   const cssTree=await command(setupSmoke.hot,'tree');
   await command(setupSmoke.hot,'save',{path:'styles.css',text:'body{color:rgb(20,40,60);font:20px system-ui;padding:2rem}',revision:cssTree.revision});
   await wait(hot,'getComputedStyle(document.body).color==="rgb(20, 40, 60)"');
   assert.equal(await hot.webContents.executeJavaScript('window.marker'),marker,'CSS edit replaced the document');
   assert.equal(await hot.webContents.executeJavaScript('document.querySelector("button").textContent'),'Count 1');
   await shot(hot,'vite-hmr');
   await command(setupSmoke.hot,'stop');
   phases.push('native Vite module and CSS HMR preserved the document and count');

   await openTask('Next.js Pages fixture');
   await command(setupSmoke.next,'next');
   const next=await preview();
   await wait(next,'document.querySelector("h1")?.textContent==="Next.js private preview"');
   await wait(next,'window.next?.router?.isReady',12);
   await next.webContents.executeJavaScript('document.querySelector("button").click();true');
   await wait(next,'document.querySelector("button")?.textContent==="Count 1"');
   await shot(next,'next-pages');
   assert.deepEqual(readdirSync(setupSmoke.nextPath),[]);
   await command(setupSmoke.next,'stop');
   phases.push('Next.js static export hydrated and responded in the installed browser');
   writeFileSync(smokeFile,JSON.stringify({passed:true,packaged:app.isPackaged,phases,approvals},null,2));app.quit();
 }catch(error){
   writeFileSync(smokeFile,JSON.stringify({passed:false,error:error.stack,phases,approvals},null,2));
   await shot(window,'failure').catch(()=>{});process.exitCode=1;app.quit();
 }finally{dialog.showMessageBox=old;}
};
