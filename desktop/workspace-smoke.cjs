const { writeFileSync, readFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const { createHash } = require('node:crypto');

module.exports = async ({ window, dialog, smokeFile, setupSmoke, conversations, closeRuntime, app }) => {
  const phases = [], captureWarnings = [];
  const accessibility = [];
  const evaluate = code => window.webContents.executeJavaScript(code);
  const phase = name => { phases.push(name); writeFileSync(smokeFile + '.progress.json', JSON.stringify(phases)); };
  const wait = async expression => {
    const deadline = Date.now() + 100000;
    while (Date.now() < deadline) {
      if (await evaluate(expression)) return;
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    throw new Error('Workspace did not reach expected state: ' + expression);
  };
  const click = async text => evaluate(`(() => { const button=[...document.querySelectorAll('button')].find(item=>item.textContent.trim()===${JSON.stringify(text)}&&item.getClientRects().length&&getComputedStyle(item).visibility!=='hidden'&&!item.closest('[inert]')); if(!button||button.disabled)throw new Error('Button unavailable: '+${JSON.stringify(text)});button.click(); return true; })()`);
  const fill = async (selector, value) => evaluate(`(() => {const input=document.querySelector(${JSON.stringify(selector)});if(!input)throw new Error('Missing input');const type=input.tagName==='TEXTAREA'?HTMLTextAreaElement:HTMLInputElement;Object.getOwnPropertyDescriptor(type.prototype,'value').set.call(input,${JSON.stringify(value)});input.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
  const capture = async view => {
    let timer;
    try { await new Promise(resolve => setTimeout(resolve, 300));
      const image = await Promise.race([window.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Capture deadline')),5000);})]);
      writeFileSync(smokeFile + '.' + view + '.png',image.toPNG());
    } catch (error) { captureWarnings.push({view,reason:error.message}); } finally {clearTimeout(timer);}
  };
  const snapshot = () => ['api.mjs','web.mjs','owner-notes.txt','owner-untracked.txt','.git/index'].map(file=>existsSync(join(setupSmoke.repository,file))?createHash('sha256').update(readFileSync(join(setupSmoke.repository,file))).digest('hex'):'missing');
  const audit = async stage => {
    if (!setupSmoke.axePath) return;
    await evaluate('Promise.all(document.getAnimations().filter(animation=>Number.isFinite(animation.effect?.getComputedTiming().endTime)).map(animation=>animation.finished.catch(()=>{})))');
    await evaluate(readFileSync(setupSmoke.axePath,'utf8')+';true');
    const result = await evaluate('axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21aa"]}}).then(result=>({violations:result.violations.map(item=>({id:item.id,impact:item.impact,targets:item.nodes.map(node=>node.target)})),incomplete:result.incomplete.length}))');
    accessibility.push({stage,...result});
    if(result.violations.length)throw new Error('Accessibility audit failed: '+JSON.stringify(result.violations));
  };
  try {
    if(!setupSmoke?.repository)throw new Error('Workspace smoke requires a safe fixture');
    const owner = snapshot();
    await wait('document.querySelector("#composer")!==null');
    await wait('[...document.querySelectorAll("button")].some(item=>item.textContent.trim()==="Standalone session"&&!item.disabled)');
    if(window.isMenuBarVisible())throw new Error('Native menu bar is visible');
    if(!await evaluate('getComputedStyle(document.querySelector(".topbar")).webkitAppRegion==="drag"&&getComputedStyle(document.querySelector(".topbar button")).webkitAppRegion==="no-drag"'))throw new Error('Integrated header hit regions changed');
    if(await evaluate('typeof require !== "undefined"'))throw new Error('Renderer has Node access');
    if(!await evaluate('document.fonts.ready.then(()=>getComputedStyle(document.documentElement).fontFamily.includes("Segoe UI"))'))throw new Error('Desktop typeface missing');
    await capture('home'); phase('shell-fonts-sandbox');
    await audit('home');
    window.webContents.setZoomFactor(2);await new Promise(resolve=>setTimeout(resolve,300));
    if(await evaluate('document.documentElement.scrollWidth>innerWidth'))throw new Error('Zoomed workspace overflows');
    await capture('zoom');window.webContents.setZoomFactor(1);
    phase('zoom-home');
    await click('Standalone session');await click('New project');await wait('document.querySelector(".modal[open]")!==null');
    if(!await evaluate('matchMedia("(prefers-reduced-motion: reduce)").matches||document.documentElement.dataset.effects==="off"||getComputedStyle(document.querySelector(".modal")).animationName==="dialog-open"'))throw new Error('Dialog motion is missing');
    await evaluate('document.documentElement.dataset.effects="off";true');
    if(!await evaluate('getComputedStyle(document.querySelector(".modal")).animationName==="none"'))throw new Error('Effects-off did not disable motion');
    await evaluate('document.documentElement.dataset.effects="on";document.querySelector(".modal button[aria-label=\\"Close dialog\\"]").click();true');
    phase('integrated-header-motion-controls');
    if (setupSmoke.appearance) {
      const settings = async theme => {
        await evaluate('document.querySelector("button[aria-label=\\"Settings\\"]").click();true');
        await wait('document.querySelector("#color-theme")!==null');
        await evaluate(`(()=>{const select=document.querySelector('#color-theme');select.value=${JSON.stringify(theme)};select.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
        await wait(`document.documentElement.dataset.theme===${JSON.stringify(theme)}`);
        await evaluate('document.querySelector(".modal button[aria-label=\\"Close dialog\\"]").click();true');
      };
      if(!await evaluate('getComputedStyle(document.querySelector(".topbar")).height==="36px"&&document.querySelector(".wordmark").closest(".sidebar")!==null&&parseFloat(getComputedStyle(document.querySelector(".sidebar")).borderBottomLeftRadius)===0&&getComputedStyle(document.querySelector(".app")).columnGap==="0px"'))throw new Error('Approved contiguous shell geometry changed');
      await settings('light');await audit('light-home');await capture('light');
      await settings('dark');await audit('dark-home');await capture('dark');
      if(!await evaluate('getComputedStyle(document.querySelector(".app")).backgroundColor==="rgb(29, 28, 27)"'))throw new Error('Unexpected dark chrome color');
      await evaluate('document.querySelector("button[aria-label=\\"Collapse sidebar\\"]").click();true');
      await wait('document.querySelector(".app").dataset.sidebarCollapsed==="true"');
      await capture('collapsed');
      await window.reload();await wait('document.querySelector("button[aria-label=\\"Expand sidebar\\"]")!==null&&document.documentElement.dataset.theme==="dark"');
      await evaluate('document.querySelector("button[aria-label=\\"Expand sidebar\\"]").click();true');
      window.webContents.debugger.attach('1.3');
      try {
        await window.webContents.debugger.sendCommand('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
        if(!await evaluate('matchMedia("(prefers-reduced-motion: reduce)").matches&&getComputedStyle(document.querySelector(".app")).transitionDuration==="0s"&&getComputedStyle(document.querySelector(".inspector-tabs"),"::before").transitionDuration==="0s"'))throw new Error('Reduced-motion preference did not disable transitions');
      } finally { await window.webContents.debugger.sendCommand('Emulation.setEmulatedMedia',{features:[]});window.webContents.debugger.detach(); }
      phase('dark-light-sidebar-tabs-reduced-motion');
    }
    window.setSize(800,900);await new Promise(resolve=>setTimeout(resolve,250));
    if(await evaluate('document.documentElement.scrollWidth>innerWidth'))throw new Error('Narrow workspace overflows');
    await capture('narrow');window.setSize(1440,960);
    dialog.showOpenDialog = async () => ({canceled:false,filePaths:[setupSmoke.repository]});
    dialog.showMessageBox = async () => ({response:0});
    await click('Standalone session');await click('New project');await click('Open a local folder');
    await wait('document.querySelector(".app").dataset.home==="false"&&document.querySelector("#composer")&&!document.querySelector("#composer").disabled');
    await evaluate('document.querySelector("[aria-controls=workspace-inspector][aria-expanded=false]")?.click();true');
    if(setupSmoke.appearance){
      await wait('document.querySelector(".inspector").inert===false');
      await evaluate('window.__fixtureInspector=document.querySelector(".inspector");document.querySelector("button[aria-label=\\"Hide inspector\\"]").click();true');
      await wait('document.querySelector(".inspector").inert===true');
      await evaluate('document.querySelector("button[aria-label=\\"Show inspector\\"]").click();true');
      await wait('document.querySelector(".inspector").inert===false');
      if(!await evaluate('window.__fixtureInspector===document.querySelector(".inspector")'))throw new Error('Inspector remounted while toggling');
      for (const name of await evaluate('[...document.querySelectorAll(".inspector-tabs [role=tab]")].map(tab=>tab.textContent)')) {
        await evaluate(`[...document.querySelectorAll('.inspector-tabs [role=tab]')].find(item=>item.textContent===${JSON.stringify(name)}).click();true`);
        await new Promise(resolve=>setTimeout(resolve,320));
        const point=await evaluate('(()=>{const tab=document.querySelector(".inspector-tabs [role=tab][aria-selected=true]"),r=tab.getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2),color:getComputedStyle(tab).color};})()');
        window.webContents.sendInputEvent({type:'mouseMove',x:point.x,y:point.y});
        if(!await evaluate(`getComputedStyle(document.querySelector('.inspector-tabs [role=tab][aria-selected=true]')).color===${JSON.stringify(point.color)}`))throw new Error('Selected tab hover changes text color');
      }
      await evaluate('[...document.querySelectorAll(".inspector-tabs [role=tab]")].find(item=>item.textContent==="Summary").click();true');
    }
    const tabs=await evaluate('[...document.querySelectorAll(".inspector-tabs [role=tab]")].map(tab=>tab.textContent)');
    for(const [key,name] of [['ArrowRight',tabs[1]],['ArrowLeft',tabs[0]]]){
      await evaluate(`document.querySelector(".inspector-tabs [role=tab][aria-selected=true]").dispatchEvent(new KeyboardEvent("keydown",{key:"${key}",bubbles:true}));true`);
      await wait('document.querySelector(".inspector-tabs [role=tab][aria-selected=true]")?.textContent==='+JSON.stringify(name));
    }
    phase('zoom-keyboard-tabs');
    if(!setupSmoke.bootstrap&&!setupSmoke.folderOpenOnly&&!setupSmoke.googleProvider)await evaluate('document.querySelector("#mode").value="plan";document.querySelector("#mode").dispatchEvent(new Event("change",{bubbles:true}));true');
    await evaluate('document.querySelector(".composer-toolbar .icon-only")?.click();true');
    if(setupSmoke.bootstrap){await require('./bootstrap-smoke.cjs')({window,setupSmoke,smokeFile,wait,evaluate,click,fill,capture,audit,phase,phases,accessibility,captureWarnings});return;}
    if(setupSmoke.folderOpenOnly){
      if(existsSync(join(setupSmoke.repository,'.git')))throw new Error('Opening a folder initialized Git');
      if(await evaluate('document.querySelector(".inspector-body").textContent.includes("Commit JavaScript")'))throw new Error('Obsolete Git requirement text remains');
      await evaluate('document.querySelector(".sidebar button[aria-label=\\"Source Control\\"]").click();true');
      await wait('[...document.querySelectorAll("button")].some(item=>item.textContent.trim()==="Initialize repository"&&!item.disabled)');
      await audit('folder-open-source-control');await capture('folder-open');phase('folder-open-no-git-requirement');
      writeFileSync(smokeFile,JSON.stringify({passed:true,packaged:app.isPackaged,ownerGitCreated:false,phases,accessibility,captureWarnings},null,2));return;
    }
    if(setupSmoke.googleProvider){
      if((await evaluate('window.rivyttDesktop.profiles()')).length)throw new Error('Google-only fixture must begin with no account profiles');
      if(setupSmoke.noCodexExecutable){const ready=await evaluate('window.rivyttDesktop.readiness()');if(ready.codex||!ready.antigravity)throw new Error('Fixture must have Antigravity available and no Codex executable');}
      await evaluate('document.querySelector(".profile-avatar").click();true');await wait('document.querySelector("#account-tab-codex")');await evaluate('document.querySelector("#account-tab-antigravity").click();true');await click('Connect Google');
      await wait('document.querySelectorAll(".account-row").length===1&&![...document.querySelectorAll("button")].find(item=>item.textContent.trim()==="Connect Google")?.disabled');
      const accounts=await evaluate('window.rivyttDesktop.profiles()');
      if(accounts.length!==1||accounts[0].provider!=='antigravity')throw new Error('Google-only fixture registered another provider');
      await click('Rename');await fill('.account-row input','Google subscription fixture');await click('Save name');
      await wait('![...document.querySelectorAll("button")].find(item=>item.textContent.trim()==="Check connection")?.disabled');
      await click('Check connection');await wait('![...document.querySelectorAll("button")].find(item=>item.textContent.trim()==="Check connection")?.disabled');
      await audit('google-accounts');await capture('google-accounts');
      await evaluate('document.querySelector(".modal button[aria-label=\\"Close dialog\\"]").click();true');
      await evaluate('document.querySelector("#account").click();true');await wait('document.querySelector(".account-picker-panel")!==null');
      await evaluate(`document.querySelector('[data-profile="${accounts[0].id}"]').click();true`);
      await evaluate('(()=>{const mode=document.querySelector("#mode");mode.value="ask";mode.dispatchEvent(new Event("change",{bubbles:true}));return true;})()');
      await fill('#composer','Reply with exactly RIVYTT_GOOGLE_ONLY_OK. Do not include JSON in the answer text.');
      await evaluate('document.querySelector("button[aria-label=\\"Send message\\"]").click();true');
      await wait('[...document.querySelectorAll(".message-text")].some(item=>item.textContent.trim()==="RIVYTT_GOOGLE_ONLY_OK")&&!document.querySelector("#composer").disabled');
      await capture('google-reply');phase('google-login-live-reply-zero-codex');
      await click('New task');await wait('document.querySelector(".conversation-head h1")?.textContent==="New task"&&!document.querySelector("#composer").disabled');
    }else if (setupSmoke.importProfiles) {
      await evaluate('document.querySelector(".profile-avatar").click();true');await wait('document.querySelector("#account-tab-codex")');await evaluate('document.querySelector(".account-advanced").open=true;true');await click('Find existing logins');
      await wait('document.querySelectorAll(".account-row").length===2');
      await evaluate('document.querySelector(".modal button[aria-label=\\"Close dialog\\"]").click();true');
    }
    for(const path of ['api.mjs','web.mjs']) {
      await evaluate(`(()=>{const input=document.querySelector('select[aria-label="Permission for ${path}"]');input.value='edit';input.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
    }
    await evaluate('for(const input of document.querySelectorAll(".check-picker input"))input.click();true');
    await fill('.inspector-body textarea','notes.txt');
    await click('Approve selected context');
    await wait('document.querySelector(".notice")?.textContent.includes("Context approved")');
    phase('context-approved');
    await fill('#composer','Update the item count and label.');
    await evaluate('document.querySelector("button[aria-label=\\"Send message\\"]").click();true');
    await wait('[...document.querySelectorAll("button")].some(item=>item.textContent.trim()==="Approve plan & create run"&&!item.disabled)');
    await capture('plan');phase('conversation-plan');
    await audit('plan');
    await click('Approve plan & create run');
    await wait('document.querySelector(".execution-card")!==null&&![...document.querySelectorAll("button")].find(item=>item.textContent.trim()==="Start work")?.disabled');
    if(setupSmoke.execute){
      await click('Start work');
      await wait('document.querySelectorAll(".worker-row[data-state=passed]").length===3&&![...document.querySelectorAll("button")].find(item=>item.textContent.trim()==="Start work")?.disabled');
      phase('tasks-verified');
      await evaluate('[...document.querySelectorAll(".main-tabs [role=tab]")].find(item=>item.textContent==="Changes").click();true');
      for(const task of ['api','web','notes']) {
        await click('Review '+task);await wait('document.querySelector(".modal .diff")!==null');
        await fill('.modal form input:not([type=checkbox])','Independent workspace fixture');
        await fill('.modal form textarea','Checked exact fixture requirements, commit diff, count behavior and label.');
        await evaluate('document.querySelector(".modal input[type=checkbox]").click();true');
        await click('Approve review');await wait('document.querySelector(".modal .diff")===null');
      }
      phase('independent-reviews');await click('Start work');
      await wait('[...document.querySelectorAll("button")].some(item=>item.textContent.trim()==="Approve private publication"&&!item.disabled)&&![...document.querySelectorAll("button")].find(item=>item.textContent.trim()==="Start work")?.disabled');
      await click('Approve private publication');
      await wait('[...document.querySelectorAll("button")].some(item=>item.textContent.trim()==="Approve private publication"&&item.disabled)&&![...document.querySelectorAll("button")].find(item=>item.textContent.trim()==="Start work")?.disabled');
      await click('Start work');await wait('document.querySelector(".execution-card h2")?.textContent==="Verified result published"');
      phase('published');await capture('published');
      if(setupSmoke.folderWorkflow){
        if(JSON.stringify(snapshot())!==JSON.stringify(owner)||existsSync(join(setupSmoke.repository,'.git')))throw new Error('Folder changed before apply');
        await click('Apply verified changes to folder');
        await wait('document.querySelector(".success")?.textContent.includes("Verified changes applied to your folder")');
        if(!readFileSync(join(setupSmoke.repository,'api.mjs'),'utf8').includes('return 2'))throw new Error('Verified folder content not applied');
        await click('Restore folder backup');
        await wait('document.querySelector(".success")?.textContent.includes("Original folder files restored")');
        if(JSON.stringify(snapshot())!==JSON.stringify(owner)||existsSync(join(setupSmoke.repository,'.git')))throw new Error('Folder restore did not preserve original bytes');
        phase('folder-apply-restore-no-owner-git');
      }
    }
    const id=conversations.rows[0].id;
    await window.reload();await wait('document.querySelector("#composer")!==null');
    await wait('[...document.querySelectorAll(".sidebar nav button")].some(item=>item.textContent.trim()==="Update the item count and label.")');
    await evaluate('[...document.querySelectorAll(".sidebar nav button")].find(item=>item.textContent.trim()==="Update the item count and label.").click();true');
    await wait('document.querySelector(".execution-card")!==null');
    if(setupSmoke.execute)await wait('document.querySelector(".execution-card h2")?.textContent==="Verified result published"');
    if(JSON.stringify(snapshot())!==JSON.stringify(owner))throw new Error('Original checkout changed');
    const prefs=window.webContents.getLastWebPreferences();
    if(!prefs.contextIsolation||!prefs.sandbox||prefs.nodeIntegration)throw new Error('Renderer isolation changed');
    phase('history-reopened-owner-preserved');
    if(setupSmoke.stress){
      const stress=conversations.create(setupSmoke.repository);stress.title='Long history fixture';
      stress.messages=Array.from({length:300},(_,index)=>({id:'fixture-'+index,role:index%2?'assistant':'user',text:'History fixture message '+index,kind:'text',at:Date.now()}));conversations.save();
      await window.reload();await wait('[...document.querySelectorAll(".sidebar nav button")].some(item=>item.textContent.trim()==="Long history fixture")');
      await evaluate('[...document.querySelectorAll(".sidebar nav button")].find(item=>item.textContent.trim()==="Long history fixture").click();true');
      await wait('document.querySelectorAll(".message").length===100&&!document.querySelector("#composer").disabled');
      await click('Load earlier messages');await wait('document.querySelectorAll(".message").length===200');
      await evaluate('window.dispatchEvent(new KeyboardEvent("keydown",{key:"k",ctrlKey:true,bubbles:true}));true');
      if(!await evaluate('document.activeElement.id==="composer"'))throw new Error('Composer shortcut failed');
      await evaluate('document.querySelector("button[aria-label=\\"Settings\\"]").click();true');
      await wait('document.querySelector(".modal input[type=checkbox]")!==null');
      await evaluate('document.querySelector(".modal input[type=checkbox]").click();true');
      await wait('document.documentElement.dataset.effects==="off"');
      await evaluate('document.querySelector(".modal button[aria-label=\\"Close dialog\\"]").click();true');
      await audit('long-history-effects-off');phase('long-history-paging-shortcut-effects-off');
    }
    if(setupSmoke.sourceRepository){
      const sourceReady=()=>wait('document.querySelector("button[aria-label=\\"Refresh Source Control\\"]")&&!document.querySelector("button[aria-label=\\"Refresh Source Control\\"]").disabled');
      const {spawnSync}=require('node:child_process');
      const rawGit=args=>{const result=spawnSync(setupSmoke.gitExecutable,['-C',setupSmoke.sourceRepository,...args],{windowsHide:true,encoding:'utf8',timeout:30000});if(result.status!==0)throw new Error(result.stderr||'Fixture Git failed');return result.stdout.trim();};
      dialog.showOpenDialog=async()=>({canceled:false,filePaths:[setupSmoke.sourceRepository]});
      await evaluate('document.querySelector(".conversation-head .project-picker").click();true');
      await wait('document.querySelector("#composer")&&!document.querySelector("#composer").disabled');
      await evaluate('document.querySelector(".sidebar button[aria-label=\\"Source Control\\"]").click();true');
      await wait('[...document.querySelectorAll("button")].some(item=>item.textContent.trim()==="Initialize repository"&&!item.disabled)');
      await audit('folder-source-control');await capture('source-folder');
      await click('Initialize repository');await wait('document.querySelector(".source-branch")?.textContent.includes("No commits yet")');
      await sourceReady();phase('manual-repository-initialized');
      rawGit(['config','user.name','Native source fixture']);rawGit(['config','user.email','fixture@local.invalid']);rawGit(['config','core.autocrlf','false']);
      await wait('document.querySelector("button[aria-label=\\"Stage file.txt\\"]")&&!document.querySelector("button[aria-label=\\"Stage file.txt\\"]").disabled');
      await evaluate('document.querySelector("button[aria-label=\\"Stage file.txt\\"]").click();true');
      await wait('document.querySelector("button[aria-label=\\"Unstage file.txt\\"]")&&!document.querySelector("button[aria-label=\\"Unstage file.txt\\"]").disabled');
      await capture('source-staged');phase('manual-file-staged');
      await fill('#commit-message','Native Source Control fixture');await click('Commit staged changes');
      await wait('document.querySelector(".source-notice")?.textContent.includes("Commit recorded locally")');
      await sourceReady();phase('manual-commit-created');
      await evaluate('document.querySelector(".source-branches").open=true;true');await fill('input[aria-label="New branch name"]','feature/native');
      await click('Create & switch branch');await wait('document.querySelector(".source-branch")?.textContent==="feature/native"');
      await sourceReady();phase('manual-branch-created');
      await evaluate('document.querySelector(".source-remotes details").open=true;true');
      await fill('input[aria-label="Remote URL"]','file:///'+setupSmoke.sourceRemote.replaceAll('\\','/'));await click('Add remote');
      await wait('[...document.querySelectorAll("button")].some(item=>item.textContent.trim()==="Push"&&!item.disabled)');
      await click('Push');await wait('document.querySelector(".source-notice")?.textContent==="Push completed."');
      await sourceReady();phase('manual-pushed');
      await click('Fetch');await wait('document.querySelector(".source-notice")?.textContent==="Fetched remote refs."');
      await sourceReady();
      await click('Pull');await wait('document.querySelector(".source-notice")?.textContent==="Fast-forward pull completed."');
      await sourceReady();
      if(rawGit(['rev-parse','HEAD'])!==rawGit(['--git-dir='+setupSmoke.sourceRemote,'rev-parse','refs/heads/feature/native']))throw new Error('Native push did not publish the fixture branch');
      await audit('manual-source-control');await capture('source-control');phase('manual-init-stage-commit-branch-push-fetch-pull');
    }
    writeFileSync(smokeFile,JSON.stringify({passed:true,packaged:app.isPackaged,conversation:id,reviewedAndPublished:Boolean(setupSmoke.execute),originalPreserved:true,isolated:true,phases,captureWarnings,accessibility},null,2));
  }catch(error){await capture('failure');writeFileSync(smokeFile,JSON.stringify({passed:false,reason:error.message,stack:error.stack,phases,captureWarnings,accessibility},null,2));process.exitCode=1;}
  finally {await closeRuntime();app.exit(process.exitCode||0);}
};
