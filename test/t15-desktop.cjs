const {join,resolve}=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const directory=fs.mkdtempSync(resolve('.desktop/t15-goal-'));
execFileSync('node',['test/p02-setup.mjs',directory],{windowsHide:true});
const file=join(directory,'smoke-user-data','profiles.json');
const {codex}=JSON.parse(fs.readFileSync(file));
const graph=process.argv.includes('--graph');
const repair=graph||process.argv.includes('--repair');
const lookup=process.argv.includes('--lookup');
const language=process.argv.find(a=>['python','go'].includes(a));
const fixture=graph?require('./t3-fixture.cjs'):language?require('./t2b-fixture.cjs')(language,language==='python'):require('./t2-fixture.cjs');
const unchanged=repair&&fixture.setup(join(directory,'safe-project'));
codex.launcher.args=[resolve('test/p03-provider.mjs'),join(directory,'capture'),graph?'--graph':language?'--'+language:repair?'--t2-demo':'--auto-demo'];
if(lookup)codex.launcher.args.push('--lookup');
const second=graph?{...codex,name:'Fixture Second',home:join(directory,'second'),account:require('node:crypto').createHash('sha256').update('second@example.invalid').digest('hex'),
 launcher:{...codex.launcher,args:[resolve('test/p03-provider.mjs'),join(directory,'second-output'),'--graph','--second']}}:undefined;
if(graph)fs.mkdirSync(second.home);
fs.writeFileSync(file,JSON.stringify({codex,second}));
Object.assign(process.env,{RIVYTT_DESKTOP_SMOKE:join(directory,'result.json'),RIVYTT_DESKTOP_SETUP_FIXTURE:join(directory,'setup.json'),RIVYTT_WORKSPACE_SMOKE:'1'});
console.log(directory);
const speech=process.argv.includes('--speech');
if(speech)require('electron').app.commandLine.appendSwitch('use-fake-device-for-media-stream');
const harness=require.resolve('../desktop/p02-smoke.cjs');
require(harness);
require.cache[harness].exports=async({window,app,smokeFile,conversations,setupSmoke})=>{
 const evaluate=code=>window.webContents.executeJavaScript(code,true);
 const wait=async code=>{
   const deadline=Date.now()+(language?235000:90000);
   while(!await evaluate('Boolean('+code+')')){
     if(Date.now()>deadline)throw Error('Timeout '+code);
     await new Promise(r=>setTimeout(r,50));
   }
 };
 const click=async selector=>{
   const b='document.querySelector('+JSON.stringify(selector)+')';
   await wait(b+'&&!'+b+'.disabled');await evaluate(b+'.click();true');
 };
 const capture=async name=>fs.writeFileSync(smokeFile+'.'+name+'.png',(await window.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());
 const prompts=['Explain how the expense filter works. Do not edit anything.','Outline a plan for a portfolio.','Build a counter website'];
 let reviews=0;
 require('electron').dialog.showMessageBox=async(_,options)=>{
   if(graph&&options.message.startsWith('Approve private assignments')){
     assert.match(options.detail,/quota unknown|Recheck locally/);
     reviews++;return {response:0};
   }
   if(options.message.startsWith('Allow ')){
     assert.equal(options.buttons[0],'Allow once');
     reviews++;return {response:options.buttons.length===3?1:0};
   }
   return {response:options.cancelId};
 };
 try{
   await click('.project-group nav button:enabled');
   await click('.empty-thread-actions button[aria-label="Try Auto"]');
   await click('.task-options');
   await wait('document.querySelector(".auto-goal")');
   if(graph){
     const row=()=>conversations.get(setupSmoke.id);
     row().title='Checkout · private assignments';
     conversations.save();
     for(const [i,text] of [fixture.goal,fixture.revised].entries()){
       await wait('document.querySelector("#composer:enabled")');
       await evaluate('document.querySelector("#composer").select();true');
       await window.webContents.insertText(text);
       await wait('document.querySelector(".auto-goal strong")?.textContent==="Change"');
       await click('.send-button');
       await wait('document.querySelectorAll(".auto-goal article").length==='+String(i+1));
       await wait('document.querySelector("#composer:enabled")');
       unchanged();
       assert.equal(row().leadCheckpoint?.slots.filter(Boolean).length,i+1,row().messages.at(-1)?.text);
       if(!i){
         assert.ok(!row().draft);
         await wait(`document.querySelector('[aria-label="Auto assignments"]')`);
         await capture('paused');
         window.webContents.reload();
         await wait('document.readyState==="complete"&&!document.querySelector(".auto-goal")');
         await click('.project-group nav button:enabled');
         await wait('document.querySelector(".auto-goal")');
       }
     }
     assert.equal(reviews,2);
     assert.equal(row().draft?.plan?.tasks.length,2,row().messages.at(-1)?.text);
     const timelines=['capture','second-output'].map(f=>fs.readFileSync(join(directory,f+'.events'),'utf8').trim().split('\n').map(JSON.parse));
     assert.ok(timelines[0][0].start<timelines[1][1].end&&timelines[1][0].start<timelines[0][1].end);
     assert.equal(timelines.flat().filter(e=>e.path==='ui.cjs').length,1);
     assert.equal(timelines.flat().filter(e=>e.path==='service.cjs').length,2);
     await capture('verified');
     await click('#main-tab-Changes');
     await evaluate('document.querySelectorAll("#main-panel-Changes summary").forEach(s=>s.click());true');
     await wait('document.querySelector("#main-panel-Changes").innerText.includes("unit * count")');
     await capture('diff');app.exit(0);return;
   }
   if(repair){
     await evaluate('document.querySelector("#composer").focus();true');
     await window.webContents.insertText(fixture.goal);
     await wait('document.querySelector(".auto-goal strong")?.textContent==="Change"');
     await click('.send-button');
     await wait('document.querySelector(".auto-goal article")');
     await wait('document.querySelector("#composer:enabled")');
     const row=conversations.get(setupSmoke.id);
     assert.equal(reviews,1);
     unchanged();
     assert.equal(row.draft?.plan?.tasks[0].edits.length,2,row.messages.at(-1)?.text);
     assert.doesNotMatch(fs.readFileSync(join(directory,'capture'),'utf8'),/\b381\b|\b127\b|node:assert|TestQuantity|test_quantity/);
     await capture('verified');
     await evaluate('document.querySelector(".auto-goal summary").click();true');
     await wait('document.querySelectorAll(".auto-goal article li").length==='+(lookup?8:6));
     if(lookup)assert.match(await evaluate('document.querySelector(".auto-goal article").innerText'),/search/i);
     await evaluate('document.querySelector(".auto-goal article li:last-child").scrollIntoView({block:"nearest",behavior:"instant"});true');
     await capture('steps');
     await click('#main-tab-Changes');
     await wait('document.querySelector("#main-panel-Changes:not([hidden])")');
     const diff=await evaluate('document.querySelector("#main-panel-Changes").innerText');
     for(const file of fixture.proposal.tasks[0].readPaths)assert.ok(diff.includes(file),diff);
     await evaluate('document.querySelectorAll("#main-panel-Changes details:not([open]) > summary").forEach(s=>s.click());true');
     await wait('document.querySelector("#main-panel-Changes").innerText.includes(" - amount")||document.querySelector("#main-panel-Changes").innerText.includes("Math.max")');
     await new Promise(r=>setTimeout(r,300));
     await capture('diff');
     unchanged();
     app.exit(0);return;
   }
   const missing=await evaluate('window.rivyttDesktop.voice("open").then(()=>false,e=>e.message.includes("Voice setup"))');
   assert.equal(missing,true);
   if(speech){
     const name='whisper-tiny.en.bin';
     const model=join(directory,'smoke-user-data',name);
     fs.copyFileSync(join(process.env.RIVYTT_MODEL_DIR,name),model,fs.constants.COPYFILE_EXCL);
     try{
       await click('.voice-open');
       let child;
       for(let i=0;i<100&&!child;i++){await new Promise(r=>setTimeout(r,50));child=window.getChildWindows()[0];}
       assert.ok(child);
       const run=code=>child.webContents.executeJavaScript(code,true);
       for(let i=0;i<100;i++){
         if(await run('!!document.querySelector("#talk:enabled")'))break;
         await new Promise(r=>setTimeout(r,80));
       }
       await require('./synthetic-speech.cjs')(run);
       await run('window.dispatchEvent(new KeyboardEvent("keydown",{code:"Space"}));true');
       await wait('document.querySelector("#composer").value.includes("expense filter")');
       const text=await evaluate('document.querySelector("#composer").value');
       console.log('Whisper transcript',text);
       assert.match(text,/do not edit any files/i);
     }finally{fs.unlinkSync(model);}
   }else{
   // Inject only the transcript boundary. The isolated recorder is exercised in t15-voice.cjs.
   const {ipcMain}=require('electron');
   ipcMain.removeHandler('desktop:voice');
   let recordings=0;
   ipcMain.handle('desktop:voice',()=>++recordings===1?'':'Explain how the expense filter works.');
   await click('.voice-open');
   await wait('document.querySelector(".voice-open:enabled")');
   assert.equal(await evaluate('document.querySelector("#composer").value'),'');
   await click('.voice-open');
   await wait('document.querySelector("#composer").value.includes("expense filter")');
   }
   assert.equal(conversations.get(setupSmoke.id).messages.length,0);
   assert.equal(fs.existsSync(join(directory,'capture.calls')),false);
   for(const [i,text] of prompts.entries()){
     await wait('document.querySelector("#composer:enabled")');
     await evaluate('document.querySelector("#composer").focus();true');
     await window.webContents.insertText(i?text:speech?' Please be brief.':' Do not edit anything.');
     await wait('document.querySelector(".auto-goal strong")?.textContent==='+JSON.stringify(['Question','Plan','Change'][i]));
     if(!i)assert.ok(!fs.existsSync(join(directory,'capture')));
     await capture('input-'+i);
     await evaluate('(()=>{const b=document.querySelector(".send-button");b.click();b.click();return true})()');
     await wait('document.querySelectorAll(".auto-goal article").length==='+String(i+1));
     await wait('document.querySelector("#composer:enabled")');
     const row=conversations.get(setupSmoke.id);
     assert.equal(row.turn?.status,'complete',row.messages.at(-1)?.text);
     assert.equal(row.messages.filter(m=>m.role==='user').length,i+1);
     assert.equal(!!row.draft,i===2);
     await capture('result-'+i);
   }
   assert.equal(reviews,2);
   assert.deepEqual(fs.readdirSync(join(directory,'safe-project')),[]);
   window.webContents.reload();
   await wait('document.readyState==="complete"&&!document.querySelector(".auto-goal")');
   await click('.project-group nav button:enabled');
   await wait('document.querySelectorAll(".auto-goal article").length===3');
   await evaluate('document.querySelector(".auto-goal summary").click();true');
   await capture('reopened');
   assert.equal(conversations.get(setupSmoke.id).messages.length,6);
   fs.writeFileSync(smokeFile,JSON.stringify({passed:true,reviews}));
   app.exit(0);
 }catch(e){console.error(e,await evaluate('document.querySelector(".notice")?.textContent'));await capture('error');app.exit(1);}
};
require('../desktop/main.cjs');
