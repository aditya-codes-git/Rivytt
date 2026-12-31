const assert=require('node:assert/strict');
const {writeFileSync,readFileSync,readdirSync}=require('node:fs');
const {setTimeout:delay}=require('node:timers/promises');

module.exports=async({window,dialog,ipcMain,app,smokeFile,setupSmoke,conversations,testClose,inTray,reopen})=>{
 const wc=window.webContents;
 const phases=[],audits=[];
 const transcript='The minimum expense filter hides amounts equal to the cutoff. Fix the boundary.';
 const originalPicker=dialog.showOpenDialog,originalSave=dialog.showSaveDialog,originalConfirm=dialog.showMessageBox;
 let recordings=0,picks=0;
 dialog.showOpenDialog=async(_window,options)=>++picks===1?{canceled:true,filePaths:[]}:{canceled:false,filePaths:[options.title==='Open a Git repository'?setupSmoke.git:setupSmoke.project]};
 dialog.showSaveDialog=async()=>({canceled:false,filePath:setupSmoke.create});
 dialog.showMessageBox=async()=>({response:0});
 ipcMain.removeHandler('desktop:voice');
 ipcMain.handle('desktop:voice',(_event,action)=>{if(action==='open'){recordings++;return transcript;}return null;});
 const ev=code=>wc.executeJavaScript(code,true);
 async function actionShape(selector){
   return ev(`(()=>{
     const button=document.querySelector(${JSON.stringify(selector)});
     const bounds=button.getBoundingClientRect(),style=getComputedStyle(button);
     return {width:bounds.width,height:bounds.height,radius:style.borderRadius};
   })()`);
 }
 async function type(selector,value){
   await ev(`(()=>{
     const input=document.querySelector(${JSON.stringify(selector)});
     const prototype=input instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
     Object.getOwnPropertyDescriptor(prototype,'value').set.call(input,${JSON.stringify(value)});
     input.dispatchEvent(new Event('input',{bubbles:true}));
   })()`);
 }
 async function wait(expression){
   for(let index=0;index<350;index++){
     if(await ev('Boolean('+expression+')'))return;
     await delay(50);
   }
   throw Error('T8 deadline '+expression+' · '+(await ev('document.body.innerText')).slice(-1250));
 }
 const key=(keyCode,modifiers=[])=>{
   wc.sendInputEvent({type:'keyDown',keyCode,modifiers});
   if(!modifiers.length&&keyCode==='Space')wc.sendInputEvent({type:'char',keyCode:' '});
   wc.sendInputEvent({type:'keyUp',keyCode,modifiers});
 };
 const keyTarget=async selector=>{
   const target='document.querySelector('+JSON.stringify(selector)+')';
   await wait(target+'&&'+target+'.getClientRects().length');
   await ev(target+'.focus();true');
 };
 async function palette(query){
   key('P',['control']);
   await wait('document.activeElement.getAttribute("aria-label")==="Search commands and tasks"');
   await wc.insertText(query);
 }
 async function shot(name){
   await delay(260);
   const image=await wc.capturePage(undefined,{stayHidden:true,stayAwake:true});
   writeFileSync(smokeFile+'.'+name+'.png',image.toPNG());
 }
 const command=(action,data)=>ev('window.rivyttDesktop.workspace('+JSON.stringify({version:1,action,...data})+')');
 const click=async label=>{
   const button='[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==='+JSON.stringify(label)+'&&!b.disabled&&b.getClientRects().length)';
   await wait(button);await ev('('+button+').click();true');
 };
 try{
   await wait('document.querySelector(".project-group nav button:enabled")');
   await wait('document.activeElement.id==="composer"&&document.querySelector(".app").dataset.home==="true"');
   assert.ok(await ev(`Promise.all([document.fonts.load('650 34px Geist'),document.fonts.load('450 13px "Geist Mono"')])
     .then(groups=>groups.every(group=>group.some(font=>font.status==='loaded')))`));
   await click('Fix a bug');
   await wait('document.activeElement.id==="composer"&&document.querySelector("#composer").value==="Fix the issue where "');
   await type('#composer','');
   assert.equal(await ev('document.querySelector("#workspace-inspector").inert'),true);
   await ev(readFileSync(setupSmoke.axePath,'utf8')+';true');
   const auditPage=()=>ev('axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21aa"]}}).then(r=>({violations:r.violations.map(v=>({id:v.id,targets:v.nodes.map(node=>node.target)})),incomplete:r.incomplete.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)}))}))');
   if(setupSmoke.picker){
     await ev("localStorage.setItem('rivytt-connected','off');true");
     wc.reload();await delay(200);
     await wait('document.querySelector(".project-group nav button:enabled")&&document.querySelector("#composer")');
     const expected={none:0,codex:1,both:2}[setupSmoke.picker];
     const id=setupSmoke.target,row=conversations.get(id),before=row.messages.length;
     await ev(`localStorage.setItem(${JSON.stringify('rivytt-account:'+id)},'retired-account');
      localStorage.setItem(${JSON.stringify('rivytt-auto:'+id)},'on');
      [...document.querySelectorAll('.project-group nav button')].find(b=>b.textContent.includes('New task')).click();true`);
     await wait('document.querySelector("#account")?.getAttribute("aria-label")==="Account unavailable"');
     await type('#composer','What is a leap year?');
     await wait('document.querySelector(".send-button:enabled")');
     await ev('document.querySelector(".send-button").click();true');
     await wait('document.querySelector(".notice")?.innerText.includes("Selected account unavailable")');
     assert.equal(row.messages.length,before);
     assert.equal(await ev('document.querySelector("#composer").value'),'What is a leap year?');
     await ev('document.querySelector("#account").click();true');
     await wait('document.activeElement.id==="account-search"');
     assert.equal(await ev('document.querySelectorAll(".picker-providers button[aria-pressed]:enabled").length'),expected);
     assert.equal(await ev('document.querySelector(".account-picker-options")'),null);
     if(expected){
       await ev('document.querySelector("[aria-label=\\"Select Codex\\"]").click();true');
       await wait(`document.querySelector('[data-model="gpt-6.2-sol"][aria-pressed=true]')`);
       assert.equal(await ev("localStorage.getItem('rivytt-connected')"),'off');
       await ev('document.querySelector("[aria-label=\\"Agent account\\"]").click();true');
       await wait('document.querySelector("#agent-accounts [aria-pressed=true]")');
       key('Escape');await wait('!document.querySelector("#agent-accounts")&&document.querySelector("#provider-model")');
       await shot('provider-model');
       key('Escape');await wait('!document.querySelector("#account-picker-panel")');
       if(before){
         await ev('document.querySelector("#main-panel-Chat").scrollTop=30;true');
         await delay(100);
       }
       await ev('document.querySelector(".send-button").click();true');
       await wait('document.querySelector(".message.assistant strong")?.textContent==="formatting"');
       await wait('document.querySelector("#composer").value===""&&!document.querySelector("#composer").readOnly');
       assert.equal(row.turn.profile,'codex');
       assert.equal(row.turn.model,'gpt-6.2-sol');
       if(before){
         await wait('document.querySelector(".new-activity")?.textContent.trim()==="Jump to latest"');
         assert.equal(await ev('document.querySelector("#main-panel-Chat").scrollTop'),30);
         await click('Jump to latest');
         assert.ok(await ev('(()=>{const e=document.querySelector("#main-panel-Chat");return e.scrollHeight-e.clientHeight-e.scrollTop<2})()'));
       }
       await wait('document.querySelector(".code-toolbar")?.innerText.includes("javascript")');
       const codeCopy='document.querySelector(".code-toolbar button[aria-label=\\"Copy code\\"]")';
       await ev(codeCopy+'.click();true');
       await wait('document.querySelector(".code-toolbar button")?.textContent==="Copied"');
       assert.match(await require('electron').clipboard.readText(),/^const leap = year/);
       await shot('chat-code-dark');
       await ev('document.documentElement.dataset.theme="light";true');await shot('chat-code-light');
     }else{
       await wait('document.querySelector("#account-picker-panel").textContent.includes("Connect an account")');
       await shot('no-account');
     }
     writeFileSync(smokeFile,JSON.stringify({passed:true,packaged:app.isPackaged,profiles:expected,staleDraftPreserved:true,model:row.turn?.model}));
     app.exit(0);return;
   }
   async function settingsShot(name){
     await shot(name);
     const audit=await auditPage();
     audits.push({name,...audit});
     assert.deepEqual(audit.violations,[]);
   }
   await ev('document.documentElement.dataset.theme="dark";true');await shot('home-dark');
   assert.equal(await ev(`(()=>{
     const location=document.querySelector('.composer-project-row');
     const shell=document.querySelector('.composer-shell');
     const overlap=location.getBoundingClientRect().bottom-shell.getBoundingClientRect().top;
     return !shell.contains(location)&&overlap>=0&&overlap<=12;
   })()`),true);
   assert.equal(await ev('document.querySelector(".composer-toolbar").children[1].classList.contains("account-picker")'),true);
   const sendShape=await actionShape('.send-button');
   assert.deepEqual(sendShape,{width:40,height:40,radius:'50%'});
   const darkPalette=await ev(`(()=>{
     const style=getComputedStyle(document.documentElement);
     function luminance(token){
       const weights=[.2126,.7152,.0722];
       return style.getPropertyValue('--'+token).trim().slice(1).match(/../g)
         .map(hex=>parseInt(hex,16)/255)
         .map(srgb=>srgb<=.04045?srgb/12.92:((srgb+.055)/1.055)**2.4)
         .reduce((sum,value,index)=>sum+value*weights[index],0);
     }
     const layers=['canvas','panel','composer-bg','popup'].map(luminance);
     return {layers:layers.every((value,index)=>!index||value>layers[index-1]),
       muted:(luminance('muted')+.05)/(luminance('popup')+.05),
       action:(luminance('accent')+.05)/(luminance('accent-ink')+.05)};
   })()`);
   assert.ok(darkPalette.layers);
   assert.ok(darkPalette.muted>=4.5&&darkPalette.action>=4.5);
   await ev('document.querySelector(".rail-footer button[aria-label=Settings]").click();true');
   await wait('document.querySelector(".settings-page[open] #color-theme")');
   await settingsShot('general');
   await click('Agents');await wait('document.querySelector("#account-tab-codex")');
   await settingsShot('agents');await click('Dictation');await settingsShot('dictation');
   await click('Shortcuts');await settingsShot('shortcuts');
   await click('General');
   await ev('const theme=document.querySelector("#color-theme");theme.value="light";theme.dispatchEvent(new Event("change",{bubbles:true}));true');
   await wait('document.documentElement.dataset.theme==="light"');await settingsShot('settings-light');
   await ev('document.querySelector(".settings-back").click();true');await wait('!document.querySelector("dialog[open]")');
   phases.push('settings navigation, agents, dictation, shortcuts and theme');
   await ev('document.documentElement.dataset.theme="light";true');await shot('home-light');
   assert.deepEqual(await actionShape('.send-button'),sendShape);
   wc.setZoomFactor(2);await delay(250);
   assert.ok(await ev('["#composer",".send-button",".project-origin button"].every(selector=>{const r=document.querySelector(selector).getBoundingClientRect();return r.width>0&&r.top>=0&&r.bottom<=innerHeight&&r.right<=innerWidth})'));
   await shot('home-zoom');wc.setZoomFactor(1);await delay(250);
   await ev('document.querySelector(".rail-footer button[aria-label=Settings]").click();true');
   await wait('document.querySelector("#color-theme")');
   await ev('document.querySelector("#color-theme").value="dark";document.querySelector("#color-theme").dispatchEvent(new Event("change",{bubbles:true}));true');
   await wait('document.documentElement.dataset.theme==="dark"');
   key('Escape');await wait('!document.querySelector("dialog[open]")');
   await ev('document.querySelector(".voice-open").click();true');
   await wait('document.querySelector("#composer").value==='+JSON.stringify(transcript));
   await click('Standalone session');await click('New project');await click('Open a local folder');
   await wait('document.querySelector("dialog[open] .project-choices button:enabled")');
   assert.equal(picks,1);
   assert.equal(await ev('document.querySelector("#composer").value'),transcript);
   key('Escape');await wait('!document.querySelector("dialog[open]")');
   await click('Standalone session');await click('New project');await shot('project-picker');await click('Open a local folder');
   await wait('document.activeElement.id==="composer"&&!document.querySelector("#composer").disabled&&document.querySelector(".app").dataset.home==="false"');
   const row=conversations.rows.find(item=>item.project===setupSmoke.project);
   assert.ok(row);const id=row.id;
   assert.equal(await ev('document.querySelector("#mode, .auto-goal, .task-options-controls")'),null);
   assert.equal(await ev('document.querySelector("#workspace-inspector").inert'),true);
   await shot('first-run');
   assert.equal(await ev('document.querySelector("#composer").value'),transcript);
   assert.equal(recordings,1);assert.equal(row.messages.length,0);
   const choosePermission=async mode=>{
     await ev('document.querySelector(".permission-picker>.menu-trigger").click();true');
     await wait('document.querySelectorAll(".permission-picker [data-permission]").length===4');
     await ev('document.querySelector('+JSON.stringify('.permission-picker [data-permission="'+mode+'"]')+').click();true');
     await wait('document.querySelector(".permission-picker>.menu-trigger").getAttribute("aria-label").includes('+
       JSON.stringify({ask:'Ask for approval',full:'Full access',auto:'Approve for me',bypass:'Bypass permissions'}[mode])+')');
     assert.equal(row.permissionPolicy.mode,mode);
   };
   for(const theme of ['dark','light']){
     await ev('document.documentElement.dataset.theme='+JSON.stringify(theme)+';document.querySelector(".permission-picker>.menu-trigger").click();true');
     await wait('document.querySelectorAll(".permission-picker [data-permission]").length===4');
       const compact=await ev(`(()=>{
         const panel=document.querySelector('.permission-picker .flyout-options');
         const label=panel.querySelector('strong');
         return {height:panel.getBoundingClientRect().height,margin:getComputedStyle(label).margin,
           alert:getComputedStyle(label).color};
       })()`);
       assert.ok(compact.height<280,'Permission menu height: '+compact.height);
       assert.equal(compact.margin,'0px');
       assert.equal(compact.alert,theme==='dark'?'rgb(255, 105, 86)':'rgb(180, 35, 24)');
     await shot('permissions-'+theme);
     assert.deepEqual((await auditPage()).violations,[]);
     key('Escape');await wait('!document.querySelector(".permission-picker .flyout-options")');
   }
   await choosePermission('ask');
   await ev('window.permissionProbe=window.rivyttDesktop.workspace('+JSON.stringify({version:1,id,action:'term-write',key:require('node:crypto').randomUUID(),data:'echo fixture\n'})+').then(()=>({unexpected:true}),error=>({denied:error.message}));true');
   await wait('document.querySelector("[aria-label=Permission]")');
   await shot('permission-boundary');
   await ev('[...document.querySelectorAll("[aria-label=Permission] button")].find(button=>button.textContent.trim()==="Cancel").click();true');
   const denied=await ev('window.permissionProbe');
   assert.match(denied.denied,/Action denied/);
   let elevationPrompts=0;
   dialog.showMessageBox=async()=>{elevationPrompts++;return {response:0};};
   await choosePermission('full');
   assert.equal(elevationPrompts,0);
   await choosePermission('bypass');
   assert.equal(elevationPrompts,1);
   await choosePermission('auto');
   await ev('document.documentElement.dataset.theme="dark";true');
   phases.push('four permission modes, backend denial, elevated confirmation and both theme menus');
   await shot('dictated-draft');
   assert.equal(await ev('document.querySelector(".app").dataset.composerCentered'), 'true');
   assert.ok(await ev(`(()=>{
     const input=document.querySelector('#composer');
     return input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true,isComposing:true}))&&
       input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true,shiftKey:true}));
   })()`));
   assert.equal(row.messages.length,0);
   phases.push('focused home, 200% zoom, cancel and offline transcript handoff');

   await keyTarget('#account');key('Space');
   await wait('document.activeElement.id==="account-search"');
   await ev('document.querySelector("[aria-label=\\"Select Antigravity\\"]").click();true');
   await wait('document.querySelector("[data-model=gemini-fixture]")');
   await wait('document.querySelector("#provider-effort")');
   await ev('document.querySelector("#provider-effort").click();true');
   await wait('document.activeElement.matches("#effort-menu input[type=range]")');
   key('Right');
   await wait('document.activeElement.getAttribute("aria-valuetext")==="High"');
   assert.equal(await ev('document.querySelectorAll("#effort-menu .effort-step").length'),2);
   assert.ok(await ev(`(()=>{
     const rail=document.querySelector('.effort-slider').getBoundingClientRect();
     const thumb=document.querySelector('.effort-thumb').getBoundingClientRect();
     const fill=document.querySelector('.effort-fill').getBoundingClientRect();
     return thumb.width===thumb.height&&thumb.height>rail.height&&fill.height===rail.height;
   })()`));
   await shot('antigravity-effort');
   await ev('document.documentElement.dataset.theme="light";true');
   await shot('antigravity-effort-light');
   await ev('document.documentElement.dataset.theme="dark";true');
   const slider=await ev(`(()=>{
     const track=document.querySelector('.effort-track').getBoundingClientRect();
     return {left:track.left,width:track.width,y:Math.round(track.y+track.height/2),
       panelLeft:document.querySelector('#account-picker-panel').getBoundingClientRect().left};
   })()`);
   const dragX=Math.round(slider.left+slider.width*.3);
   wc.sendInputEvent({type:'mouseDown',x:Math.round(slider.left+slider.width),y:slider.y,button:'left',clickCount:1});
   wc.sendInputEvent({type:'mouseMove',x:dragX,y:slider.y});
   await wait(`(()=>{
     const slider=document.querySelector('.effort-slider');
     return slider.dataset.dragging==='true'&&Math.abs(parseFloat(slider.style.getPropertyValue('--effort-position'))-30)<2
       &&document.querySelector('#provider-effort').innerText.includes('High');
   })()`);
   wc.sendInputEvent({type:'mouseUp',x:dragX,y:slider.y,button:'left',clickCount:1});
   await wait('document.querySelector("#provider-effort").innerText.includes("Low")');
   assert.ok(Math.abs((await ev('document.querySelector("#account-picker-panel").getBoundingClientRect().left'))-slider.panelLeft)<1);
   key('Right');
   await wait('document.activeElement.getAttribute("aria-valuetext")==="High"');
   key('Escape');
   await wait('!document.querySelector("#effort-menu")&&document.querySelector("#provider-effort").innerText.includes("High")');
   await keyTarget('#account-search');
   await wc.insertText('fixture gemini');
   key('Down');await wait('document.activeElement.dataset.model==="gemini-fixture"');
   await shot('model-picker');
   key('Escape');await wait('document.activeElement.id==="account"&&!document.querySelector("#account-picker-panel")');
   key('Space');await wait('document.activeElement.id==="account-search"');
   await wc.insertText('fixture gemini');key('Return');
   await wait('document.activeElement.id==="account"&&document.querySelector("#account").innerText.includes("Fixture Gemini")');
   await ev('document.querySelector("#account").click();true');
   await wait('document.querySelector("#provider-model")');
   assert.equal(await ev(`(()=>{
     const picker=document.querySelector('#account-picker-panel');
     const account=picker?.querySelector('[aria-label="Agent account"]');
     const models=picker?.querySelector('#provider-model');
     return !!(account&&models&&(account.compareDocumentPosition(models)&Node.DOCUMENT_POSITION_FOLLOWING)&&!picker.textContent.includes('Use automatic selection')&&!picker.textContent.includes('Provider default'));
   })()`),true);
   key('Escape');
   phases.push('provider search and arrow navigation, Escape restores focus, Enter selects');

   await command('local-draft',{id,revision:row.revision,check:'pricing.test.cjs',
     edits:[{path:'pricing.cjs',fileHash:setupSmoke.fixtureHash,after:'module.exports=(amount,min)=>amount>=min;\n'}]});
   await wait('document.querySelector("#main-tab-Changes")?.innerText.includes("1")');
   await click('Review changes');phases.push('review local changes from chat');
   await wait('document.activeElement.id==="changes-heading"');
   key('Tab');
   await wait('document.activeElement.matches(".change-task .diff-files button")');key('Return');
   await wait('document.querySelector(".change-task .diff-files [aria-pressed=true]")');
   const diffText=()=>ev('Array.from(document.querySelectorAll(".diff-row .diff-cell[data-kind]:not([data-kind=empty]) code"),n=>n.textContent)');
   const unified=await diffText();
   assert.equal(unified.length,2);
   assert.ok(unified.some(line=>line.includes('>=min')));
   await shot('diff-unified');
   await click('Split');await wait('document.querySelector(".diff-code").dataset.layout==="split"');
   assert.deepEqual(await diffText(),unified);
   await click('Copy patch');
   await wait('document.querySelector(".diff-toolbar [role=status]").textContent==="Patch copied"');
   assert.match(await require('electron').clipboard.readText(),/\+module\.exports=.*>=min/);
   assert.equal(readFileSync(require('node:path').join(setupSmoke.project,'pricing.cjs'),'utf8'),'module.exports=(amount,min)=>amount>min;\n');
   await shot('diff-split');
   await ev('document.documentElement.dataset.theme="light";true');await shot('diff-split-light');
   await ev('document.documentElement.dataset.theme="dark";true');
   phases.push('unified and split show the same patch, clipboard works, browse leaves project intact');
   const railWidth=()=>ev('Number(document.querySelector(".pane-resizer.navigation")?.getAttribute("aria-valuenow"))');
   const initialWidth=await railWidth();
   await keyTarget('.pane-resizer.navigation');key('Right');
   await wait('Number(document.querySelector(".pane-resizer.navigation").getAttribute("aria-valuenow"))==='+String(initialWidth+10));
   await shot('before-switch');

   await palette('Review the stalled check');
   key('Tab');await wait('document.activeElement.innerText.includes("Needs you")');
   key('Space');await wait('document.activeElement.getAttribute("aria-pressed")==="true"');key('Tab');await wait('document.activeElement.innerText.includes("Review the stalled check")');
   key('Return');await wait('document.querySelector("h1").textContent==="Review the stalled check"&&document.activeElement.id==="checks-heading"');
   await shot('blocker');
   await keyTarget('.pane-resizer.navigation');key('Right');
   await wait('Number(document.querySelector(".pane-resizer.navigation").getAttribute("aria-valuenow"))==='+String(initialWidth+20));
   await palette('Resume previous task');key('Return');
   await wait('document.activeElement.id==="changes-heading"&&document.querySelector(".change-task .diff-files [aria-pressed=true]")');
   assert.equal(await railWidth(),initialWidth+10);
   await shot('resumed-diff');
   key('1',['alt']);await wait('document.activeElement.id==="composer"&&document.querySelector("#composer").value==='+JSON.stringify(transcript));
   phases.push('keyboard blocker link and resume restore exact diff and unsent draft');

   await palette('pricing.cjs');
   key('Return');await wait('document.querySelector("dialog")?.getAttribute("aria-label")==="Local file preview"');
   key('Escape');await wait('!document.querySelector("dialog[open]")');
   await palette('expense-demo');key('Tab');key('Tab');
   await wait('document.activeElement.innerText.includes("expense-demo")');
   key('Tab');await wait('document.activeElement.getAttribute("aria-label")?.startsWith("Pin ")');
   key('Space');await wait('document.activeElement.getAttribute("aria-label")?.startsWith("Unpin ")');
   key('Escape');await wait('document.querySelector(".rail-group summary")');
   assert.ok(await ev('[...document.querySelectorAll(".rail-group summary")].some(el=>el.textContent==="Pinned")'));
   phases.push('unified search opens a file and pins a task');

   const start=performance.now();
   for(let i=0;i<100;i++){
     const changes=i%2===0;
     key(changes?'2':'1',['alt']);
     await wait('document.activeElement.id==='+JSON.stringify(changes?'changes-heading':'composer'));
   }
   const switchesMs=performance.now()-start;
   assert.equal(await ev('document.querySelector("#composer").value'),transcript);
   phases.push('100 alternating keyboard switches with focus and draft intact');
   for(const theme of ['dark','light']){
   await ev('document.documentElement.dataset.theme='+JSON.stringify(theme)+';true');
   const toggles=await ev(`(async()=>{
     const app=document.querySelector('.app');
     const controls=['project-sidebar','workspace-inspector'].map(id=>document.querySelector('[aria-controls="'+id+'"]'));
     let frames=0;
     const initial=controls.map(button=>button.getAttribute('aria-expanded'));
     const composer=document.querySelector('#composer'),value=composer.value;
     for(let i=0;i<24;i++){
       for(const button of controls){
         for(let pass=0;pass<2;pass++){
           const previous=button.getAttribute('aria-expanded');
           button.click();await new Promise(requestAnimationFrame);
           if(previous!==button.getAttribute('aria-expanded')&&composer===document.querySelector('#composer')&&composer.value===value&&composer.getClientRects().length&&getComputedStyle(app).opacity==='1')frames++;
         }
       }
     }
     return {frames,stable:frames===96&&composer===document.querySelector('#composer')&&composer.value===value&&
       controls.every((button,i)=>button.getAttribute('aria-expanded')===initial[i]),initial,final:controls.map(button=>button.getAttribute('aria-expanded')),width:app.scrollWidth,viewport:innerWidth,doc:document.documentElement.scrollWidth,panes:[...app.children].map(el=>[el.className,el.getBoundingClientRect().right])};
   })()`);
   assert.ok(toggles.stable&&toggles.width<=toggles.viewport,JSON.stringify(toggles));
   phases.push(theme+' · 96 rapid panel toggles retain the composer and final rail state');
   }

   wc.debugger.attach('1.3');
   try{
     await wc.debugger.sendCommand('Accessibility.enable');
     await wc.debugger.sendCommand('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
     assert.equal(await ev('matchMedia("(prefers-reduced-motion: reduce)").matches'),true);
     for(const scale of [1,1.25,1.5,2])for(const theme of ['dark','light']){
       wc.setZoomFactor(scale);
       await ev(`document.documentElement.dataset.theme=${JSON.stringify(theme)};document.documentElement.dataset.effects='off';true`);
       await delay(150);
       assert.equal(await ev('document.documentElement.scrollWidth<=innerWidth'),true);
       if(scale===2){
         assert.equal(await ev('document.querySelector(".rail-search").getClientRects().length===0'),true);
         await ev('document.querySelector("[aria-controls=project-sidebar]").click();true');
         await wait('document.querySelector(".rail-search").getClientRects().length>0');
         await ev('document.querySelector("[aria-controls=project-sidebar]").click();true');
       }
       assert.equal(await ev('(()=>{const r=document.querySelector(".send-button").getBoundingClientRect();return r.width>0&&r.bottom<=innerHeight+1&&r.right<=innerWidth+1})()'),true);
       const audit=await auditPage();
       assert.deepEqual(audit.violations,[]);
       const {nodes}=await wc.debugger.sendCommand('Accessibility.getFullAXTree');
       for(const name of ['Message Rivytt','Dictate request','Send message'])assert.ok(nodes.some(node=>!node.ignored&&node.name?.value===name),name);
       await shot(theme+'-'+scale);
       audits.push({scale,theme,...audit});
     }
   }finally{wc.debugger.detach();}
   phases.push('both themes, reduced motion, enlarged layouts and accessibility tree');

   wc.setZoomFactor(1);
   await keyTarget('#composer');
   await type('#composer','What is the expected cutoff?');
   await wait('document.querySelector("#composer").value==="What is the expected cutoff?"');
   key('Return');
   await wait('document.body.innerText.includes("Google fixture answer.")');
   assert.equal(await ev('document.querySelector(".composer-project-row")'),null);
   await keyTarget('#composer');await wc.insertText('What should the cutoff include next?');key('Return');
   await wait('document.querySelector(".stop-turn:enabled")&&document.querySelector(".working-note")?.textContent.includes("Provider")');
   assert.deepEqual(await actionShape('.stop-turn'),sendShape);
   await shot('composer-stop');
   await ev('document.querySelector(".stop-turn").click();true');
   await wait('document.body.innerText.includes("Interrupted · incomplete")&&!document.querySelector("#composer").readOnly');
   const timings=await ev('JSON.parse(localStorage.getItem("rivytt-ui-timing")||"[]")');
   const ack=timings.filter(entry=>entry.stage==='acknowledgement-painted').map(entry=>entry.ms);
   assert.equal(ack.length,2);
   assert.ok(Math.max(...ack)<100,'Send acknowledgement: '+ack.join(', '));
   const stop=timings.find(entry=>entry.stage==='stop-requested');
   const confirmed=timings.find(entry=>entry.stage==='stop-confirmed'&&entry.requestId===stop?.requestId);
   const stopMs=confirmed&&stop?confirmed.ms-stop.ms:Infinity;
   assert.ok(stopMs<250,'Stop confirmation: '+stopMs);
   phases.push('Auto acknowledgement and Stop meet local budgets');
   const home=async()=>{
     await wait('document.querySelector(".home-link:enabled")');
     await ev('document.querySelector(".home-link").click();true');
     await wait('document.activeElement.id==="composer"&&document.querySelector(".app").dataset.home==="true"');
   };
   await home();
   await wc.insertText('What is a leap year?');key('Return');
   await click('Send as standalone chat');
   await wait('document.body.innerText.includes("Google fixture answer.")&&!document.querySelector("#composer").disabled');
   const standalone=conversations.rows.find(item=>item.standalone);
   assert.equal(standalone.project,'');assert.equal(standalone.messages.length,2);
   await assert.rejects(command('dev',{id:standalone.id,version:1,op:'status'}),/Open a project/);
   await shot('standalone');
   phases.push('home Send delivers once to standalone chat with project tools blocked');
   await home();await click('Standalone session');await click('New project');await click('Open a Git repository');
   await wait('document.querySelector(".project-picker").textContent.trim()==="git-demo"&&!document.querySelector("#composer").disabled');
   await home();await click('Standalone session');await click('New project');await click('Start a new folder');
   await wait('document.querySelector(".project-picker").textContent.trim()==="created-demo"&&!document.querySelector("#composer").disabled');
   assert.deepEqual(readdirSync(setupSmoke.create),[]);
   phases.push('Git repository and new empty folder');
   dialog.showMessageBox=originalConfirm;
   const expectPrompt=message=>wait('document.querySelector(".rivytt-confirmation[open] h2")?.textContent==='+JSON.stringify(message));
   const answerPrompt=label=>ev(`[...document.querySelectorAll('.rivytt-confirmation[open] button')].find(button=>button.textContent===${JSON.stringify(label)}).click();true`);
   const deleteButton=label=>ev(`document.querySelector('button[aria-label='+CSS.escape(${JSON.stringify(label)})+']').click();true`);
   await deleteButton('Delete chat '+standalone.title);
   await expectPrompt('Delete this chat?');
   assert.equal(await ev('document.activeElement.textContent'),'Cancel');
   key('Escape');
   await wait('document.querySelector(".home-link:enabled")');
   assert.equal(conversations.get(standalone.id),standalone);
   await deleteButton('Delete chat '+standalone.title);
   await expectPrompt('Delete this chat?');
   await answerPrompt('Delete chat');
   await wait('!document.querySelector(".project-navigation nav[aria-label=Sessions] .session-row")');
   assert.throws(()=>conversations.get(standalone.id),/Conversation not found/);
   await deleteButton('Delete project created-demo');
   await expectPrompt('Delete this project from Rivytt?');
   await answerPrompt('Delete project');
   await wait(`document.querySelector(".app").dataset.home==="true"&&!document.querySelector('nav[aria-label="created-demo tasks"]')`);
   assert.deepEqual(readdirSync(setupSmoke.create),[]);
   await ev('document.querySelector(".rail-footer button[aria-label=Settings]").click();true');
   await click('Storage');
   await click('Delete all chats');
   await expectPrompt('Delete all local chats?');
   assert.equal(await ev('document.querySelectorAll("dialog[open]").length'),2);
   await shot('in-app-delete-light');
   key('Escape');
   await wait('document.querySelector(".settings-page[open]")&&!document.querySelector(".rivytt-confirmation[open]")');
   assert.ok(conversations.rows.length);
   await click('Delete all chats');
   await expectPrompt('Delete all local chats?');
   await answerPrompt('Delete all chats');
   await wait('document.querySelector(".delete-chat-history:disabled")&&document.querySelector(".settings-page").innerText.includes("chats deleted.")');
   const reloaded=new (require('./conversations.cjs'))(conversations.file);
   assert.equal(reloaded.rows.length,0);
   assert.ok(reloaded.listProjects().some(project=>project.path===setupSmoke.project));
   assert.ok(!reloaded.listProjects().some(project=>project.path===setupSmoke.create));
   assert.equal(readFileSync(require('node:path').join(setupSmoke.project,'pricing.cjs'),'utf8'),'module.exports=(amount,min)=>amount>min;\n');
   key('Escape');
   await wait('!document.querySelector("dialog[open]")');
   await ev(`document.querySelector('nav[aria-label="expense-demo tasks"] .project-new-chat').click();true`);
   await wait(`document.querySelector(".project-picker")?.textContent.trim()==="expense-demo"&&document.querySelector('nav[aria-label="expense-demo tasks"] .session-row')`);
   phases.push('cancel and confirm chat deletion, remove project without touching files, clear local history and reopen retained project');
   await ev('document.documentElement.dataset.theme="dark";true');
   testClose();testClose();
   await expectPrompt('Keep Rivytt running?');
   await shot('in-app-close-dark');
   await answerPrompt('Cancel');
   await wait('!document.querySelector(".rivytt-confirmation[open]")');
   assert.ok(!window.isDestroyed()&&!inTray());
   testClose();
   await expectPrompt('Keep Rivytt running?');
   await answerPrompt('Keep running in background');
   await wait('!document.querySelector(".rivytt-confirmation[open]")');
   assert.ok(inTray());
   reopen();
   assert.ok(!inTray());
   testClose();
   await expectPrompt('Keep Rivytt running?');
   phases.push('in-app close supports cancel, background work, reopen and explicit quit');
   writeFileSync(smokeFile,JSON.stringify({passed:true,packaged:app.isPackaged,phases,audits,switchesMs,ack,stopMs},null,2));
   void answerPrompt('Stop work and quit').catch(()=>{});
   await delay(8000);
   throw Error('Explicit quit did not close Rivytt');
 }catch(error){
   writeFileSync(smokeFile,JSON.stringify({passed:false,error:error.stack,phases,audits},null,2));
   await shot('failure').catch(()=>{});app.exit(1);
 }finally{dialog.showOpenDialog=originalPicker;dialog.showSaveDialog=originalSave;dialog.showMessageBox=originalConfirm;}
};
