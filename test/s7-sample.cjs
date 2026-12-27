// Source Electron only. No benchmark switches in the production app.
const {join,resolve}=require('node:path');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {dialog}=require('electron');
const directory=fs.mkdtempSync(resolve('.desktop/s7-load-'));
execFileSync('node',['test/p02-setup.mjs',directory],{windowsHide:true});
const keyboard=process.argv.includes('--keyboard');
if(keyboard){
  fs.writeFileSync(join(directory,'safe-project','value.cjs'),'module.exports = 1;');
  fs.writeFileSync(join(directory,'safe-project','sample.test.cjs'),"require('node:test')('sample-passed',()=>console.log('sample-passed'))");
}
const file=join(directory,'smoke-user-data','profiles.json');
const {codex}=JSON.parse(fs.readFileSync(file));
codex.launcher.args=[resolve('test/p02-provider.mjs'),keyboard?'hold-second':'ok'];
fs.writeFileSync(file,JSON.stringify({codex}));
Object.assign(process.env,{RIVYTT_DESKTOP_SMOKE:join(directory,'result.json'),RIVYTT_DESKTOP_SETUP_FIXTURE:join(directory,'setup.json'),RIVYTT_WORKSPACE_SMOKE:'1',RIVYTT_CHECK_DOCKER:'1'});
console.log(directory);
const harness=require.resolve('../desktop/p02-smoke.cjs');
require(harness);
require.cache[harness].exports=async({window,setupSmoke,app,smokeFile})=>{
 const evaluate=code=>window.webContents.executeJavaScript(code,true);
 const term=(action,args={})=>evaluate('window.rivyttDesktop.workspace('+JSON.stringify({action,id:setupSmoke.id,version:1,...args})+')');
 const wait=async code=>{
   const deadline=Date.now()+15000;
   while(!await evaluate('Boolean('+code+')')){
     if(Date.now()>deadline)throw Error('Timeout '+code);
     await new Promise(r=>setTimeout(r,25));
   }
 };
 const rows=[];
 let key;
 try{
   dialog.showMessageBox=async(_,o)=>({response:o.message==='Start an isolated terminal?'||
     (keyboard&&o.message==='Create this private run?')?0:1});
   await wait('document.querySelector(".project-group nav button:enabled")');
   if(keyboard){
     const press=async(keyCode,modifiers=[])=>{
       for(const type of ['keyDown','keyUp'])window.webContents.sendInputEvent({type,keyCode,modifiers});
       await evaluate('new Promise(done=>requestAnimationFrame(()=>done(true)))');
     };
     const tab=async(selector,label='')=>{
       for(let i=0;i<80;i++){
         if(await evaluate('document.activeElement.matches('+JSON.stringify(selector)+')&&document.activeElement.textContent.includes('+JSON.stringify(label)+')'))return;
         await press('Tab');
       }
       throw Error('Keyboard cannot reach '+selector+label);
     };
     await tab('.project-group nav button');await press('Space');
     await wait('document.querySelector("#composer:enabled")');
     await wait('document.querySelector("#provider-model:enabled")');
     for(let i=0;i<2;i++){
       await press('K',['control']);await wait('document.activeElement.id==="composer"');
       await window.webContents.insertText(i?'Explain test options':'What should I test first?');
       await press('Enter');
       await wait('document.querySelector("dialog,.stop-turn")');
       if(await evaluate('!!document.querySelector("dialog")')){
         await tab('dialog button','Continue without files');await press('Space');
       }
       await wait('document.querySelector(".stop-turn")');
       if(i){await tab('.stop-turn');await press('Space');}
       await wait('document.querySelector("#composer:enabled")');
     }
     await press('3',['alt']);await wait('document.activeElement.id==="checks-heading"');
     await tab('.private-check button','Review access');await press('Space');
     await wait('document.querySelector(".private-check button")?.textContent==="Approve and run"');
     await tab('.private-check button','Approve and run');await press('Space');
     await wait('document.querySelector(".private-check pre")?.textContent.includes("sample-passed")');
     await press('1',['alt']);
     await wait('document.activeElement.id==="composer"');
     await tab('.inspector-tabs [role=tab]');
     for(let i=0;i<10&&!await evaluate('document.activeElement.textContent==="Files"');i++)await press('Right');
     await tab('.workspace-file-list button','value.cjs');await press('Space');
     await tab('dialog button','Edit private copy');await press('Space');
     await tab('.editor-panes textarea');await press('A',['control']);
     await window.webContents.insertText('module.exports = 2;');
     await tab('button','Review changes (1)');await press('Space');
     await wait('document.querySelector(".plan-card")');
     await tab('button','Approve plan & create run');await press('Space');
     await wait('document.querySelector(".execution-card")');
     await tab('button','Start work');await press('Space');
     await wait('document.querySelector(".worker-row[data-state=passed]")');
     if(fs.readFileSync(join(directory,'safe-project','value.cjs'),'utf8')!=='module.exports = 1;')throw Error('Original changed');
     fs.writeFileSync(smokeFile+'.png',(await window.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());
     fs.writeFileSync(smokeFile,JSON.stringify({passed:true,keyboard:true}));
     app.exit(0);return;
   }
   await evaluate('document.querySelector(".project-group nav button:enabled").click();true');
   await wait('document.querySelector("#mode:enabled")');
   await evaluate('const mode=document.querySelector("#mode");mode.value="ask";mode.dispatchEvent(new Event("change",{bubbles:true}));true');
   await wait('document.querySelector("#provider-model:enabled")');
   key=(await term('term-open')).key;
   await term('term-write',{key,data:"node -e \"setInterval(()=>console.log('x'.repeat(80)),20)\"\r"});
   for(let i=0;i<100;i++){
     await evaluate('(()=>{localStorage.removeItem("rivytt-ui-timing");const c=document.querySelector("#composer");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(c,"Synthetic question '+i+'");c.dispatchEvent(new Event("input",{bubbles:true}));return true})()');
     await wait('document.querySelector(".send-button:enabled")');
     await evaluate('document.querySelector(".composer-area").requestSubmit();true');
     await wait('localStorage.getItem("rivytt-ui-timing")?.includes("partial-painted")');
     if(i%5===4)await evaluate('document.querySelector(".stop-turn").click();true');
     await wait('document.querySelector("#composer:enabled")');
     await wait('localStorage.getItem("rivytt-ui-timing")?.includes("response-frame")');
     const frame=await term('term-read',{key,cursor:rows.at(-1)?.cursor||0});
     const row=await evaluate('Object.fromEntries(JSON.parse(localStorage.getItem("rivytt-ui-timing")).map(t=>[t.stage,t.ms]))');
     if(frame.closed||!frame.text||!row['response-frame']&&!row['stop-confirmed'])throw Error('Missing outcome or terminal load');
     rows.push({...row,cursor:frame.cursor});
     fs.writeFileSync(smokeFile,JSON.stringify(rows));
   }
   await term('term-stop',{key});
   app.exit(0);
 }catch(error){
   console.error(error,await evaluate('document.querySelector(".notice")?.textContent||document.body.innerText.slice(0,750)'));if(key)await term('term-stop',{key}).catch(()=>{});app.exit(1);
 }
};
require('../desktop/main.cjs');
