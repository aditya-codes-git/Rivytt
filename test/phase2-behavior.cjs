const {app,BrowserWindow,protocol}=require('electron');
const {scheme,previewApp}=require('../desktop/preview.cjs');
const {verify,select}=require('../desktop/app-contract.cjs');
const {mkdtempSync}=require('node:fs');
const {join}=require('node:path');
const assert=require('node:assert/strict');
app.setPath('userData',mkdtempSync(join(app.getPath('temp'),'rv-behavior-')));
protocol.registerSchemesAsPrivileged([{scheme,privileges:{standard:true,secure:true}}]);
app.on('window-all-closed',()=>{});
const services={previewApp:(bundle,...args)=>previewApp(BrowserWindow,bundle,false,...args)};
app.whenReady().then(async()=>{
 const flow=select('Create a website. Click Confirm, expect Saved.');
 const run=(body,js,kind=flow)=>verify(services,{
  'index.html':'<!doctype html><link rel="stylesheet" href="styles.css">'+body+'<script src="app.js"></script>',
  'styles.css':'body{font:16px sans-serif}', 'app.js':js
 },kind);
 const button='<button>Confirm</button><output></output>';
 const change='document.querySelector("button").onclick=()=>document.querySelector("output").textContent="Saved";';
 assert.match((await run(button,'')).failure,/missing/);
 assert.match((await run(button+'<p>Saved</p>',change)).failure,/premature/);
 assert.match((await run(button+'<button>Confirm</button>',change)).failure,/ambiguous/);
 assert.match((await run(button,change.replace('Saved','Not Saved'))).failure,/missing/);
 assert.match((await run(button+'<div style="width:999px"></div>',change+'document.querySelector("div").textContent="X".repeat(200);')).failure,/overflow/);
 assert.match((await run(button,change+'console.error("test");')).failure,/browser error/);
 assert.match((await run(button,'','interaction')).failure,/no visible result/);
 assert.equal((await run(button,change)).screenshots.length,2);
 assert.equal((await run(button,change,'interaction')).screenshots.length,2);
 assert.equal(BrowserWindow.getAllWindows().length,0);
 console.log('9 browser cases passed. All previews closed.');
 app.quit();
}).catch(e=>{console.error(e);app.exit(1);});
