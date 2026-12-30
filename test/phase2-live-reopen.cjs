// Exercise the installed pilot output in two sandboxed processes. No network or login access.
const {app,BrowserWindow,protocol}=require('electron');
const {scheme,grant}=require('../desktop/preview.cjs');
const {fingerprint}=require('../desktop/app-contract.cjs');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const [name,mode]=process.argv.slice(2);
assert.match(name,/^rv-p2-live-[a-zA-Z0-9]{6}$/);
assert.ok(['write','reopen'].includes(mode));
const root=join(app.getPath('temp'),name),data=join(root,'smoke-user-data');
const json=path=>JSON.parse(readFileSync(path,'utf8'));
const receipt=json(join(root,'result.json'));
assert.ok(receipt.passed&&receipt.packaged);
const row=json(join(data,'conversations-v1.json')).conversations[0];
const saved=Object.fromEntries(['app.js','styles.css','index.html','README.md'].map(file=>[file,readFileSync(join(root,'safe-project',file),'utf8')]));
const revised={...saved,...Object.fromEntries(row.draft.plan.tasks[0].edits.map(e=>[e.path,e.after]))};
assert.equal(fingerprint(saved),receipt.ledger.hash);
assert.equal(fingerprint(revised),receipt['ledger-csv'].hash);
app.setPath('userData',join(root,'persistence-browser'));
protocol.registerSchemesAsPrivileged([{scheme,privileges:{standard:true,secure:true}}]);
app.whenReady().then(async()=>{
 const access=grant(mode==='write'?saved:revised);
 const win=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,disableDialogs:true,webSecurity:true}});
 const wc=win.webContents,s=wc.session,origin=scheme+'://fixture/';
 const permitted=new Set(['app.js','styles.css','index.html'].map(f=>origin+f));
 s.webRequest.onBeforeRequest((req,cb)=>cb({cancel:!permitted.has(req.url)}));
 s.protocol.handle(scheme,req=>permitted.has(req.url)&&req.method==='GET'?access.respond(new Request(new URL(req.url.slice(origin.length),access.url))):new Response(null,{status:403}));
 s.setPermissionRequestHandler((_wc,_p,cb)=>cb(false));s.setPermissionCheckHandler(()=>false);
 s.on('will-download',event=>event.preventDefault());
 wc.on('will-navigate',e=>e.preventDefault());
 wc.setWindowOpenHandler(()=>({action:'deny'}));
 await win.loadURL(origin+'index.html');
 const run=code=>wc.executeJavaScriptInIsolatedWorld(999,[{code}]);
 if(mode==='write'){
  await run("for(const [id,value] of Object.entries({amount:'15.50',category:'Travel',date:'2026-08-12'})){const e=document.getElementById(id);e.value=value;e.dispatchEvent(new Event('input',{bubbles:true}))} document.querySelector('#save').click();true");
 }
 assert.equal(await run("document.querySelector('#total').innerText.trim()"),'15.50');
 assert.equal(await run("document.querySelector('#rows').innerText.includes('Travel')"),true);
 if(mode==='reopen'){
  const csv=await run("document.querySelector('#export').click();document.querySelector('#csv').value");
  assert.equal(csv.trim().replaceAll('\r',''),'date,category,amount\n2026-08-12,Travel,15.50');
 }
 s.flushStorageData();console.log(mode+' verified');win.destroy();app.quit();
}).catch(e=>{console.error(e.message.slice(0,180));app.exit(1);});
