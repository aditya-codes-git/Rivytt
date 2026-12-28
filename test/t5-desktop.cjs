const {app,BrowserWindow,dialog}=require('electron');
const {join,resolve}=require('node:path');
const fs=require('node:fs'),assert=require('node:assert/strict');
const {files,goal:explicit}=require('./t5-fixture.cjs');
const dir=fs.mkdtempSync(resolve('.desktop/t5-')),root=join(dir,'safe-project'),data=join(dir,'smoke-user-data');
require('node:child_process').execFileSync('node',['test/p02-setup.mjs',dir],{windowsHide:true});
const profileFile=join(data,'profiles.json'),{codex}=JSON.parse(fs.readFileSync(profileFile));
codex.launcher.args=[resolve('test/p03-provider.mjs'),join(dir,'capture'),'--browser'];
fs.writeFileSync(profileFile,JSON.stringify({codex}));
const goal=process.argv.includes('--short')?'Fix mobile checkout':explicit;
if(process.argv.includes('--server'))files['server.cjs']="const fs=require('node:fs');require('node:http').createServer((req,res)=>res.end(fs.readFileSync(req.url==='/'?'index.html':req.url.slice(1)))).listen(+process.env.PORT,'127.0.0.1')";
for(const [path,text] of Object.entries(files))fs.writeFileSync(join(root,path),text);
Object.assign(process.env,{RIVYTT_DESKTOP_SMOKE:join(dir,'result.json'),RIVYTT_DESKTOP_SETUP_FIXTURE:join(dir,'setup.json'),RIVYTT_WORKSPACE_SMOKE:'1'});
const harness=require.resolve('../desktop/p02-smoke.cjs');
require(harness);
console.log(dir);
require.cache[harness].exports=async({window,conversations,setupSmoke})=>{
 const id=setupSmoke.id;
 const row=conversations.get(id);
 row.title='Mobile checkout';conversations.save();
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
   if(o.message.includes('visual fix'))approvals++;
   return {response:/visual fix|Verify private browser assets|Create this private run|Confirm private publication/.test(o.message)?0:o.cancelId};
 };
 try{
   await click('.project-group nav button:enabled');await wait('document.querySelector("#mode:enabled")');
   await ev('(()=>{const m=document.querySelector("#mode");m.value="auto";m.dispatchEvent(new Event("change",{bubbles:true}));return true})()');
   await ev('document.querySelector("#composer").focus();true');
   await window.webContents.insertText(goal);
   await wait('document.body.innerText.match(/Replay 4 browser steps|Discover a local flow/)');
   await capture('goal');
   await click('.send-button');
   await wait('document.body.innerText.includes("Browser check")');
   await capture('proof');console.log('PROBED');
   assert.equal(approvals,1);
   const proof=row.draft.browserProof;
   assert.deepEqual(proof.before.reports.map(r=>r.passed),[false,true]);
   assert.equal(proof.before.reports[0].errors,1);
   assert.equal(proof.after.passed,true);
   assert.equal(fs.readFileSync(join(root,'app.js'),'utf8'),files['app.js']);
   assert.doesNotMatch(fs.readFileSync(join(dir,'capture'),'utf8'),/data:image|node:vm|private.txt/);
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
       assert.match(packet.diff,/Order placed/);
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
