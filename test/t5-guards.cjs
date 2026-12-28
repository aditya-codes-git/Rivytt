const {app,protocol,BrowserWindow,Menu}=require('electron');
const {scheme,previewApp,captureElement}=require('../desktop/preview.cjs');
const {compile,discover,diagnose,verifyCommit,digest}=require('../desktop/browser-flow.cjs');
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
 const checkout=await discover(services,bundle,compile('Fix mobile checkout'),undefined);
 assert.deepEqual(checkout.steps.map(s=>s.action),['click','enter','select','click']);
 assert.equal(checkout.expected,'Order placed');
 const before=await diagnose(services,bundle,proof.flow);
 assert.match(before.reports[0].diagnostic,/^console( line [0-9]+)?$/);
 assert.doesNotMatch(JSON.stringify(before),/NO_SHARE/);
 const save=fixture('<button id="cta">Save</button><output></output><script src="./app.js"></script>');
 save['app.js']="document.querySelector('button').onclick=()=>document.querySelector('output').textContent='Saved'";
 const flow=await discover(services,save,compile('Fix the Save button'),undefined);
 assert.equal(flow.expected,'Saved');
 assert.ok((await diagnose(services,save,flow)).passed);
 await assert.rejects(discover(services,{...save,'app.js':save['app.js'].replace('Saved','Save failed')},compile('Fix the Save button'),undefined),/infer/);
 const captures=[];
 const win=await services.previewApp(fixture('<input type="password">'),(...args)=>captures.push(args),undefined,undefined,true);
 const wc=win.webContents;
 await assert.rejects(captureElement(wc,16,16),/visible element/);
 const original=Menu.buildFromTemplate;
 let select;
 try{
   Menu.buildFromTemplate=items=>({popup(){select=items[0].click;}});
   wc.emit('context-menu',{}, {x:16,y:16});
   await win.replaceAssets(save);
   await select();
   assert.equal(captures.length,0);
   wc.emit('context-menu',{}, {x:16,y:16});
   await select();
   assert.equal(captures[0][1].tag,'button');
   await win.replaceAssets(save);
   assert.deepEqual(captures[1],[null,null]);
 }finally{Menu.buildFromTemplate=original;win.destroy();}
 assert.equal(BrowserWindow.getAllWindows().length,0);
 console.log('PASS isolated sessions',partitions.size);
}).then(()=>app.exit(0),e=>{console.error(e.stack);app.exit(1);});
