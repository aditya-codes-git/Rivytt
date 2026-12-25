// Installed renderer acceptance. Fake account and provider only, isolated data and fixture project.
const {app,BrowserWindow,ipcMain,clipboard}=require('electron');
const {resolve,join}=require('node:path');
const {mkdirSync,writeFileSync,readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const Conversations=require('../desktop/conversations.cjs');
const createWorkspace=require('../desktop/workspace.cjs');
// Keep frame-timing samples active when Windows occludes an automated fixture window.
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');
const directory=resolve(process.env.RIVYTT_P01_QA||'.desktop/p01');
const appRoot=resolve(process.env.RIVYTT_P01_APP_ROOT||'.');
mkdirSync(directory,{recursive:true});app.setPath('userData',join(directory,'user-data'));
const fixture=join(directory,'fixture');mkdirSync(fixture,{recursive:true});
const store=new Conversations(join(directory,'conversations.json'));
store.rows=[];const row=store.create(fixture);row.title='Portfolio discussion';
const markdown='## Portfolio structure\n\n- **Hero** and introduction\n- Projects with `TypeScript`\n\n[Documentation](https://example.com/docs)\n\n```js\nconst portfolio = true;\n```\n\n| Area | Ready |\n| --- | --- |\n| Hero | Yes |\n\n![remote](https://example.invalid/tracker.png)\n\n[bad](javascript:alert(1)) [file](file:///C:/Windows/win.ini)\n\n<script>window.pwned=1</script><img src=x onerror="window.pwned=2">\n\n```partial\nunclosed <b>literal';
for(let index=0;index<998;index++)row.messages.push({id:'fixture-'+index,role:index===997?'assistant':'user',text:index===997?markdown:'Saved message '+index,kind:'text',at:1700000000000+index});
store.save();const originalHash=createHash('sha256').update(JSON.stringify(row.messages)).digest('hex');
let sends=0;
const workspace=createWorkspace({conversations:store,profiles:()=>({fixture:{provider:'codex',account:'fake'}}),operation:async input=>{
  if(input.action==='repository')return {root:fixture,kind:'folder',files:[],checks:[],empty:true};
  if(input.action==='context-index')return {files:[],counts:{visited:0,eligible:0,excluded:0},durationMs:0,policyHash:'fixture'};
  if(input.action==='chat-capabilities')return {version:1,transport:'restricted-cli',continuity:'reconstructed',versionLabel:'fixture',models:[],reason:'Buffered fixture replies.'};
  if(input.action==='chat'){sends++;await new Promise(r=>setTimeout(r,750));return {answer:'### Fixture reply\n\n- Verified rendering only.'};}
  throw Error('Unexpected operation '+input.action);
}});
for(const [name,handler]of Object.entries({'workspace':workspace,'recent':()=>[],'profiles':()=>[{id:'fixture',name:'Fixture account',plan:'fixture'}],'window-theme':()=>{}}))ipcMain.handle('desktop:'+name,(_event,input)=>handler(input));
app.whenReady().then(async()=>{
 const previousClipboard=await clipboard.readText();
 const window=new BrowserWindow({show:true,width:1440,height:960,webPreferences:{preload:join(appRoot,'desktop/preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
 const evaluate=async code=>{writeFileSync(join(directory,'progress.txt'),code);try{return await window.webContents.executeJavaScript(code,true);}catch(error){throw Error(error.message+' · '+code.slice(0,500));}},phases=[],audits=[],network=[];
 window.webContents.session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(details,done)=>{network.push(details.url);done({cancel:true});});
 const wait=async code=>{const until=Date.now()+20000;while(Date.now()<until){if(await evaluate(`Boolean(${code})`))return;await new Promise(r=>setTimeout(r,40));}throw Error('Deadline '+code);};
 const click=async label=>evaluate(`(()=>{const button=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(label)});if(!button||button.disabled)throw Error('Missing '+${JSON.stringify(label)});button.click();return true;})()`);
 const capture=async name=>{for(let attempt=0;attempt<3;attempt++){await new Promise(r=>setTimeout(r,350));let timer;try{const image=await Promise.race([window.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Capture timeout '+name)),5000);})]);writeFileSync(join(directory,name+'.png'),image.toPNG());return;}catch(error){if(attempt===2||!String(error).includes('UnknownVizError'))throw error;}finally{clearTimeout(timer);}}};
 const audit=async name=>{await evaluate(readFileSync(resolve('node_modules/axe-core/axe.min.js'),'utf8')+';true');const result=await evaluate('axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21aa"]}}).then(r=>({violations:r.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),incomplete:r.incomplete.length}))');audits.push({name,...result});assert.equal(result.violations.length,0,JSON.stringify(result));};
 try{
  await window.loadFile(join(appRoot,'desktop/renderer/index.html'));
  window.focus();
  await evaluate('localStorage.removeItem("rivytt-ui-timing");true');
  await wait('document.querySelector(".project-group nav button:not([disabled])")');await evaluate('document.querySelector(".project-group nav button:not([disabled])").click();true');
  await wait('document.querySelector(".message-markdown h2")');
  assert.equal(await evaluate('document.querySelector(".message-markdown h2").textContent'),'Portfolio structure');
  assert.equal(await evaluate('document.querySelectorAll(".message").length'),100);
  assert.equal(await evaluate('document.querySelectorAll(".message-markdown img,.message-markdown script,.message-markdown iframe").length'),0);
  assert.equal(await evaluate('window.pwned'),undefined);
  assert.equal(await evaluate('document.querySelectorAll(".message-markdown a").length'),1);
  assert.equal(await evaluate('document.querySelector(".message-markdown a").href'),'https://example.com/docs');
  assert.equal(network.length,0);
  assert.equal(createHash('sha256').update(JSON.stringify(JSON.parse(readFileSync(store.file)).conversations[0].messages)).digest('hex'),originalHash);
  await evaluate('document.querySelector(".code-block button").click();true');await wait('document.querySelector(".code-block [role=status]").textContent==="Copied"');
  assert.equal((await clipboard.readText()).replaceAll('\r\n','\n'),'const portfolio = true;\n');
  await evaluate('document.querySelector(".message-markdown").parentElement.querySelector(".copy-message").click();true');await wait('document.querySelector(".message-markdown").parentElement.querySelector(".copy-status").textContent==="Copied"');assert.equal((await clipboard.readText()).replaceAll('\r\n','\n'),markdown);
  await evaluate('document.querySelector(".message-markdown h2").scrollIntoView({block:"start"});true');
  await capture('formatted-dark');phases.push('markdown-security-copy-unchanged-history');
  await evaluate('document.querySelector("button[aria-label=Settings]").click();true');await wait('document.querySelector(".modal")');
  await evaluate('document.querySelector(".modal input[type=checkbox]").click();true');await wait('document.querySelector(".message-markdown")===null');await capture('escaped-fallback');
  assert.equal(await evaluate('document.querySelectorAll(".message-text")[99].textContent'),markdown);
  await evaluate('document.querySelector(".modal input[type=checkbox]").click();document.querySelector(".modal header button").click();true');
  await wait('document.querySelector(".message-markdown h2")');await audit('dark');
  await evaluate('document.querySelector("#composer").focus();true');
  await evaluate('(()=>{const r=document.createRange();r.selectNodeContents(document.querySelector(".message-markdown h2"));const s=getSelection();s.removeAllRanges();s.addRange(r);return true;})()');
  assert.equal(await evaluate('getSelection().toString()'),'Portfolio structure');
  assert.equal(await evaluate('document.activeElement.id'),'composer');
  // Loading older pages keeps the selected viewport anchored, without mounting all history initially.
  await evaluate('document.querySelector(".message-scroll").scrollTop=0;true');await new Promise(r=>setTimeout(r,80));
  await click('Load earlier messages');await wait('document.querySelectorAll(".message").length===200');
  assert.ok(await evaluate('document.querySelector(".message-scroll").scrollTop')>0);
  phases.push('pagination-keyboard-selection-no-focus-jump');
  for(const theme of ['light','dark']){
    await evaluate(`document.documentElement.dataset.theme=${JSON.stringify(theme)};document.documentElement.dataset.effects='off';true`);
    window.setSize(620,850);await new Promise(r=>setTimeout(r,200));
    assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
    assert.equal(await evaluate('getComputedStyle(document.querySelector(".sidebar")).width!=="0px"'),true);
    await audit('narrow-'+theme);await capture('narrow-'+theme);
  }
  phases.push('narrow-both-themes-effects-off');
  window.setSize(1440,960);
  await window.webContents.debugger.attach('1.3');await window.webContents.debugger.sendCommand('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".thinking-dot")||document.querySelector(".inspector")).animationName'),'none');window.webContents.debugger.detach();
  window.webContents.sendInputEvent({type:'keyDown',keyCode:'K',modifiers:['control']});window.webContents.sendInputEvent({type:'keyUp',keyCode:'K',modifiers:['control']});await wait('document.activeElement.id==="composer"');
  await evaluate('(()=>{const t=document.querySelector("#composer");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(t,"Explain this portfolio");t.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#mode").value="ask";document.querySelector("#mode").dispatchEvent(new Event("change",{bubbles:true}));return true;})()');
  await new Promise(r=>setTimeout(r,70));
  await evaluate('document.querySelector(".composer-area").requestSubmit();document.querySelector(".composer-area").requestSubmit();true');
  await wait('document.querySelector(".working-note")?.textContent.includes("Request received")');await capture('acknowledged');
  await wait('document.querySelector(".message-markdown h3")?.textContent==="Fixture reply"');
  assert.equal(sends,1);assert.equal(row.messages.length,1000);assert.equal(row.messages[997].text,markdown);
  const timings=await evaluate('JSON.parse(localStorage.getItem("rivytt-ui-timing"))');assert.ok(timings.find(r=>r.stage==='acknowledged-frame').ms<100);assert.ok(timings.some(r=>r.stage==='response-frame'));
  phases.push('ctrl-k-send-ack-buffered-response-duplicate-guard-1000-history');
  await click('New activity');await capture('reply');
  const baseline=store.create(fixture);baseline.title='Latency baseline';store.save();
  await window.reload();window.show();window.focus();await wait('document.querySelector(".project-group nav button:not([disabled])")');await evaluate('document.querySelector(".project-group nav button:not([disabled])").click();true');await wait('document.querySelector("h1").textContent==="Latency baseline"');
  await evaluate('document.querySelector("#mode").value="ask";document.querySelector("#mode").dispatchEvent(new Event("change",{bubbles:true}));true');
  for(let sample=0;sample<20;sample++){
    await wait('!document.querySelector("#composer").disabled');
    await evaluate(`(()=>{const t=document.querySelector('#composer');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t,'Fixture sample ${sample}');t.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
    await new Promise(r=>setTimeout(r,20));await evaluate('document.querySelector(".composer-area").requestSubmit();true');
    await wait('!document.querySelector("#composer").disabled&&document.querySelector("#composer").value===""');
  }
  const samples=await evaluate('JSON.parse(localStorage.getItem("rivytt-ui-timing"))');
  const acknowledgement=samples.filter(r=>r.stage==='acknowledged-frame').map(r=>r.ms).slice(-20).sort((a,b)=>a-b);
  assert.equal(acknowledgement.length,20);const p95=acknowledgement[18];assert.ok(p95<100,'Acknowledgement p95 '+p95);
  phases.push('twenty-sample-local-ack-baseline');
  assert.equal(network.length,0);
  writeFileSync(join(directory,'result.json'),JSON.stringify({passed:true,phases,audits,timings,samples,acknowledgement:{samples:20,p95Ms:p95,maxMs:acknowledgement.at(-1)},network,originalHash,fixtureHash:createHash('sha256').update(markdown).digest('hex'),provider:'fake',appRoot},null,2));
 }catch(error){await capture('failure');writeFileSync(join(directory,'result.json'),JSON.stringify({passed:false,error:error.stack,phases,audits,network},null,2));process.exitCode=1;}
 finally{await clipboard.writeText(previousClipboard);window.destroy();app.exit(process.exitCode||0);}
});
