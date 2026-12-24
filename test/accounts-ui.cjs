// Native renderer acceptance with fake accounts. Never reads real credentials or starts OAuth.
const {app,BrowserWindow,ipcMain}=require('electron');
const {join,resolve}=require('node:path');
const {mkdirSync,writeFileSync,readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const appRoot=resolve(process.env.RIVYTT_ACCOUNTS_APP_ROOT||'.');
const directory=resolve(process.env.RIVYTT_ACCOUNTS_QA||'.desktop/accounts-ui');
mkdirSync(directory,{recursive:true});app.setPath('userData',join(directory,'user-data'));
const profiles=[
  {id:'personal',provider:'codex',name:'Personal ChatGPT',plan:'plus',session:'rivytt',verifiedAt:Date.now()},
  {id:'work',provider:'codex',name:'Second ChatGPT',plan:'plus',session:'external',verifiedAt:Date.now()},
  {id:'google',provider:'antigravity',name:'Personal Google',plan:'Google OAuth',session:'google',verifiedAt:Date.now()},
];
let login={state:'idle',provider:'codex',code:'',url:''},ready=true,begins=0,googleBegins=0,checks=0;
const handlers={
  'workspace':input=>input.action==='list'?[]:null,'recent':()=>[],'profiles':()=>profiles,'window-theme':()=>{},
  'readiness':()=>({codex:ready,antigravity:ready,git:true,node:'26',ollama:[]}),
  'login-status':()=>login,'begin-login':({id}={})=>{begins++;login={state:'waiting',provider:'codex',code:'TEST-12345',url:'https://auth.openai.com/codex/device',accountName:id?profiles.find(p=>p.id===id).name:''};},
  'begin-google-login':()=>{googleBegins++;login={state:'waiting',provider:'antigravity',code:'',url:''};},
  'cancel-login':()=>{login={...login,state:'cancelled'};},'login-browser':()=>{},
  'connect-antigravity':()=>profiles,'rename-profile':({id,name})=>{profiles.find(p=>p.id===id).name=name;return profiles;},
  'verify-profile':()=>{checks++;return profiles;},'import-profiles':()=>profiles,
};
for(const [name,handler] of Object.entries(handlers))ipcMain.handle('desktop:'+name,(_event,input)=>handler(input));
app.whenReady().then(async()=>{
  const window=new BrowserWindow({width:1440,height:960,show:false,webPreferences:{preload:join(appRoot,'desktop/preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false}});
  const evaluate=code=>window.webContents.executeJavaScript(code),phases=[],audits=[];
  const wait=async code=>{const until=Date.now()+15000;while(Date.now()<until){if(await evaluate(`Boolean(${code})`))return;await new Promise(r=>setTimeout(r,100));}throw Error('UI deadline: '+code);};
  const click=async text=>evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(text)}&&b.getClientRects().length);if(!b||b.disabled)throw Error('Unavailable button '+${JSON.stringify(text)});b.click();return true;})()`);
  const capture=async name=>{writeFileSync(join(directory,name+'.png'),(await window.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());};
  const audit=async name=>{await evaluate('new Promise(requestAnimationFrame).then(()=>true)');await evaluate('Promise.all(document.getAnimations().filter(a=>Number.isFinite(a.effect?.getComputedTiming().endTime)).map(a=>a.finished.catch(()=>{}))).then(()=>true)');await evaluate(readFileSync(resolve('node_modules/axe-core/axe.min.js'),'utf8')+';true');const value=await evaluate('axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21aa"]}}).then(r=>({violations:r.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))})),incomplete:r.incomplete.length}))');assert.equal(value.violations.length,0,JSON.stringify(value));audits.push({name,...value});};
  try{
    await window.loadFile(join(appRoot,'desktop/renderer/index.html'));
    await wait('[...document.querySelectorAll("button")].some(b=>b.textContent.includes("3 connected accounts"))');
    await evaluate('document.querySelector("#account").click();true');await wait('document.querySelector(".account-picker-panel")!==null');
    await evaluate('(()=>{const i=document.querySelector("#account-search");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(i,"Second");i.dispatchEvent(new Event("input",{bubbles:true}));return true;})()');
    await wait('document.querySelectorAll(".account-picker-options [role=option]").length===1');
    await evaluate('document.querySelector("#account-search").dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true,cancelable:true}));true');
    await wait('document.querySelector("#account").textContent.includes("Second ChatGPT")&&document.querySelector(".account-picker-panel")===null');
    phases.push('picker-filter-enter-select-no-form-submit');
    await click('3 connected accounts');await wait('document.querySelector(".accounts-hub")');
    await wait('[...document.querySelectorAll(".provider-logo img")].every(i=>i.complete&&i.naturalWidth>0)');
    assert.equal(await evaluate('document.querySelector("#account-panel-antigravity").hidden'),true);
    assert.equal(await evaluate('document.querySelector("#account-panel-codex").textContent.includes("Separate Rivytt sign-in")'),true);
    await audit('chatgpt-dark');await capture('chatgpt-dark');phases.push('provider-logos-session-scope');
    await click('Make sign-in independent');await wait('document.querySelector(".provider-login output")?.textContent==="TEST-12345"');
    assert.equal(login.accountName,'Second ChatGPT');assert.equal(begins,1);
    assert.equal(await evaluate('[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="Add ChatGPT account").disabled'),true);
    await evaluate('document.querySelector(".signin-help").open=true;true');await audit('device-sign-in');await capture('device-sign-in');
    await evaluate('document.querySelector("#account-tab-antigravity").click();true');await wait('document.querySelector(".account-pending")');
    assert.equal(await evaluate('[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="Sign in with Google").disabled'),true);
    await click('A ChatGPT sign-in is waiting. View progress');await click('Cancel sign-in');await wait('document.querySelector(".provider-login").textContent.includes("Sign-in cancelled")');
    await click('Make sign-in independent');await wait('document.querySelector(".provider-login output")');
    login={...login,state:'failed',error:'You signed in to a different ChatGPT account. Your saved account was not changed.'};
    await wait('document.querySelector(".provider-login").textContent.includes("different ChatGPT account")');phases.push('targeted-device-flow-help-cancel-identity-error');
    await evaluate('document.querySelector("#account-tab-antigravity").click();true');await click('Sign in with Google');
    await wait('document.querySelector("#account-panel-antigravity .provider-login")?.textContent.includes("Finish Google sign-in")');
    assert.equal(googleBegins,1);assert.equal(await evaluate('document.querySelector("#account-panel-antigravity output")===null'),true);
    await audit('google-sign-in');await capture('google-sign-in');await click('Cancel sign-in');
    await wait('document.querySelector("#account-panel-antigravity .provider-login")?.textContent.includes("cancelled")');
    await click('Connect Google');await wait('document.querySelector(".account-feedback")?.textContent.includes("Google connected")');
    await click('Check connection');await wait('document.querySelector(".account-feedback")?.textContent.includes("connection verified")');assert.equal(checks,1);
    await click('Rename');await wait('document.querySelector(".account-rename input")');
    await evaluate('(()=>{const i=document.querySelector(".account-rename input");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(i,"Google for design");i.dispatchEvent(new Event("input",{bubbles:true}));return true;})()');
    await click('Save name');await wait('document.querySelector("#account-panel-antigravity .account-identity strong").textContent==="Google for design"');
    await evaluate('document.documentElement.dataset.theme="light";true');await audit('google-light');await capture('google-light');phases.push('google-flow-check-rename-light');
    window.setSize(760,700);await evaluate('document.documentElement.dataset.theme="dark";document.querySelector("#account-tab-antigravity").dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowLeft",bubbles:true}));true');
    await wait('document.querySelector("#account-tab-codex").getAttribute("aria-selected")==="true"');
    assert.equal(await evaluate('document.querySelector(".modal").scrollWidth<=document.querySelector(".modal").clientWidth'),true);
    await audit('narrow-keyboard');await capture('narrow');phases.push('narrow-keyboard-tabs');
    ready=false;await evaluate('document.querySelector("button[aria-label=\\"Close dialog\\"]").click();true');await click('3 connected accounts');
    await wait('document.querySelector(".account-warning")?.textContent.includes("Codex CLI is missing")');
    assert.equal(await evaluate('[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="Add ChatGPT account").disabled'),true);phases.push('missing-cli-guidance');
    writeFileSync(join(directory,'result.json'),JSON.stringify({passed:true,phases,audits,realCredentialsUsed:false,realOAuthStarted:false},null,2));
  }catch(error){await capture('failure');writeFileSync(join(directory,'result.json'),JSON.stringify({passed:false,error:error.stack,phases,audits},null,2));process.exitCode=1;}
  finally{window.destroy();app.exit(process.exitCode||0);}
});
