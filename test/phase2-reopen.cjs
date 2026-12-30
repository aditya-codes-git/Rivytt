// End-to-end persistence check. Accept only the exact synthetic app saved by the installed demo.
const {app,BrowserWindow}=require('electron');
const {pathToFileURL}=require('node:url');
const {join}=require('node:path');
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const [dir,phase]=process.argv.slice(2);
const profile=join(dir,'reopen-profile');
const project=join(dir,'safe-project');
app.setPath('userData',profile);
app.whenReady().then(async()=>{
 const {proposal,goal}=await import('./phase2-fixture.mjs');
 const files=proposal(goal+' combined filters at 390px').tasks[0].edits;
 for(const file of files)assert.equal(readFileSync(join(project,file.path),'utf8'),file.after);
 const win=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
 const wc=win.webContents,urls=new Set(files.map(f=>pathToFileURL(join(project,f.path)).href));
 wc.session.webRequest.onBeforeRequest((request,cb)=>cb({cancel:!urls.has(request.url)}));
 wc.session.setPermissionRequestHandler((_wc,_p,callback)=>callback(false));
 wc.setWindowOpenHandler(()=>({action:'deny'}));
 await win.loadFile(join(project,'index.html'));
 const run=code=>wc.executeJavaScriptInIsolatedWorld(999,[{code}]);
 if(phase==='write'){
  await run("document.querySelector('#amount').value='15.50';document.querySelector('#category').value='Travel';document.querySelector('#date').value='2026-08-12';document.querySelector('#save').click();true");
 }
 assert.equal(await run("document.querySelector('#total').textContent"),'15.50');
 assert.equal(await run("document.querySelector('#rows').innerText.includes('Travel')"),true);
 wc.session.flushStorageData();
 console.log(phase+' passed');
 win.destroy();app.quit();
}).catch(error=>{console.error(error);app.exit(1);});
