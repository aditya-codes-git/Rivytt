const assert=require('node:assert/strict');
const {writeFileSync}=require('node:fs');
const {setTimeout:delay}=require('node:timers/promises');
const {slotsOf}=require('./worker-graph.cjs');

module.exports=async({window,dialog,app,smokeFile,setupSmoke,conversations})=>{
  const {id,stage,goal}=setupSmoke,wc=window.webContents,row=()=>conversations.get(id);
  const report={stage,packaged:app.isPackaged,passed:false};
  const ev=code=>wc.executeJavaScript(code,true);
  const wait=async(expr,ms=15000)=>{
    const until=Date.now()+ms;
    while(!await ev('Boolean('+expr+')')){
      if(Date.now()>until)throw Error(expr);
      await delay(75);
    }
  };
  async function click(selector){
    const query='document.querySelector('+JSON.stringify(selector)+')';
    await wait(query);
    await ev(query+'.click();true');
  }
  const decision='document.querySelector(".team-disclosure")';
  try{
    dialog.showMessageBox=async()=>{report.dialog=true;return {response:1};};
    await click('.project-group nav button:enabled');
    await wait('document.querySelector(".task-breadcrumb h1")?.textContent==="Fix inventory totals" && document.querySelector("#account")?.innerText.includes("6.2")');
    const checkpoint=row().leadCheckpoint?.digest;
    const retained=stage==='resume'?slotsOf(row().leadCheckpoint).filter(Boolean).length:0;
    if(stage==='resume')assert.ok(retained>0&&retained<7);
    await ev(`(()=>{
      const input=document.querySelector('#composer');
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,${JSON.stringify(goal)});
      input.dispatchEvent(new Event('input',{bubbles:true}));return true;
    })()`);
    await click('.send-button:enabled');
    if(stage==='rollback'){
      await wait('document.body.innerText.includes("Expanded workers are disabled.")');
      assert.ok(checkpoint);
      assert.equal(row().leadCheckpoint.digest,checkpoint);
      assert.equal(await ev('!!'+decision),false);
      report.blocked=true;
      report.passed=true;
      writeFileSync(smokeFile,JSON.stringify(report));
      app.exit();
      return;
    }
    await wait(decision,90000);
    await click('.team-disclosure summary');
    const scope=await ev(decision+'.innerText');
    assert.ok(scope.includes('Capacity fixture')===(stage==='pause'));
    assert.match(scope,/Review combined edits/);
    const previousTurn=row().turn?.id;
    await click('.execution-card .actions .primary');
    const until=Date.now()+350000;
    while(Date.now()<until){
      if(row().turn?.id!==previousTurn&&(row().turn?.status==='error'||row().delivery?.state==='complete'||row().delivery?.state==='attention'))break;
      await delay(100);
    }
    assert.equal(row().leadCheckpoint?.version,2);
    if(stage==='pause'){
      assert.equal(row().turn.status,'error');
      assert.match(row().turn.stage,/capacity/);
      assert.equal(row().leadCheckpoint.capacity.length,1);
      const slots=slotsOf(row().leadCheckpoint);
      report.retained=slots.filter(Boolean).length;
      assert.ok(report.retained>0&&report.retained<7);
      assert.equal(slots[2],null);
      assert.ok(!row().delivery?.commit);
    }else{
      assert.equal(row().delivery?.state,'complete',row().turn?.stage);
      assert.equal(row().delivery.team.files,7);
      assert.equal(row().delivery.team.checks,8);
      assert.deepEqual(row().delivery.team.corrected,['ui.cjs']);
      assert.equal(row().delivery.team.modules.find(module=>module.path==='ui.cjs')?.provider,'antigravity');
      await wait('document.querySelector("#main-panel-Chat")?.innerText.includes("Verified all seven inventory modules.")');
      writeFileSync(smokeFile+'.chat.png',(await wc.capturePage()).toPNG());
      await click('button[aria-label="Details"]');
      const checks='[...document.querySelectorAll(".flyout-options button")].find(button=>button.textContent.trim()==="Checks")';
      await wait(checks);
      await ev('('+checks+').click();true');
      await click('#main-panel-Checks .team-result details summary');
      await wait('document.querySelector("#main-panel-Checks .team-result")?.innerText.includes("Reviewed revision")');
      const detail=await ev('document.querySelector("#main-panel-Checks .team-result").innerText');
      assert.match(detail,/integration\.test\.cjs/);
      assert.match(detail,/ui\.test\.cjs/);
      assert.match(detail,/Antigravity/);
      assert.equal(row().messages.filter(message=>message.text==='Verified all seven inventory modules.').length,1);
      writeFileSync(smokeFile+'.details.png',(await wc.capturePage()).toPNG());
      report.generated=7-retained;
      report.candidate=row().delivery.team.candidate;
    }
    assert.ok(!report.dialog);
    report.passed=true;
  }catch(error){
    report.error=error.message;
    report.turn=row().turn?.stage;
    report.visible=await ev('document.body.innerText.slice(-850)').catch(()=>null);
  }
  writeFileSync(smokeFile,JSON.stringify(report));
  app.exit();
};
