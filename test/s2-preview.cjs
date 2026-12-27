const {app,BrowserWindow,protocol}=require('electron');
const {scheme,previewApp}=require('../desktop/preview.cjs');
const assert=require('node:assert/strict');
const {resolve,join}=require('node:path');
const {readFileSync,writeFileSync}=require('node:fs');
const {fork}=require('node:child_process');
const id=process.argv[2];assert.match(id,/^date-ui-[\w-]+$/);
const root=resolve('.desktop',id);
app.setPath('userData',join(root,'preview-profile'));
protocol.registerSchemesAsPrivileged([{scheme,privileges:{standard:true,secure:true}}]);
const deadline=setTimeout(()=>app.exit(2),20000);
app.whenReady().then(async()=>{
 const row=JSON.parse(readFileSync(join(root,'smoke-user-data/conversations-v1.json'))).conversations[0];
 const filter=JSON.parse(readFileSync(join(root,'setup.json'))).kind==='node-filter';
 const bundle=await new Promise((accept,reject)=>{
   const worker=fork(resolve('desktop/operation.mjs'),[],{execPath:'node.exe',windowsHide:true,stdio:['ignore','ignore','ignore','ipc']});
   worker.once('message',msg=>msg.error?reject(Error(msg.error)):accept(msg.result));
   worker.once('error',reject);
   worker.send({action:'browser-preview',template:'node',path:join(row.draft.directory,'test-run')});
 });
 let view;
 function Hidden(options){view=new BrowserWindow({...options,show:false,webPreferences:{...options.webPreferences,backgroundThrottling:false}});return view;}
 await previewApp(Hidden,bundle);
 const run=code=>view.webContents.executeJavaScript(code,true);
 assert.equal(await run("document.querySelector('h1').textContent"),'Travel expenses');
 assert.equal(await run("document.querySelector('#filter').hidden"),!filter);
 await run("for(const price of ['0.99','1.00','1.01']){document.querySelector('#name').value='Meal';document.querySelector('#amount').value=price;document.querySelector('form button').click()}true");
 assert.equal(await run("document.querySelectorAll('li').length"),3);
 if(filter){
   await run("document.querySelector('#minimum').value='1';document.querySelector('#minimum').dispatchEvent(new Event('input'));true");
   assert.equal(await run("document.querySelectorAll('li').length"),2);
   assert.equal(await run("document.querySelector('h2').textContent"),'Total · 2.01');
 }
 await run('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
 await new Promise(resolve=>setTimeout(resolve,200));
 writeFileSync(join(root,'verified.png'),(await view.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());
 clearTimeout(deadline);view.destroy();app.exit(0);
}).catch(error=>{console.error(error);app.exit(1);});
