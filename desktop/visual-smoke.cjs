const {BrowserWindow,Menu}=require('electron');
const {writeFileSync}=require('node:fs');
const assert=require('node:assert/strict');

module.exports=async({window,dialog,wait,evaluate,id,smokeFile})=>{
 const button=async label=>{
   const code='[...document.querySelectorAll("button:enabled")].find(b=>b.textContent.trim()==='+JSON.stringify(label)+')';
   await wait('!!'+code);await evaluate(code+'.click();true');
 };
 const capture=async name=>writeFileSync(smokeFile+'.'+name+'.png',(await window.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());
 const workspace=(action,data={})=>evaluate('window.rivyttDesktop.workspace('+JSON.stringify({version:1,action,id,...data})+')');
 let confirmed=0;
 dialog.showMessageBox=async(_,options)=>{
   const ok=options.message==='Run private Node server?'||
     options.message==='Ask Fixture Google for a visual fix?'&&options.detail.includes('No screenshot');
   if(ok)confirmed++;
   return {response:ok?0:1};
 };
 await wait('!!document.querySelector(".project-group nav button:enabled")');
 await evaluate('document.querySelector(".project-group nav button:enabled").click();true');
 await wait('!!document.querySelector("#composer:enabled")');
 await button('Browser');await button('Start Node server');
 await wait('document.body.innerText.includes("Node server running")');
 const preview=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().startsWith('rivytt-preview://'));
 assert.ok(preview);
 try{
   const wc=preview.webContents;
   wc.setBackgroundThrottling(false);preview.restore();preview.show();wc.invalidate();
   const {key}=await workspace('term-status');
   await workspace('term-write',{key,data:"echo 'button{font-size:28px}' > styles.css\r"});
   for(let i=0;i<60;i++){
     if(await wc.executeJavaScript("getComputedStyle(document.querySelector('button')).fontSize==='28px'").catch(()=>false))break;
     await new Promise(r=>setTimeout(r,200));
   }
   assert.equal(await wc.executeJavaScript("getComputedStyle(document.querySelector('button')).fontSize"),'28px');
   await workspace('term-write',{key,data:"echo -n 'button{font-size:24px}' > styles.css\r"});
   for(let i=0;i<60;i++){
     if(await wc.executeJavaScript("getComputedStyle(document.querySelector('button')).fontSize==='24px'").catch(()=>false))break;
     await new Promise(r=>setTimeout(r,200));
   }
   assert.equal(await wc.executeJavaScript("getComputedStyle(document.querySelector('button')).fontSize"),'24px');
   let select;
   const original=Menu.buildFromTemplate;
   try{
     Menu.buildFromTemplate=items=>({popup(){select=items[0].click;}});
     wc.emit('context-menu',{}, {x:16,y:16});
   }finally{Menu.buildFromTemplate=original;}
   await new Promise(r=>setTimeout(r,400));
   await select();
   await wait('document.body.innerText.includes("Test click")');
   await evaluate('(()=>{const c=document.querySelector("input[maxlength=\\"120\\"]");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(c,"Updated");c.dispatchEvent(new Event("input",{bubbles:true}));return true})()');
   await button('Test click');await wait('document.body.innerText.includes("Expected text missing")');
   await capture('failed');await button('Fix and verify');
   await wait('!!document.querySelector(".plan-card")');
   assert.equal(confirmed,2);await capture('verified');
   await button('Browser');await button('Stop server and terminal');
   await wait('document.body.innerText.includes("Start Node server")');
   assert.equal(await workspace('term-status'),null);
   return {reload:true,verified:true,confirmed};
 }finally{if(!preview.isDestroyed())preview.destroy();}
};
