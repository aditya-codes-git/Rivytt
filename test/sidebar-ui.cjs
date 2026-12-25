const {app,BrowserWindow,ipcMain}=require('electron');
const {resolve,join}=require('node:path');
const {mkdirSync,writeFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const Conversations=require('../desktop/conversations.cjs');
const createWorkspace=require('../desktop/workspace.cjs');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');
const directory=resolve(process.env.RIVYTT_SIDEBAR_QA||'.desktop/sidebar/source'),appRoot=resolve(process.env.RIVYTT_SIDEBAR_APP_ROOT||'.');
mkdirSync(directory,{recursive:true});app.setPath('userData',join(directory,'user-data'));
const store=new Conversations(join(directory,'history.json'));store.rows=[];const row=store.create(directory);row.title='Sidebar regression';
for(let i=0;i<150;i++)row.messages.push({id:'m'+i,role:i%2?'assistant':'user',text:'Fixture message '+i,kind:'text',at:1700000000000+i});store.save();
const workspace=createWorkspace({conversations:store,profiles:()=>({fixture:{name:'Fixture',account:'fake'}}),operation:async input=>{
 if(input.action==='repository')return {root:directory,kind:'folder',files:[],checks:[],empty:true};
 if(input.action==='context-index')return {files:[],total:0,matching:0,omitted:0};
 if(input.action==='chat-capabilities')return {version:1,transport:'restricted-cli',models:[],reason:'Fixture only.'};
 throw Error('Unexpected operation '+input.action);
}});
for(const [name,handler]of Object.entries({workspace,recent:()=>[],profiles:()=>[{id:'fixture',name:'Fixture'}],'window-theme':()=>{}}))ipcMain.handle('desktop:'+name,(_event,input)=>handler(input));
app.whenReady().then(async()=>{
 const window=new BrowserWindow({show:true,width:1440,height:960,webPreferences:{preload:join(appRoot,'desktop/preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}}),scenarios=[];
 const evaluate=code=>window.webContents.executeJavaScript(code,true);
 const wait=async code=>{const end=Date.now()+15000;while(Date.now()<end){if(await evaluate(`Boolean(${code})`))return;await new Promise(r=>setTimeout(r,40));}throw Error('Sidebar deadline '+code);};
 try{
  await window.loadFile(join(appRoot,'desktop/renderer/index.html'));await wait('document.querySelector(".project-group nav button:not([disabled])")');await evaluate('document.querySelector(".project-group nav button:not([disabled])").click();true');await wait('!document.querySelector("#composer").disabled');
  const project='.project-group-heading', nav='.project-group nav';
  await evaluate(`document.querySelector('${project}').click();true`);
  await wait(`document.querySelector('${nav}').hidden&&document.querySelector('${project} .disclosure-chevron').dataset.expanded==='false'`);
  await evaluate(`document.querySelector('${project}').click();true`);
  await wait(`!document.querySelector('${nav}').hidden&&getComputedStyle(document.querySelector('${nav}')).animationName==='reveal-workspace-content'`);
  await evaluate('document.querySelector("#account").click();true');
  await wait('document.querySelector("#account .disclosure-chevron").dataset.expanded==="true"');
  await evaluate('document.querySelector("#account-search").dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));true');
  await wait('document.querySelector("#account .disclosure-chevron").dataset.expanded==="false"');
  await evaluate('document.documentElement.dataset.effects="off";true');
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('${nav}')).animationName`),'none');
  await evaluate('document.documentElement.dataset.effects="on";true');
  window.webContents.debugger.attach('1.3');
  try{
    await window.webContents.debugger.sendCommand('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('${nav}')).animationName`),'none');
  }finally{await window.webContents.debugger.sendCommand('Emulation.setEmulatedMedia',{features:[]});window.webContents.debugger.detach();}
  await evaluate('(()=>{const t=document.querySelector("#composer");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(t,"Keep this draft");t.dispatchEvent(new Event("input",{bubbles:true}));return true;})()');
  await new Promise(r=>setTimeout(r,600));
  await evaluate('document.querySelector("[data-main-tab=Checks]").click();true');await wait('!document.querySelector("#main-panel-Checks").hidden');window.webContents.sendInputEvent({type:'keyDown',keyCode:'K',modifiers:['control']});window.webContents.sendInputEvent({type:'keyUp',keyCode:'K',modifiers:['control']});await wait('!document.querySelector("#main-panel-Chat").hidden&&document.activeElement.id==="composer"');assert.equal(await evaluate('document.querySelector("#composer").value'),'Keep this draft');
  await evaluate('document.querySelector("#composer").dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",isComposing:true,bubbles:true}));true');await new Promise(r=>setTimeout(r,80));assert.equal(row.messages.length,150,'IME confirmation must not submit the draft');
  for(const theme of ['dark','light'])for(const inspector of [false,true]){
   await evaluate(`document.documentElement.dataset.theme=${JSON.stringify(theme)};if((document.querySelector('.app').dataset.inspector==='true')!==${inspector})document.querySelector('[aria-controls=workspace-inspector]').click();true`);await new Promise(r=>setTimeout(r,220));
   const burst=await evaluate(`(async()=>{const main=document.querySelector('.conversation-panel'),composer=document.querySelector('#composer'),scroll=document.querySelector('.message-scroll'),button=document.querySelector('[aria-controls=project-sidebar]');scroll.scrollTop=120;const before=scroll.scrollTop;for(let i=0;i<20;i++)button.click();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return {expanded:button.getAttribute('aria-expanded')==='true',same:main===document.querySelector('.conversation-panel')&&composer===document.querySelector('#composer'),draft:composer.value,scrollDelta:Math.abs(before-scroll.scrollTop),transition:getComputedStyle(document.querySelector('.app')).transitionProperty};})()`);
   assert.equal(burst.expanded,true,'An even click burst must preserve the expanded state');assert.equal(burst.same,true);assert.equal(burst.draft,'Keep this draft');
   const frames=await evaluate(`(async()=>{const main=document.querySelector('.conversation-panel'),button=document.querySelector('[aria-controls=project-sidebar]'),frames=[];for(let i=0;i<30;i++){button.click();await new Promise(r=>requestAnimationFrame(r));const collapsed=document.querySelector('.app').dataset.sidebarCollapsed==='true',sidebar=document.querySelector('.sidebar').getBoundingClientRect();frames.push({same:main===document.querySelector('.conversation-panel'),opacity:Number(getComputedStyle(main).opacity),width:sidebar.width,expected:collapsed?62:232,animation:getComputedStyle(main).animationName});}return frames;})()`);
   assert.ok(frames.every(frame=>frame.same&&frame.opacity===1&&Math.abs(frame.width-frame.expected)<1&&frame.animation==='none'),'Sidebar changes must not animate or fade the main surface');assert.ok(burst.scrollDelta<2,'Unchanged content must retain its scroll position');
   const details=await evaluate(`(async()=>{const main=document.querySelector('.conversation-panel'),composer=document.querySelector('#composer'),button=document.querySelector('[aria-controls=workspace-inspector]'),before=button.getAttribute('aria-expanded');for(let i=0;i<20;i++)button.click();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const parity=button.getAttribute('aria-expanded')===before;let stable=true;for(let i=0;i<30;i++){button.click();await new Promise(r=>requestAnimationFrame(r));stable=stable&&main===document.querySelector('.conversation-panel')&&Number(getComputedStyle(main).opacity)===1;}return {parity,stable,sameDraft:composer.value==='Keep this draft',sameComposer:composer===document.querySelector('#composer'),finalParity:button.getAttribute('aria-expanded')===before};})()`);
   assert.deepEqual(details,{parity:true,stable:true,sameDraft:true,sameComposer:true,finalParity:true});scenarios.push({theme,inspector,burst,frames:frames.length,details});
  }
  window.setSize(800,850);await wait('matchMedia("(max-width: 900px)").matches&&document.querySelector("[aria-controls=project-sidebar]").getAttribute("aria-expanded")==="false"');
  const compactStable=await evaluate(`(async()=>{
   const toggle=document.querySelector('[aria-controls=project-sidebar]'),app=document.querySelector('.app'),composer=document.querySelector('#composer');
   let stable=true;
   for(let i=0;i<40;i++){
    toggle.click();await new Promise(resolve=>requestAnimationFrame(resolve));
    stable=stable&&(app.dataset.navigationOpen==='true')===(i%2===0)&&app.dataset.inspector==='false'&&document.querySelector('#composer')===composer;
   }
   return stable&&composer.value==='Keep this draft';
  })()`);
  assert.equal(compactStable,true,'Compact drawer must toggle without opening the inspector or replacing the composer');
  writeFileSync(join(directory,'result.json'),JSON.stringify({passed:true,scenarios,clicks:440,keyboardCompose:true,imeGuard:true,compactStable,realProviderCalls:0},null,2));
 }catch(error){writeFileSync(join(directory,'result.json'),JSON.stringify({passed:false,error:error.stack,scenarios},null,2));process.exitCode=1;}
 finally{window.destroy();app.exit(process.exitCode||0);}
});
