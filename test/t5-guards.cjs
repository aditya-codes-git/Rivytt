const {app,protocol,BrowserWindow}=require('electron');
const {scheme,previewApp}=require('../desktop/preview.cjs');
const {compile,diagnose,verifyCommit,digest}=require('../desktop/browser-flow.cjs');
const {files,goal}=require('./t5-fixture.cjs');
const assert=require('node:assert/strict');
app.setPath('userData',require('node:fs').mkdtempSync(require('node:path').resolve('.desktop/t5-guards-')));
app.on('window-all-closed',()=>{});
protocol.registerSchemesAsPrivileged([{scheme,privileges:{standard:true,secure:true}}]);
app.whenReady().then(async()=>{
 const partitions=new Set();
 const services={previewApp:async (bundle,...rest)=>{
   const win=await previewApp(BrowserWindow,bundle,false,...rest);
   assert.ok(!partitions.has(win.webContents.session));
   partitions.add(win.webContents.session);
   return win;
 }};
 const fixture=html=>({'index.html':html,'styles.css':'','app.js':''});
 const click=compile('Fix checkout. Click Pay, expect Done');
 for(const html of ['<a href="https://example.invalid">Pay</a>','<a href="#x" download>Pay</a>',
   '<button>Pay</button><button>Pay</button>','<button disabled>Pay</button>','Done<button>Pay</button>']){
   await assert.rejects(diagnose(services,fixture(html),click),/blocked|ambiguous|disabled|already/);
 }
 const form=compile('Fix checkout. Click Pay, enter Ada in Name, click Pay, expect Done');
 for(const type of ['password','file']){
   await assert.rejects(diagnose(services,fixture('<button>Pay</button><input aria-label="Name" type="'+type+'">'),form),/blocked/);
 }
 const bundle=fixture(files['index.html']);
 bundle['app.js']=files['app.js'];bundle['styles.css']=files['styles.css'];
 const proof={flow:compile(goal),after:{assets:digest(bundle)}};
 await assert.rejects(verifyCommit(services,{...bundle,'app.js':''},proof),/changed/);
 await assert.rejects(verifyCommit(services,bundle,proof),/Publication blocked.*Mobile.*failed.*Desktop.*passed/);
 assert.equal(BrowserWindow.getAllWindows().length,0);
 console.log('PASS isolated sessions',partitions.size);
}).then(()=>app.exit(0),e=>{console.error(e.stack);app.exit(1);});
