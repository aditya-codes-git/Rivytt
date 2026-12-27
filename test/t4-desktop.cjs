const {app,BrowserWindow,dialog}=require('electron');
const {join,resolve}=require('node:path');
const fs=require('node:fs'),assert=require('node:assert/strict');
const vite=process.argv.includes('--vite'),op=vite?'vite':'live';
const dir=fs.mkdtempSync(resolve('.desktop/t4-')),root=join(dir,'safe-project'),data=join(dir,'smoke-user-data');
require('node:child_process').execFileSync('node',['test/p02-setup.mjs',dir],{windowsHide:true});
const profileFile=join(data,'profiles.json'),{codex}=JSON.parse(fs.readFileSync(profileFile));
codex.launcher.args=[resolve('test/p03-provider.mjs'),join(dir,'capture'),'--private'];
fs.writeFileSync(profileFile,JSON.stringify({codex}));
const file=vite?'main.ts':'app.js';
const original="document.querySelector('#app').textContent = 'Original';";
const files={'index.html':'<link rel="stylesheet" href="./styles.css"><main id="app"></main><script type="module" src="./'+file+'"></script>',
 'styles.css':'main{font:36px system-ui;padding:2rem} /* excluded-marker */',[file]:original,
 'app.test.cjs':"require('node:test')('label',()=>require('node:assert/strict').match(require('node:fs').readFileSync('"+file+"','utf8'),/Worker/))"};
if(!vite)files['server.cjs']="const fs=require('node:fs');require('node:http').createServer((req,res)=>res.end(fs.readFileSync(req.url==='/'?'index.html':req.url.slice(1)))).listen(+process.env.PORT,'127.0.0.1')";
for(const [path,text] of Object.entries(files))fs.writeFileSync(join(root,path),text);
Object.assign(process.env,{RIVYTT_DESKTOP_SMOKE:join(dir,'result.json'),RIVYTT_DESKTOP_SETUP_FIXTURE:join(dir,'setup.json'),RIVYTT_WORKSPACE_SMOKE:'1'});
const harness=require.resolve('../desktop/p02-smoke.cjs');
require(harness);
console.log(dir);
require.cache[harness].exports=async({window,conversations,setupSmoke})=>{
 const id=setupSmoke.id;
 const row=conversations.get(id);
 row.title=(vite?'Vite':'Node')+' · shared private revision';conversations.save();
 const ev=code=>window.webContents.executeJavaScript(code,true);
 const delay=ms=>new Promise(r=>setTimeout(r,ms));
 async function wait(code){
   for(let i=0;i<200;i++){if(await ev('Boolean('+code+')'))return;await delay(100);}
   throw Error('Timeout '+code+' '+await ev('document.body.innerText.slice(-450)'));
 }
 const click=async selector=>{const b='document.querySelector('+JSON.stringify(selector)+')';await wait(b+'&&!'+b+'.disabled');await ev(b+'.click();true');};
 async function press(text){
   const b='[...document.querySelectorAll("button:not(:disabled)")].find(b=>b.textContent.trim()==='+JSON.stringify(text)+')';
   await wait(b);await ev(b+'.click();true');
 }
 const capture=async(name,w=window)=>{if(w!==window){w.showInactive();await w.webContents.executeJavaScript('document.body.offsetHeight');}await delay(500);fs.writeFileSync(join(dir,name+'.png'),(await w.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());};
 const command=async(action,m={})=>ev('window.rivyttDesktop.workspace('+JSON.stringify({id,action,version:1,...m})+')');
 const dev=(op,m={})=>command('dev',{op,...m});
 const preview=async text=>{
   for(let i=0;i<60;i++){
     const w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().startsWith('rivytt-preview:'));
     if(w&&await w.webContents.executeJavaScript('document.body?.innerText').catch(()=>null)===text)return w;
     await delay(150);
   }
   throw Error('Preview did not render '+text);
 };
 let approvals=0;
 dialog.showMessageBox=async(_,o)=>{
   if(o.message.startsWith('Edit '))approvals++;
   return {response:/^(Run private Node|Run pinned Vite|Edit )/.test(o.message)?0:o.cancelId};
 };
 try{
   if(vite){
     const {templates}=await import('../desktop/templates.mjs'),{lockDigest}=await import('../desktop/vite-cache.mjs');
     fs.writeFileSync(join(root,'package.json'),templates.vite.seeds['package.json']);
     const name='vite-'+lockDigest;
     fs.cpSync(join(process.env.RIVYTT_TEST_CACHE,name),join(data,'projects',name),{recursive:true});
   }
   await click('.project-group nav button:enabled');await wait('document.querySelector("#mode:enabled")');
   await press('Browser');await press(vite?'Start Vite server':'Start Node server');
   await press('Edit private files');await preview('Original');
   const select=async(selector,value)=>ev('(()=>{const e=document.querySelector('+JSON.stringify(selector)+');Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),"value").set.call(e,'+JSON.stringify(value)+');e.dispatchEvent(new Event(e.tagName==="SELECT"?"change":"input",{bubbles:true}));return true;})()');
   await wait('document.querySelector(".private-copy select")');
   await select('.private-copy select',file);await wait('document.querySelector(".private-copy textarea").value.includes("Original")');
   await select('.private-copy textarea',original.replace('Original','Edited'));
   await press('Summary');await press('Browser');
   await wait('document.querySelector(".private-copy textarea")?.value.includes("Edited")');
   await press('Save privately');
   await preview('Edited');await wait('document.querySelector(".private-copy input")');
   await select('.private-copy input','Replace Edited with Worker');
   await press('Ask worker to edit '+file);
   const rendered=await preview('Worker');await capture('preview',rendered).catch(()=>console.log('preview capture unavailable'));
   await wait('document.querySelector(".private-copy textarea").value.includes("Worker")');
   const tree=await dev('tree');
   assert.equal(row.privateCopy.revision,tree.revision);
   assert.equal(approvals,1);
   await capture('editor');
   await press('Files');await click('.workspace-file-list button[title="'+file+'"]');
   await wait('document.querySelector("dialog .private-copy textarea")?.value.includes("Worker")');
   await click('dialog .private-copy summary');
   const diff=await ev('document.querySelector("dialog .private-copy pre").textContent');
   assert.match(diff,/Original/);assert.match(diff,/Worker/);
   await capture('files');await click('dialog button[aria-label="Close dialog"]');
   await press('Terminal');
   const {key}=await command('term-status');
   await command('term-write',{key,data:'node .rivytt-diff.cjs\r'});
   await delay(800);const frame=await command('term-read',{key,cursor:0});
   assert.equal(frame.revision,tree.revision);assert.match(frame.text,/Worker/);assert.match(frame.text,/Original/);assert.ok(frame.text.replaceAll('\r','').includes(diff));
   await capture('terminal');
   await press('Browser');await delay(400);await dev('stop');await dev(op);await preview('Worker');
   assert.equal((await dev('tree')).revision,tree.revision);
   const Conversations=require('../desktop/conversations.cjs');
   const restored=new Conversations(conversations.file).get(id);
   assert.equal(restored.privateCopy.revision,tree.revision);
   await dev('stage',{revision:tree.revision,path:'app.test.cjs'});
   assert.match(row.draft.plan.tasks[0].edits[0].after,/Worker/);
   assert.equal(fs.readFileSync(join(root,file),'utf8'),original);
   assert.equal(await command('term-status'),null);
   assert.doesNotMatch(fs.readFileSync(join(dir,'capture'),'utf8'),/excluded-marker|app.test.cjs/);
   const proposed=await require('../desktop/dev-copy.cjs').prepareCopy(row,{projects:join(data,'projects'),confirm:async()=>true},vite?'vite':'node');
   assert.deepEqual(proposed.files,tree.files);
   await delay(600);
   console.log('PASS',op,tree.revision);app.exit(0);
 }catch(e){console.error(e.stack||e.message);await capture('error');await dev('stop').catch(()=>{});app.exit(1);}
};
require('../desktop/main.cjs');
