const assert=require('node:assert/strict');
const {existsSync,readFileSync,readdirSync,writeFileSync}=require('node:fs');
const {join}=require('node:path');
const {Menu,BrowserWindow}=require('electron');
const {randomUUID}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const {DatabaseSync}=require('node:sqlite');

module.exports=async({window,dialog,app,smokeFile,setupSmoke,core})=>{
 const wc=window.webContents,steps=[],audits=[];
 const original={message:dialog.showMessageBox,open:dialog.showOpenDialog,save:dialog.showSaveDialog};
 dialog.showMessageBox=async()=>({response:0});
 dialog.showSaveDialog=async()=>({canceled:false,filePath:setupSmoke.diagnostics});
 let pathReads=0;
 dialog.showOpenDialog=async()=>({canceled:false,filePaths:[pathReads++?setupSmoke.isolated:setupSmoke.archive]});
 const ev=code=>wc.executeJavaScript(code,true);
 const command=(id,action,extra)=>ev('window.rivyttDesktop.workspace('+JSON.stringify({version:1,id,action,...extra})+')');
 const dev=(op,data)=>command(setupSmoke.workbench,'dev',{op,...data});
 const sent=phrase=>existsSync(setupSmoke.providerCapture)&&readFileSync(setupSmoke.providerCapture,'utf8').includes(phrase);
 async function until(check,ms=25000){
   const end=Date.now()+ms;
   while(Date.now()<end){if(await check())return;await delay(80);}
   throw Error('Timed out during '+stage);
 }
 function click(label){
   return ev('[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==='+JSON.stringify(label)+'&&!b.disabled)?.click();true');
 }
 async function open(title){
   await until(()=>ev('[...document.querySelectorAll(".project-group nav button")].some(b=>b.title==='+JSON.stringify(title)+'&&!b.disabled)'));
   await ev('[...document.querySelectorAll(".project-group nav button")].find(b=>b.title==='+JSON.stringify(title)+').click();true');
   await until(()=>ev('document.querySelector("h1")?.textContent==='+JSON.stringify(title)+'&&!document.querySelector("#composer").disabled'));
 }
 async function shot(name){
   window.show();window.focus();await delay(300);
   let error;
   for(let attempt=0;attempt<3;attempt++){
     try{const capture=await wc.capturePage(undefined,{stayHidden:true,stayAwake:true});if(!capture.isEmpty()){
       writeFileSync(smokeFile+'.'+name+'.png',capture.toPNG());return;
     }}catch(cause){error=cause;}
     await delay(200);
   }
   throw error||Error('Screenshot unavailable');
 }
 const draft=phrase=>command(setupSmoke.thread,'send',{text:phrase,mode:'ask',profile:'fixture',native:false,requestId:randomUUID()});
 const dbState=file=>{
   const db=new DatabaseSync(file,{readOnly:true});
   try{
     assert.equal(db.prepare('PRAGMA quick_check').get().quick_check,'ok');
     return db.prepare("SELECT run_id,id,state FROM tasks ORDER BY run_id,id").all();
   }finally{db.close();}
 };
 let stage='save private revision';
 try{
   await open('Private recovery workspace');
   await dev('live');
   const tree=await dev('tree');
   const text="document.querySelector('#receipt').textContent='Approved private edit survived';";
   const edit=await dev('save',{revision:tree.revision,path:'app.js',text});
   assert.notEqual(edit.revision,tree.revision);
   const terminal=await core.execute({action:'term-status',task:setupSmoke.workbench});
   assert.ok(terminal?.key&&!terminal.closed);
   const receiptDir=join(app.getPath('userData'),'check-leases');
   assert.equal(readdirSync(receiptDir).filter(name=>name.endsWith('.lease')).length,1);
   await open('Interruptible fixture chat');

   stage='interrupt provider';
   const phrase='Hold while revoking the first synthetic request';
   const pending=draft(phrase);
   await until(()=>sent(phrase));
   const row=await command(setupSmoke.thread,'get');
   const before=performance.now();
   await command(setupSmoke.thread,'interrupt',{turnId:row.turn.id});
   const stopMs=Math.round(performance.now()-before);
   assert.ok(stopMs<250);
   assert.equal((await pending).turn.status,'interrupted');
   steps.push('Interrupted an offline provider while a second project kept its private lease.');

   stage='kill Core and reconcile';
   const mid='Hold while revoking the Core fault request';
   const inflight=draft(mid);
   await until(()=>sent(mid));
   assert.ok(core.process?.pid);
   core.process.kill();
   assert.equal((await inflight).turn.status,'error');
   await until(async()=>{try{return (await core.inspect(setupSmoke.thread)).some(row=>row.action==='chat');}catch{return false;}});
   await until(()=>readdirSync(receiptDir).filter(name=>name.endsWith('.lease')).length===0);
   await until(async()=>!(await dev('status')).ready);
   await ev('document.querySelector("#main-tab-Checks").click();true');
   await until(()=>ev('document.querySelector("#main-panel-Checks").textContent.includes("Recovery")'));
   await shot('recovered-effects');
   await open('Private recovery workspace');
   await dev('live');
   const restored=await dev('tree');
   assert.equal(restored.revision,edit.revision);
   assert.equal(restored.files.find(file=>file.path==='app.js').text,text);
   assert.equal(readFileSync(join(setupSmoke.owner,'app.js'),'utf8'),setupSmoke.assets['app.js']);
   await dev('stop');
   steps.push('Killed Core mid-effect, recovered the unknown receipt, removed the orphan lease and reopened the exact saved revision.');

   stage='restore scheduler backup';
   await click('Settings');
   await until(()=>ev('document.querySelector("dialog")?.innerText.includes("Restore verified backup")'));
   await click('Restore verified backup');
   await until(()=>ev('document.querySelector("dialog")?.innerText.includes("Restored schedule")'));
   assert.equal(pathReads,2);
   const copies=readdirSync(setupSmoke.isolated).filter(name=>name.endsWith('.sqlite'));
   assert.equal(copies.length,1);
   const state=dbState(join(setupSmoke.isolated,copies[0])),source=dbState(setupSmoke.db);
   assert.deepEqual(state,source);
   assert.ok(state.length&&state.every(row=>row.state==='passed'));
   await shot('restored');
   await ev('document.querySelector("dialog button[aria-label=\'Close dialog\']").click();true');
   steps.push('Restored the passed backup into a separate fixture profile without replacing the original.');

   stage='diagnostics and themes';
   const menu=Menu.getApplicationMenu().items.flatMap(item=>item.submenu?.items||[]);
   const support=menu.find(item=>item.label.startsWith('Export diagnostic summary'));
   assert.ok(support);
   await support.click(support,window,{});
   const result=JSON.parse(readFileSync(setupSmoke.diagnostics,'utf8'));
   assert.ok(result.counts['core-crash']>=1);
   for(const local of [setupSmoke.diagnostics,join(app.getPath('userData'),'desktop-lifecycle.jsonl'),setupSmoke.providerCapture]){
     assert.doesNotMatch(readFileSync(local,'utf8'),new RegExp(setupSmoke.sentinel));
   }
   await ev(readFileSync(setupSmoke.axePath,'utf8')+';true');
   for(const theme of ['dark','light']){
     await ev('document.documentElement.dataset.theme='+JSON.stringify(theme)+';true');
     await delay(160);
     assert.equal(await ev('document.documentElement.scrollWidth<=innerWidth'),true);
     const findings=await ev('axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21aa"]}}).then(r=>r.violations.map(v=>v.id))');
     assert.deepEqual(findings,[]);audits.push({theme,violations:findings});
     await shot(theme);
   }
   steps.push('Exported redacted fault counts and checked the recovered workspace in both themes.');
   if(setupSmoke.scanFixture){
     stage='cancel large repository lookup';
     await open('Large repository lookup');
     await ev('document.querySelector(\'button[aria-label="Show inspector"]\')?.click();true');
     await until(()=>ev('document.querySelector(\'[data-tabkey="Files"]\')?.getClientRects().length>0'));
     await ev('document.querySelector(\'[data-tabkey="Files"]\').click();true');
     await until(()=>ev('document.querySelector(".inventory-heading")&&document.body.innerText.includes("Cancel file lookup")'));
     await click('Cancel file lookup');
     await until(()=>ev('document.body.innerText.includes("File lookup cancelled")'));
     await shot('lookup-cancelled');
     await click('Refresh files');
     await until(()=>ev('document.body.innerText.includes("10000 files")'));
     steps.push('Cancelled the in-progress lookup, then refreshed and saw all 10,000 eligible files.');
   }
   writeFileSync(smokeFile,JSON.stringify({passed:true,packaged:app.isPackaged,steps,audits,stopMs},null,2));
 }catch(error){
   writeFileSync(smokeFile,JSON.stringify({passed:false,stage,error:error.stack,steps,audits},null,2));
   await shot('failure').catch(()=>{});process.exitCode=1;
 }finally{
   dialog.showMessageBox=original.message;dialog.showOpenDialog=original.open;dialog.showSaveDialog=original.save;
   for(const preview of BrowserWindow.getAllWindows())if(preview!==window&&!preview.isDestroyed())preview.destroy();
   app.quit();
 }
};
