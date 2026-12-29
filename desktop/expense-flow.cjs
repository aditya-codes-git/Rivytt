const {BrowserWindow}=require('electron');
const {readdirSync,writeFileSync,readFileSync}=require('node:fs');
const {join}=require('node:path');
const assert=require('node:assert/strict');
module.exports=async({ev,wait,click,task,report,project,smokeFile,resume})=>{
 const button=name=>'[...document.querySelectorAll("button:enabled")].find(b=>b.textContent.trim()==='+JSON.stringify(name)+'&&b.getClientRects().length)';
 async function press(name){
   writeFileSync(smokeFile+'.stage',name);
   await wait(button(name));
   await ev(button(name)+'.click();true');
 }
 const fill=(selector,text)=>ev(`(()=>{const el=document.querySelector('${selector}');Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,${JSON.stringify(text)});el.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
 if(!resume){
   await press('Approve plan & create run');
   await press('Start work');
   await wait('document.querySelector(".worker-row[data-state=passed]")');
 }
 await click('#main-tab-Changes');
 await press('Review '+task.id);
 await wait('document.querySelector(".modal .diff")');
 let pages=1;
 while(await ev('Boolean('+button('Next diff page')+')')){
   const before=await ev('document.querySelector(".modal .diff").textContent');
   await press('Next diff page');
   await wait('document.querySelector(".modal .diff").textContent!=='+JSON.stringify(before));
   if(++pages>20)throw Error('Unexpected starter diff size');
 }
 report.pages=pages;
 await fill('.modal form input:not([type=checkbox])','Rivytt live fixture review');
 await fill('.modal form textarea','Reviewed the four generated files against the requested local expense workflow. Browser interaction tests follow publication.');
 await click('.modal input[type=checkbox]:enabled');
 await press('Approve review');
 await wait('!document.querySelector(".modal .diff")');
 await click('#main-tab-Chat');
 await press('Start work');
 await press('Approve private publication');
 await wait('!('+button('Approve private publication')+')');
 await press('Start work');
 await wait('document.querySelector(".execution-card h2")?.textContent==="Verified result published"');
 await press('Preview browser app');
 await wait('document.querySelector("#composer:enabled")');
 const preview=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().startsWith('rivytt-preview:'));
 assert.ok(preview);
 assert.ok(preview.webContents.getLastWebPreferences().sandbox);
 report.preview=await preview.webContents.executeJavaScript('typeof require==="undefined"&&!!document.querySelector("form")');
 assert.ok(report.preview);
 preview.destroy();
 assert.deepEqual(readdirSync(project),[]);
 await press('Apply verified changes to folder');
 await wait('document.querySelector(".success")?.textContent.includes("Verified changes applied")');
 for(const edit of task.edits)assert.equal(readFileSync(join(project,edit.path),'utf8').replaceAll('\r\n','\n'),edit.after.replaceAll('\r\n','\n'));
 report.files=readdirSync(project);
};
