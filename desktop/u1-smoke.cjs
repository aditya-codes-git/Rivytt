const assert=require('node:assert/strict');
const {readFileSync,writeFileSync,readdirSync,existsSync}=require('node:fs');
const {dirname,join}=require('node:path');
const {setTimeout:delay}=require('node:timers/promises');

module.exports=async({window,dialog,app,smokeFile,setupSmoke,conversations})=>{
  const {id,scenario,goal}=setupSmoke,root=dirname(smokeFile);
  const project=join(root,'safe-project'),turns=join(root,'capture.turns');
  const wc=window.webContents,ev=code=>wc.executeJavaScript(code,true);
  const row=()=>conversations.get(id);
  const snapshot=()=>readdirSync(project).map(path=>[path,readFileSync(join(project,path),'utf8')]);
  const original=dialog.showMessageBox;
  let approvals=0;
  const until=async(test,label)=>{
    const end=Date.now()+120000;
    while(!await test()){
      if(Date.now()>end)throw Error('Timeout waiting for '+label);
      await delay(80);
    }
  };
  const wait=code=>until(()=>ev('Boolean('+code+')'),code);
  const click=async selector=>{
    const target='document.querySelector('+JSON.stringify(selector)+')';
    await wait(target+'&&!'+target+'.disabled&&'+target+'.getClientRects().length');
    await ev(target+'.click();true');
  };
  const shot=async name=>{
    await delay(320);
    writeFileSync(smokeFile+'.'+name+'.png',(await wc.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());
  };
  const history=()=>ev('window.rivyttDesktop.workspace('+JSON.stringify({version:1,action:'goal-history',id})+')');
  const select='.project-group nav button:enabled';
  try{
    assert.equal(row().project,project);
    const before=snapshot();
    const profiles=Object.values(JSON.parse(readFileSync(join(root,'smoke-user-data','profiles.json'))));
    assert.equal(profiles.length,1);
    assert.equal(profiles[0].name,'Fixture ChatGPT');
    assert.ok(profiles[0].launcher.args.includes('--u1-'+scenario));
    dialog.showMessageBox=async(_,options)=>{
      assert.match(options.message,/^Allow change with Fixture ChatGPT/);
      assert.deepEqual(options.buttons,['Allow once','Cancel']);
      assert.match(options.detail,/3 model calls/);
      assert.doesNotMatch(options.detail,/unrelated\.txt/);
      assert.equal(++approvals,1);
      return {response:0};
    };
    await click(select);
    await click('.empty-thread-actions button[aria-label="Try Auto"]');
    await ev('document.querySelector("#composer").focus();true');
    await wc.insertText(goal);
    await wait('document.querySelector(".auto-goal strong")?.textContent==="Change"');
    await click('.send-button');
    if(scenario==='stop'){
      await until(()=>existsSync(turns),'provider start');
      await click('.stop-turn');
    }
    await until(()=>row().messages.length>=2&&row().messages.at(-1).status!=='pending','settled message');
    await wait('document.querySelector("#composer:enabled")');
    const receipts=await history();
    assert.equal(receipts.length,1);
    const [{steps,state}]=receipts;
    const calls=steps.filter(s=>s.kind==='provider');
    const checks=steps.filter(s=>s.kind==='check');
    assert.equal(approvals,1);
    assert.equal(checks[0]?.outcome.counts?.fail,3,row().messages.at(-1).text);
    const success=['lookup','retry'].includes(scenario);
    assert.equal(calls.length,success?2:1);
    if(success){
      assert.equal(state,'complete');
      assert.equal(row().draft?.plan?.tasks[0].edits.length,2);
      if(scenario==='lookup'){
        assert.equal(steps.filter(s=>s.kind==='read').length,1);
        assert.deepEqual(readFileSync(turns,'utf8').trim().split('\n').map(line=>JSON.parse(line).length),[1,2]);
      }else assert.equal(checks[1].outcome.counts.fail,1);
      for(const check of checks.slice(-2))assert.equal(check.outcome.counts.pass,3);
      await click('#main-tab-Changes');
      await wait('document.querySelector("#main-panel-Changes").innerText.includes("discount.cjs")');
      await ev('document.querySelectorAll("#main-panel-Changes details").forEach(d=>d.open=true);true');
      await shot('changes');
    }else{
      assert.ok(!row().draft?.plan);
      assert.equal(checks.length,1);
      if(scenario==='stop')assert.equal(state,'interrupted');
      if(scenario==='clarify')assert.equal(state,'needs scope review');
      if(scenario==='denied'){
        assert.equal(state,'error');
        assert.match(row().messages.at(-1).text,/approved source path/);
        assert.ok(!steps.some(s=>s.kind==='read'));
      }
      await shot('outcome');
    }
    const sent=readFileSync(turns,'utf8');
    await new Promise(resolve=>{wc.once('did-finish-load',resolve);wc.reload();});
    await click(select);
    await click('#main-tab-Chat');
    await click('.task-options');
    await click('.auto-goal details summary');
    await wait('document.querySelectorAll(".auto-goal article li").length==='+steps.length);
    await ev('document.querySelector(".auto-goal article li:last-child").scrollIntoView({block:"nearest",behavior:"instant"});true');
    await shot('receipt');
    assert.deepEqual(await history(),receipts);
    assert.equal(readFileSync(turns,'utf8'),sent);
    assert.deepEqual(snapshot(),before);
    writeFileSync(smokeFile,JSON.stringify({passed:true,packaged:app.isPackaged,scenario,state,steps:steps.map(s=>[s.kind,s.outcome.status])}));
  }catch(error){
    writeFileSync(smokeFile,JSON.stringify({passed:false,scenario,error:error.stack,last:row()?.messages.at(-1)?.text?.slice(0,160)}));
  }finally{dialog.showMessageBox=original;app.quit();}
};
