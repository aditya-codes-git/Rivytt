// Run with Electron. No profile, providers, repository or external page.
const {app,protocol,BrowserWindow}=require('electron');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {mkdtempSync}=require('node:fs');
const assert=require('node:assert/strict');
const {previewApp,scheme}=require('../desktop/preview.cjs');
const {verify,deliveryPreview}=require('../desktop/app-contract.cjs');
app.setPath('userData',mkdtempSync(join(tmpdir(),'rivytt-viewport-')));
protocol.registerSchemesAsPrivileged([{scheme,privileges:{standard:true,secure:true,supportFetchAPI:true}}]);
app.on('window-all-closed',()=>{});
app.whenReady().then(async()=>{
 const {proposal,todoGoal}=await import('./phase2-fixture.mjs');
 const files=Object.fromEntries(proposal(todoGoal+' #task-input').tasks[0].edits.map(e=>[e.path,e.after]));
 const services={previewApp:(bundle,attach,log,api,hidden,viewport)=>
   previewApp(BrowserWindow,bundle,false,attach,log,api,hidden,viewport)};
 const proof=await verify(services,files,'todo');
 assert.ok(!proof.failure,proof.failure);
 const desktop=proof.screenshots.find(frame=>frame.width===1100).png;
 for(let i=0;i<3;i++){
   const regenerated=await deliveryPreview(services,files);
   assert.ok(regenerated.equals(desktop),'Regenerated screenshot differs from clean preview');
 }
 assert.equal(BrowserWindow.getAllWindows().length,0);
 console.log('To-do interactions, two viewports, three regenerated screenshots and window cleanup passed.');
 app.exit();
}).catch(error=>{console.error(error.message);app.exit(1);});
