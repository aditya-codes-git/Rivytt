const assert=require('node:assert/strict');
const {BrowserWindow}=require('electron');
const {readFileSync,readdirSync,writeFileSync}=require('node:fs');
const {join}=require('node:path');
const {setTimeout:delay}=require('node:timers/promises');
module.exports=async({window,dialog,app,smokeFile,setupSmoke})=>{
 const phases=[],approvals=[];
 const old=dialog.showMessageBox;
 dialog.showMessageBox=async(_owner,options)=>{approvals.push(options.message);return {response:0};};
 const ev=code=>window.webContents.executeJavaScript(code,true);
 async function wait(view,code,seconds=32){
   const deadline=Date.now()+seconds*1000;
   while(Date.now()<deadline){
     if(await view.webContents.executeJavaScript('Boolean('+code+')'))return;
     await delay(90);
   }
   throw Error('T10 deadline '+code+' · '+(await view.webContents.executeJavaScript('document.body.innerText')).slice(-600));
 }
 const command=(id,op,data)=>ev('window.rivyttDesktop.workspace('+JSON.stringify({version:1,action:'dev',id,op,...data})+')');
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
   await ev('localStorage.setItem('+JSON.stringify('rivytt-auto:'+setupSmoke.blank)+',"on");true');
   await openTask('Empty expense folder');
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
   await command(setupSmoke.blank,'save',{path:source.path,text:source.text.replace('Expense tracker','Private expense ledger'),revision:tree.revision});
   await wait(page,'document.querySelector("h1")?.textContent==="Private expense ledger"&&document.body.innerText.includes("Total $15.00")');
   await shot(page,'empty-expense');
   await command(setupSmoke.blank,'renew');
   assert.deepEqual(readdirSync(setupSmoke.empty),[]);
   await command(setupSmoke.blank,'stop');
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
   await ev('window.rivyttDesktop.workspace('+JSON.stringify({version:1,action:'context-revoke',id:setupSmoke.existing})+')');
   assert.ok(second.isDestroyed());
   assert.match(readFileSync(join(setupSmoke.project,'src/Expenses.jsx'),'utf8'),/Project expenses/);
   assert.equal(approvals.filter(title=>title.includes('Prepare approved')).length,0);
   phases.push('offline locked multi-package profile, isolated data and revocation');
   writeFileSync(smokeFile,JSON.stringify({passed:true,packaged:app.isPackaged,phases,approvals},null,2));app.quit();
 }catch(error){
   writeFileSync(smokeFile,JSON.stringify({passed:false,error:error.stack,phases,approvals},null,2));
   await shot(window,'failure').catch(()=>{});process.exitCode=1;app.quit();
 }finally{dialog.showMessageBox=old;}
};

