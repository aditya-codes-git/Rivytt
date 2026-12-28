// Isolated native P03 demo. Only synthetic source and a recording fake provider are used.
const assert=require('node:assert/strict');
const {writeFileSync,readFileSync,existsSync,appendFileSync}=require('node:fs');
const {join}=require('node:path');
module.exports=async({window,smokeFile,setupSmoke,conversations,app})=>{
 const phases=[],audits=[];
 const evaluate=async code=>{try{return await window.webContents.executeJavaScript(code,true);}catch(error){throw Error(error.message+' · '+code.slice(0,180));}};
 const wait=async code=>{const deadline=Date.now()+25000;while(Date.now()<deadline){if(await evaluate(`Boolean(${code})`))return;await new Promise(r=>setTimeout(r,60));}throw Error('P03 deadline '+code);};
 const click=async label=>wait(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(label)});if(!b||b.disabled)return false;b.click();return true;})()`);
 const fill=async(selector,value)=>evaluate(`(()=>{const t=document.querySelector(${JSON.stringify(selector)}),type=t.tagName==='TEXTAREA'?HTMLTextAreaElement:HTMLInputElement;Object.getOwnPropertyDescriptor(type.prototype,'value').set.call(t,${JSON.stringify(value)});t.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
 const capture=async name=>{await new Promise(r=>setTimeout(r,200));let timer;try{const image=await Promise.race([window.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Capture deadline')),5000);})]);writeFileSync(smokeFile+'.'+name+'.png',image.toPNG());}finally{clearTimeout(timer);}};
 const audit=async name=>{await evaluate(readFileSync(setupSmoke.axePath,'utf8')+';true');const result=await evaluate('axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21aa"]}}).then(r=>({violations:r.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),incomplete:r.incomplete.length}))');audits.push({name,...result});assert.equal(result.violations.length,0,JSON.stringify(result));};
 const chooseRange=async path=>{
  await wait(`(()=>{const card=[...document.querySelectorAll('.range-card')].find(card=>card.querySelector('strong').textContent.startsWith(${JSON.stringify(path+' ·')}));const button=card&&[...card.querySelectorAll('button')].find(b=>b.textContent==='Review');if(!button||button.disabled)return false;button.click();return true;})()`);
  await wait('document.querySelector(".context-preview pre")&&document.querySelector(".context-preview h3").textContent==='+JSON.stringify(path));
  await click('Add reviewed range');
 };
 const chooseAccount=async id=>{await evaluate('document.querySelector("#account").click();true');await wait('document.querySelector(".account-picker-panel")');await evaluate(`document.querySelector('[data-profile="${id}"]').click();true`);};
 try{
  await wait('document.querySelector(".project-group nav button:not([disabled])")');await evaluate('document.querySelector(".project-group nav button:not([disabled])").click();true');await wait('!document.querySelector("#composer").disabled');
  if(setupSmoke.accountSwap)await chooseAccount('fixture');
  await evaluate('document.querySelector("#mode").value="ask";document.querySelector("#mode").dispatchEvent(new Event("change",{bubbles:true}));true');
  await evaluate('document.querySelector("[aria-controls=workspace-inspector][aria-expanded=false]")?.click();true');await click('Review project context');await wait('document.querySelector(".context-selection")');await fill('#composer',setupSmoke.t6?'What does this project do? Where does validation happen?':'Where validation happens?');await wait('[...document.querySelectorAll("button")].some(b=>b.textContent==="Suggest ranges for my question"&&!b.disabled)');await click('Suggest ranges for my question');await wait('document.querySelectorAll(".range-card").length>=2');
  await chooseRange('validation.js');await chooseRange('validation.test.js');await wait('document.querySelector(".context-budget").textContent.includes("2/24")');
  await wait('(()=>{const card=[...document.querySelectorAll(".range-card")].find(card=>card.querySelector("strong").textContent.startsWith("S2 ·")),button=card&&[...card.querySelectorAll("button")].find(b=>b.textContent==="Remove range");if(!button||button.disabled)return false;button.click();return true;})()');
  await wait('document.querySelector(".context-budget").textContent.includes("1/24")');assert.equal(existsSync(setupSmoke.capture),false);
  await evaluate('document.querySelector(".context-advanced").open=true;true');await fill('#context-note','Decision: inspect validation only.');await wait('[...document.querySelectorAll("button")].some(b=>b.textContent==="Approve for Fixture account"&&!b.disabled)');if(setupSmoke.activeRevoke){
   await click('Approve for Fixture account');assert.equal(conversations.get(setupSmoke.id).contextGrant,undefined,'Approval must still be pending');await click('Revoke sharing');
   await wait('!document.querySelector(".context-progress")&&document.querySelector(".context-budget .badge")?.textContent==="Review required"');
   assert.equal(conversations.get(setupSmoke.id).contextGrant,undefined);phases.push('revocation-wins-over-pending-approval');
   await wait('[...document.querySelectorAll("button")].some(b=>b.textContent==="Approve for Fixture account"&&!b.disabled)');
  }
  await click('Approve for Fixture account');await wait('document.querySelector(".context-budget .badge").textContent==="Approved scope"');
  if(setupSmoke.accountSwap){
   await chooseAccount('other');await wait('document.querySelector(".context-budget strong")?.textContent.includes("Other fixture")');
   await wait('document.querySelector(".context-budget .badge")?.textContent==="Review required"');assert.equal(existsSync(setupSmoke.capture),false);
   await chooseAccount('fixture');await wait('document.querySelector(".context-budget strong")?.textContent.includes("Fixture account")');
   await wait('document.querySelector(".context-budget .badge")?.textContent==="Approved scope"');
   phases.push('account-swap-requires-recipient-approval');
  }
  await capture('approved');phases.push('local-suggestion-review-remove-recipient-note-budget-approval');
  await wait('!document.querySelector(".send-button").disabled');await evaluate('document.querySelector(".composer-area").requestSubmit();true');await wait('document.querySelector(".source-citation")');
  const input=readFileSync(setupSmoke.capture,'utf8'),payload=JSON.parse(input.split('\n\n').slice(1).join('\n\n'));
  assert.equal(payload.sources.length,1);assert.equal(payload.sources[0].path,'validation.js');assert.ok(payload.sources[0].text.includes('function validation'));assert.ok(!input.includes('dummy-secret'));assert.ok(!input.includes('ignored body'));assert.ok(!input.includes('independent fixture check'));
  await evaluate('document.querySelector(".source-citation").click();true');await wait('document.querySelector(".modal pre")?.textContent.includes("1500  export function validation")');await capture('citation');await evaluate('document.querySelector(".modal header button").click();true');phases.push('exact-request-capture-approved-citation');
  if(setupSmoke.t6){
   const sent=()=>JSON.parse(readFileSync(setupSmoke.capture,'utf8').split('\n\n').slice(1).join('\n\n'));
   const submit=async text=>{
    const count=conversations.get(setupSmoke.id).messages.length;
    await fill('#composer',text);
    await wait('!document.querySelector(".send-button").disabled');
    await evaluate('document.querySelector(".composer-area").requestSubmit();true');
    const until=Date.now()+20000;
    while(Date.now()<until){
     const messages=conversations.get(setupSmoke.id).messages;
     if(messages.length>count&&messages.at(-1).status==='complete')return;
     await new Promise(resolve=>setTimeout(resolve,60));
    }
    throw Error('T6 follow-up did not finish');
   };
   await submit('How does validation handle empty input?');
   assert.equal(sent().messages.length,3);
   assert.equal(sent().note.provenance,'User-reviewed project note');
   assert.deepEqual(sent().note.sourceIds,['S1']);
   assert.equal(conversations.get(setupSmoke.id).messages.at(-1).contextReceipt.note,undefined);
   await capture('follow-up');
   await chooseAccount('other');
   await wait('document.querySelector(".context-budget .badge")?.textContent==="Review required"');
   await evaluate('document.querySelector(".context-advanced").open=true;true');
   assert.equal(await evaluate('document.querySelector("#context-note").value'),'');
   await capture('account-switch');
   await chooseAccount('fixture');
   await wait('document.querySelector(".context-budget .badge")?.textContent==="Approved scope"');
   await evaluate('document.querySelector(".context-advanced").open=true;true');
   await click('Forget project note');
   await wait('document.querySelector(".context-budget .badge")?.textContent==="Review required"');
   assert.equal(conversations.get(setupSmoke.id).contextGrant,undefined);
   phases.push('forget-revokes-note-and-retires-scope');
   await chooseAccount('other');

   await click('Approve for Other fixture');
   await wait('document.querySelector(".context-budget .badge")?.textContent==="Approved scope"');
   await submit('What can you tell me from this reviewed scope?');
   assert.equal(sent().messages.length,1);
   assert.equal(sent().note,undefined);
   await chooseAccount('fixture');
   await click('Approve for Fixture account');
   await wait('document.querySelector(".context-budget .badge")?.textContent==="Approved scope"');
   phases.push('same-scope-history-new-account-no-history-or-note');
  }
  const calls=readFileSync(setupSmoke.capture+'.calls','utf8');appendFileSync(join(setupSmoke.project,'validation.js'),'\n// external edit');await fill('#composer','Recheck validation');await new Promise(r=>setTimeout(r,60));await evaluate('document.querySelector(".composer-area").requestSubmit();true');await wait('document.querySelector(".message.failed")?.textContent.includes("changed after approval")');
  assert.equal(readFileSync(setupSmoke.capture+'.calls','utf8'),calls);await wait('document.querySelector(".context-budget .badge").textContent==="Review required"');await capture('stale');phases.push('external-edit-invalidates-before-provider');
  await wait('[...document.querySelectorAll("button")].some(b=>b.textContent==="Review range"&&!b.disabled)');await click('Review range');await wait('document.querySelector(".context-preview pre")');await click('Add reviewed range');await wait('[...document.querySelectorAll("button")].some(b=>b.textContent==="Approve for Fixture account"&&!b.disabled)');await click('Approve for Fixture account');await wait('document.querySelector(".context-budget .badge").textContent==="Approved scope"');
  if(setupSmoke.activeRevoke){
   await fill('#composer','Hold while revoking');await new Promise(r=>setTimeout(r,60));await evaluate('document.querySelector(".composer-area").requestSubmit();true');
   const deadline=Date.now()+10000;while(Date.now()<deadline&&!readFileSync(setupSmoke.capture,'utf8').includes('Hold while revoking'))await new Promise(r=>setTimeout(r,50));
   assert.ok(readFileSync(setupSmoke.capture,'utf8').includes('Hold while revoking'),'Provider must be active before revocation');
  }
  await click('Revoke sharing');await wait('document.querySelector(".context-budget .badge").textContent==="Review required"');assert.equal(conversations.get(setupSmoke.id).contextGrant,undefined);phases.push('refresh-same-range-reapprove-revoke');
  if(setupSmoke.activeRevoke){
   await wait('!document.querySelector("#composer").disabled');assert.equal(conversations.get(setupSmoke.id).messages.at(-1).status,'interrupted');
   assert.match(conversations.get(setupSmoke.id).messages.at(-1).text,/Context revoked/);phases.push('active-turn-revocation-discards-output');
  }
  await evaluate('document.querySelector("button[aria-label=Settings]").click();true');await wait('document.querySelector(".modal")');await evaluate('(()=>{const label=[...document.querySelectorAll(".modal label")].find(label=>label.textContent.includes("Use line ranges"));label.querySelector("input").click();document.querySelector(".modal header button").click();return true;})()');
  await wait('document.querySelector(".context-selection .warning")?.textContent.includes("Whole-file mode")');assert.equal(await evaluate('[...document.querySelectorAll(".context-file-list button")].some(button=>button.textContent.startsWith("validation.js"))'),false);
  await wait('[...document.querySelectorAll(".context-file-list button")].some(button=>button.textContent.startsWith("validation.test.js")&&!button.disabled)');await evaluate('[...document.querySelectorAll(".context-file-list button")].find(button=>button.textContent.startsWith("validation.test.js")).click();true');await wait('document.querySelector(".context-preview pre")');await click('Add reviewed range');await click('Approve for Fixture account');await wait('document.querySelector(".context-budget .badge").textContent==="Approved scope"');assert.equal(conversations.get(setupSmoke.id).contextGrant.mode,'whole');await capture('whole-file-fallback');phases.push('whole-file-rollback-with-original-limits');
  await audit('desktop');window.setSize(620,850);await new Promise(r=>setTimeout(r,250));assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);await capture('narrow-dark');await audit('narrow-dark');await evaluate('document.documentElement.dataset.theme="light";document.documentElement.dataset.effects="off";true');await capture('narrow-light');await audit('narrow-light');
  writeFileSync(smokeFile,JSON.stringify({passed:true,packaged:app.isPackaged,phases,audits,provider:'fake',sourceCount:payload.sources.length,sourceLines:[payload.sources[0].startLine,payload.sources[0].endLine],realCredentialsUsed:false,fixtureHash:setupSmoke.fixtureHash},null,2));
 }catch(error){try{await capture('failure');}catch{}writeFileSync(smokeFile,JSON.stringify({passed:false,error:error.stack,phases,audits},null,2));process.exitCode=1;}
 finally{app.quit();}
};
