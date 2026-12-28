// Native shell acceptance with synthetic profiles and an owned fixture folder only.
const assert=require('node:assert/strict');
const {writeFileSync,readFileSync}=require('node:fs');
const {join}=require('node:path');
module.exports=async({window,smokeFile,setupSmoke,conversations,app,chatHosts})=>{
 const evaluate=code=>window.webContents.executeJavaScript(code,true),phases=[],audits=[],shutdownSamples=[];
 const wait=async code=>{const until=Date.now()+20000;while(Date.now()<until){if(await evaluate(`Boolean(${code})`))return;await new Promise(r=>setTimeout(r,50));}throw Error('P02 deadline '+code);};
 const click=async label=>evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(label)});if(!b||b.disabled)throw Error('Unavailable '+${JSON.stringify(label)});b.click();return true;})()`);
 const fill=async text=>{await evaluate(`(()=>{const t=document.querySelector('#composer');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t,${JSON.stringify(text)});t.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);await new Promise(r=>setTimeout(r,50));await evaluate('document.querySelector(".composer-area").requestSubmit();document.querySelector(".composer-area").requestSubmit();true');};
 const capture=async name=>{await new Promise(r=>setTimeout(r,100));let timer;try{const image=await Promise.race([window.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Capture deadline')),5000);})]);writeFileSync(smokeFile+'.'+name+'.png',image.toPNG());}finally{clearTimeout(timer);}};
 const choose=async id=>{await evaluate('document.querySelector("#account").click();true');await wait('document.querySelector(".account-picker-panel")');await evaluate(`document.querySelector('[data-profile=${id}]').click();true`);};
 const audit=async name=>{await evaluate(readFileSync(setupSmoke.axePath,'utf8')+';true');const result=await evaluate('axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21aa"]}}).then(r=>({violations:r.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),incomplete:r.incomplete.length,manual:r.incomplete.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)}))}))');audits.push({name,...result});assert.equal(result.violations.length,0,JSON.stringify(result));};
 let firstThread;
 try{
  await wait('document.querySelector(".project-group nav button:not([disabled])")');await evaluate('document.querySelector(".project-group nav button:not([disabled])").click();true');await wait('!document.querySelector("#composer").disabled');
  const press=async(keyCode,modifiers=[])=>{
    for(const type of ['keyDown','keyUp'])window.webContents.sendInputEvent({type,keyCode,modifiers});
    await evaluate('new Promise(resolve=>requestAnimationFrame(()=>resolve(true)))');
  };
  await press('K',['control']);
  await wait('document.activeElement.id==="composer"');
  await press('Tab');
  assert.ok(await evaluate('document.activeElement!==document.body&&document.activeElement.id!=="composer"'));
  await press('Tab',['shift']);
  await wait('document.activeElement.id==="composer"');
  phases.push('keyboard-compose-and-return');
  await evaluate('(()=>{const c=document.querySelector("#composer");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(c,"draft preserved");c.dispatchEvent(new Event("input",{bubbles:true}));return true})()');
  await press('4',['alt']);await wait('document.activeElement.id==="board-search"');
  await press('3',['alt']);await wait('document.activeElement.id==="checks-heading"');
  await press('1',['alt']);await wait('document.activeElement.id==="composer"');
  assert.equal(await evaluate('document.querySelector("#composer").value'),'draft preserved');
  await evaluate('(()=>{const c=document.querySelector("#composer");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(c,"");c.dispatchEvent(new Event("input",{bubbles:true}));return true})()');
  phases.push('keyboard-board-checks-draft-return');
  if(!setupSmoke.googleOnly){
  await choose('codex');await evaluate('document.querySelector("#mode").value="ask";document.querySelector("#mode").dispatchEvent(new Event("change",{bubbles:true}));true');
  if(setupSmoke.race){
   const until=Date.now()+5000;while(!chatHosts.size&&Date.now()<until)await new Promise(r=>setTimeout(r,20));
   const previous=[...chatHosts.values()][0]?.child;assert.ok(previous);
   await choose('google');await wait('document.querySelector(".connection-note")?.textContent.includes("buffered")');
   await new Promise(r=>setTimeout(r,600));
   assert.equal(await evaluate('document.querySelector("#provider-model")===null'),true);
   assert.notEqual(previous.exitCode,null,'Previous account helper must exit before new account becomes ready');
   phases.push('late-options-discarded-old-account-retired');
   await choose('codex');
  }
  await evaluate('document.querySelector("#account").click();true');
  await wait('document.querySelector("#provider-model option[value=fixture-model]")');
  await evaluate('document.querySelector("#provider-model").value="fixture-model";document.querySelector("#provider-model").dispatchEvent(new Event("change",{bubbles:true}));true');await wait('!document.querySelector("#provider-effort").disabled');
  await evaluate('document.querySelector("#provider-effort").value="high";document.querySelector("#provider-effort").dispatchEvent(new Event("change",{bubbles:true}));true');
  await wait('document.querySelector("#account").textContent.includes("high")');
  await capture('model-picker');
  await evaluate('document.querySelector("#account-search").dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));true');
  if(setupSmoke.race){
   await fill('Interrupt identity verification');await wait('document.querySelector(".working-note")?.textContent.includes("Checking selected account")');
   await capture('identity-check');const stopStarted=performance.now();await click('Stop response');await wait('!document.querySelector("#composer").disabled');shutdownSamples.push(performance.now()-stopStarted);
   assert.equal(conversations.get(setupSmoke.id).messages.at(-1).status,'interrupted');
   phases.push('stop-during-identity-validation');
  }
  await fill('First fixture question');await wait('document.querySelector(".thinking")?.textContent==="Provisional"');await capture('live');
  await wait('!document.querySelector("#composer").disabled');assert.equal(conversations.get(setupSmoke.id).turn.status,'complete');const first=conversations.get(setupSmoke.id).providerBinding.threadId;firstThread=first;
  assert.equal(await evaluate('JSON.parse(localStorage.getItem("rivytt-ui-timing")||"[]").some(row=>row.stage==="partial-response-frame")'),true);
  await audit('desktop');
  await fill('Second related fixture question');await wait('document.querySelector(".thinking")?.textContent==="Provisional"');assert.equal(conversations.get(setupSmoke.id).turn.continuity,'warm');await capture('warm');
  {
  const pid=JSON.parse(readFileSync(join(setupSmoke.home,'fixture-pid.json'),'utf8')).pid;
  const stopStarted=performance.now();await click('Stop response');await wait('!document.querySelector("#composer").disabled');shutdownSamples.push(performance.now()-stopStarted);assert.equal(conversations.get(setupSmoke.id).messages.at(-1).status,'interrupted');
  let alive=true;for(let i=0;i<30;i++){try{process.kill(pid,0);}catch{alive=false;break;}await new Promise(r=>setTimeout(r,100));}assert.equal(alive,false,'Interrupted provider still alive');
  await click('Edit question');
  await wait('document.querySelector("#composer").value==="Second related fixture question"');
  await evaluate(`(()=>{const t=document.querySelector('#composer');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t,'Revised locally');t.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
  await wait('document.querySelector("#composer").value==="Revised locally"');
  phases.push('catalog-live-warm-stop-process-terminated');
  }
  await new Promise(resolve=>{window.webContents.once('did-finish-load',resolve);window.reload();});await wait('document.querySelector(".project-group nav button:not([disabled])")');await evaluate('document.querySelector(".project-group nav button:not([disabled])").click();true');await wait('!document.querySelector("#composer").disabled');
  assert.ok(conversations.get(setupSmoke.id).messages.some(m=>m.status==='interrupted'));
  }
  await choose('google');await evaluate('document.querySelector("#mode").value="ask";document.querySelector("#mode").dispatchEvent(new Event("change",{bubbles:true}));true');await wait('document.querySelector(".connection-note")?.textContent.includes("buffered")');
  assert.equal(await evaluate('document.querySelector("#provider-model")===null&&document.querySelector("#provider-effort")===null'),true);
  await fill('First Google fixture question');await wait('!document.querySelector("#composer").disabled');assert.equal(conversations.get(setupSmoke.id).messages.at(-1).text,'Google fixture answer.');
  await fill('Second Google fixture question');await wait('Number(document.querySelector(".working-note")?.textContent.includes("Provider is responding"))===1');await capture('google-buffered');
  await click('Queue correction');
  await wait('document.querySelector("dialog textarea")');
  await evaluate(`(()=>{const t=document.querySelector('dialog textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t,'Use UTC dates');t.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
  await click('Add to queue');
  await wait('document.querySelector("dialog")?.textContent.includes("Waiting for this turn")');
  const queued=conversations.get(setupSmoke.id).queue[0];
  assert.equal(queued.origin.turnId,conversations.get(setupSmoke.id).turn.id);
  assert.equal(queued.origin.profile,'google');
  await capture('correction');
  await evaluate('document.querySelector("dialog header button").click();true');
  await wait('!document.querySelector("dialog")');
  assert.equal(conversations.get(setupSmoke.id).turn.output,'buffered');const stopStarted=performance.now();await click('Stop response');await wait('!document.querySelector("#composer").disabled');shutdownSamples.push(performance.now()-stopStarted);assert.equal(conversations.get(setupSmoke.id).messages.at(-1).status,'interrupted');
  await wait('[...document.querySelectorAll("button")].some(b=>b.textContent.trim()==="Edit question"&&!b.disabled)');
  const deliveries=await evaluate('[...document.querySelectorAll(".reply-delivery")].map(p=>p.textContent.trim())');
  assert.ok(deliveries.includes('Independent request · Final reply only'));
  if(!setupSmoke.googleOnly)assert.ok(deliveries.includes('Continued thread · Live text received'));
  const beforeEdit=conversations.get(setupSmoke.id).messages.length;
  await click('Edit question');
  await wait('document.activeElement.id==="composer"&&document.querySelector("#composer").value==="Second Google fixture question"');
  assert.equal(await evaluate('document.querySelector("#mode").value'),'ask');
  assert.ok(await evaluate('[...document.querySelectorAll("button")].some(b=>b.textContent.trim()==="Edit question"&&b.disabled)'));
  assert.equal(conversations.get(setupSmoke.id).messages.length,beforeEdit);
  phases.push('observed-delivery-and-manual-revision');
  await capture('interrupted');phases.push('google-only-buffered-disabled-controls-stop-history');
  window.setSize(620,850);await new Promise(r=>setTimeout(r,200));assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);await capture('narrow-dark');await audit('narrow-dark');
  await evaluate('document.documentElement.dataset.theme="light";document.documentElement.dataset.effects="off";true');await capture('narrow-light');await audit('narrow-light');
  phases.push('responsive-light-dark-effects-off');
  await evaluate('document.querySelector(".connection-note").open=true;true');
  await click('Reset chat thread');await click('Reset thread');
  await wait('!document.querySelector("dialog")&&!document.querySelector("#composer").disabled');
  assert.equal(conversations.get(setupSmoke.id).turn,undefined);
  await new Promise(resolve=>{window.webContents.once('did-finish-load',resolve);window.reload();});
  await wait('document.querySelector(".project-group nav button:not([disabled])")');
  await evaluate('document.querySelector(".project-group nav button:not([disabled])").click();true');
  await wait('!document.querySelector("#composer")?.disabled&&document.querySelector("#composer")?.value==="Second Google fixture question"');
  await click('Queue (1)');
  await wait('document.querySelector("dialog")?.textContent.includes("Turn or context changed")');
  assert.ok(await evaluate('[...document.querySelectorAll("dialog button")].some(b=>b.textContent.trim()==="Send correction"&&b.disabled)'));
  phases.push('queue-during-turn-reset-reload-stale-correction');
  if(!setupSmoke.googleOnly){
    await press('Escape');await wait('!document.querySelector("dialog[open]")');
    window.setSize(1400,900);
    await evaluate('document.querySelector(".home-link").click();true');
    await wait('document.querySelector(".app").dataset.home==="true"&&document.activeElement.id==="composer"');
    await audit('home');
    await choose('codex');
    await evaluate('document.querySelector("#account").click();true');
    await wait('document.activeElement.id==="account-search"&&document.querySelector("#provider-model option[value=fixture-model]")');
    await window.webContents.insertText('fixture-model');
    await wait('!document.querySelector(".account-picker-panel [role=option]")');
    await press('Return');
    await wait('document.activeElement.id==="account"&&document.querySelector("#account").textContent.includes("Fixture model")');
    await evaluate('document.querySelector("#account").click();true');
    await wait('document.querySelector("#provider-effort")');
    await evaluate('Promise.all(document.querySelector("#account-picker-panel").getAnimations().map(a=>a.finished)).then(()=>true)');
    await audit('home-picker');await capture('home-picker');
    window.webContents.setZoomFactor(2);await new Promise(r=>setTimeout(r,250));
    assert.ok(await evaluate('(()=>{const r=document.querySelector("#account-picker-panel").getBoundingClientRect();return r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&r.left>=0})()'));
    await capture('home-picker-zoom');window.webContents.setZoomFactor(1);
    await press('Escape');await wait('document.activeElement.id==="account"');
    await choose('google');await evaluate('document.querySelector("#account").click();true');
    await wait('document.querySelector("#account-search")');
    assert.ok(await evaluate('!document.querySelector("#provider-effort,#provider-model")&&!document.querySelector("#account").textContent.includes("Fixture model")'));
    phases.push('home model search, keyboard selection, focus return and capability reset');
  }
  assert.ok(shutdownSamples.every(ms=>ms<5000),'Provider shutdown exceeded five seconds');
  const userTurns=conversations.get(setupSmoke.id).messages.filter(message=>message.role==='user').length;
  assert.equal(userTurns,setupSmoke.googleOnly?2:setupSmoke.race?5:4,'Rapid submit must create one user turn');
  const timings=await evaluate('JSON.parse(localStorage.getItem("rivytt-ui-timing")||"[]")');
  writeFileSync(smokeFile,JSON.stringify({passed:true,packaged:app.isPackaged,phases,shutdownSamples,userTurns,firstThread,realAccountsUsed:false,fixture:setupSmoke.directory,audits,timings},null,2));
 }catch(error){try{await capture('failure');}catch{}writeFileSync(smokeFile,JSON.stringify({passed:false,error:error.stack,phases},null,2));process.exitCode=1;}
 finally{app.quit();}
};
