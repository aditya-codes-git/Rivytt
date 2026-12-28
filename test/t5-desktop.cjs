const {app,BrowserWindow,dialog}=require('electron');
const {join,resolve}=require('node:path');
const fs=require('node:fs'),assert=require('node:assert/strict');
const blank=process.argv.includes('--blank'),expenses=blank||process.argv.includes('--expenses'),vite=process.argv.includes('--vite');
const {files,goal:explicit}=require('./t5-fixture.cjs');
const dir=fs.mkdtempSync(resolve('.desktop/t5-')),root=join(dir,'safe-project'),data=join(dir,'smoke-user-data');
require('node:child_process').execFileSync('node',['test/p02-setup.mjs',dir],{windowsHide:true});
const profileFile=join(data,'profiles.json'),{codex}=JSON.parse(fs.readFileSync(profileFile));
codex.launcher.args=[resolve('test/p03-provider.mjs'),join(dir,'capture'),'--browser',...(expenses?[blank?'--blank':'--expenses']:vite?['--vite']:[])];
fs.writeFileSync(profileFile,JSON.stringify({codex}));
const goal=blank?'Build an offline expense tracker with entry, totals and a minimum filter.':expenses?"When I enter a minimum expense of one dollar, the one-dollar item disappears. Fix it in the API and the page. Make the label clear, keep the total accurate, and show me that it works. Don't change my original files.":process.argv.includes('--short')?'Fix mobile checkout':explicit;
if(process.argv.includes('--server'))files['server.cjs']="const fs=require('node:fs');require('node:http').createServer((req,res)=>res.end(fs.readFileSync(req.url==='/'?'index.html':req.url.slice(1)))).listen(+process.env.PORT,'127.0.0.1')";

Object.assign(process.env,{RIVYTT_DESKTOP_SMOKE:join(dir,'result.json'),RIVYTT_DESKTOP_SETUP_FIXTURE:join(dir,'setup.json'),RIVYTT_WORKSPACE_SMOKE:'1'});
const harness=require.resolve('../desktop/p02-smoke.cjs');
require(harness);
console.log(dir);
require.cache[harness].exports=async({window,conversations,setupSmoke})=>{
 const id=setupSmoke.id;
 const row=conversations.get(id);
 row.title=expenses?'Expense boundary':'Mobile checkout';conversations.save();
 const ev=code=>window.webContents.executeJavaScript(code,true);
 const delay=ms=>new Promise(r=>setTimeout(r,ms));
 async function wait(code){
   for(let i=0;i<1200;i++){if(row.turn?.status==='interrupted'||row.turn?.status==='error')throw Error(row.turn.stage+' '+await ev('document.body.innerText.slice(-580)'));if(await ev('Boolean('+code+')'))return;await delay(100);}
   throw Error('Timeout '+code+' '+await ev('document.body.innerText.slice(-450)'));
 }
 const click=async selector=>{const b='document.querySelector('+JSON.stringify(selector)+')';await wait(b+'&&!'+b+'.disabled');await ev(b+'.click();true');};
 const capture=async(name,w=window)=>{if(w!==window){w.showInactive();await w.webContents.executeJavaScript('document.body.offsetHeight');}await delay(500);fs.writeFileSync(join(dir,name+'.png'),(await w.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());};
 const command=async(action,m={})=>ev('window.rivyttDesktop.workspace('+JSON.stringify({id,action,version:1,...m})+')');
 let approvals=0;
 dialog.showMessageBox=async(_,o)=>{
   if(/visual fix|Allow change/.test(o.message))approvals++;
   return {response:/Allow change|visual fix|Verify private browser assets|Create this private run|Confirm private publication/.test(o.message)?0:o.cancelId};
 };
 try{
   if(expenses){
     for(const key of Object.keys(files))delete files[key];
     if(!blank)Object.assign(files,(await import('../desktop/node-web.mjs')).webSeeds,{
       'ui.cjs':"module.exports={title:'Expenses',minimum:true};",
       'api.cjs':'module.exports=(rows,min)=>rows.filter(row=>row.cents>min);'
     });
   }
   if(vite){
     const name='vite-'+(await import('../desktop/vite-cache.mjs')).lockDigest;
     fs.cpSync(join(process.env.RIVYTT_TEST_CACHE,name),join(data,'projects',name),{recursive:true});
     files['package.json']=(await import('../desktop/templates.mjs')).templates.vite.seeds['package.json'];
     files['index.html']=files['index.html'].replace('<script src="./app.js"', '<script type="module" src="./main.ts"');
     files['main.ts']=files['app.js'];delete files['app.js'];
     files['app.test.cjs']=files['app.test.cjs'].replace('app.js','main.ts');
   }
   for(const [path,text] of Object.entries(files)){
     fs.mkdirSync(require('node:path').dirname(join(root,path)),{recursive:true});
     fs.writeFileSync(join(root,path),text);
   }
   await click('.project-group nav button:enabled');await wait('document.querySelector("#mode:enabled")');
   await ev('(()=>{const m=document.querySelector("#mode");m.value="auto";m.dispatchEvent(new Event("change",{bubbles:true}));return true})()');
   await ev('document.querySelector("#composer").focus();true');
   await window.webContents.insertText(goal);
   await wait('document.body.innerText.match(/Replay 4 browser steps|Discover a local flow|Check expense rows/)');
   await capture('goal');
   await click('.send-button');
   await wait('document.body.innerText.match(/Browser check|Expense checks/)');
   await capture('proof');console.log('PROBED');
   assert.equal(approvals,1);
   const proof=row.draft.browserProof;
   if(!expenses)assert.deepEqual(proof.before.reports.map(r=>r.passed),[false,true]);
   if(!expenses)assert.equal(proof.before.reports[0].errors,1);
   assert.equal(proof.after.passed,true);
   if(expenses){
     assert.equal(proof.before?.passed,blank?undefined:false);
     assert.ok(proof.after.reports.every(r=>r.cases.length===4&&r.cases.every(c=>c.passed)));
   }
   for(const [path,text] of Object.entries(files))assert.equal(fs.readFileSync(join(root,path),'utf8'),text);
   assert.doesNotMatch(fs.readFileSync(join(dir,'capture'),'utf8'),/data:image|node:vm|private.txt/);
   const preview='[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="Open checked preview"&&!b.disabled)';
   await wait(preview);await ev('('+preview+').click();true');
   let live;
   for(let i=0;i<80&&!live;i++){
     await delay(120);
     live=BrowserWindow.getAllWindows().find(w=>w.getTitle().startsWith('Checked private preview'));
   }
   assert.ok(live);
   if(expenses){
     const evidence=await live.webContents.executeJavaScriptInIsolatedWorld(101,[{code:'('+require('../desktop/expense-check.cjs').exercise.toString()+')()'}]);
     assert.ok(evidence.cases.length===4&&evidence.cases.every(c=>c.passed));
     await live.webContents.executeJavaScript('document.querySelector("#minimum").value="1.00";document.querySelector("#minimum").dispatchEvent(new Event("input"));true');
     await capture('interactive',live);
   }
   live.destroy();
   await command('approve-plan',{revision:row.revision});
   await command('control',{control:'start'});
   let snapshot,reviewed=false;
   for(let i=0;i<125;i++){
     snapshot=await command('snapshot');
     if(snapshot.git?.approval)break;
     if(snapshot.git?.verdict==='failed')throw Error('Independent tests failed');
     if(!reviewed&&snapshot.tasks[0]?.state==='passed'){
       const packet=await command('review-packet',{task:'checkout'});
       const {task,commit,packetHash}=packet;
       assert.match(packet.diff,expenses?/row.cents>=min/:/Order placed/);
       await command('review',{task,receipt:{task,commit,packetHash,reviewer:'Fixture reviewer',notes:'Synthetic checkout diff matches both viewports.',verdict:'approved'}});
       console.log('DIFF REVIEWED');reviewed=true;
     }
     await delay(450);
   }
   if(!snapshot.git?.approval)throw Error(JSON.stringify([snapshot.git,snapshot.tasks.map(t=>t.state)]));
   console.log('REVIEWED',snapshot.git.approval.commit);
   await command('control',{control:'approve',commit:snapshot.git.approval.commit});
   for(let i=0;i<100;i++){
     snapshot=await command('snapshot');
     if(snapshot.git?.published)break;
     await delay(400);
   }
   assert.ok(snapshot.git.published);
   console.log('RUN',row.run.path);
   console.log('PASS',proof);app.exit(0);
 }catch(e){console.error(e.stack,await ev('document.querySelector(".notice")?.textContent'));await capture('error');app.exit(1);}
};
require('../desktop/main.cjs');
