const assert=require('node:assert/strict');
const {join,dirname}=require('node:path');
const {readFileSync,writeFileSync}=require('node:fs');
const {setTimeout:delay}=require('node:timers/promises');

module.exports=async({window,app,smokeFile,setupSmoke,conversations})=>{
  const {u2:stage,id}=setupSmoke,root=dirname(smokeFile),wc=window.webContents;
  const row=()=>conversations.get(id);
  const ev=code=>wc.executeJavaScript(code,true);
  const report={stage,packaged:app.isPackaged};
  async function wait(code){
    const end=Date.now()+(stage==='large'?85000:15000);
    while(Date.now()<end){
      if(await ev('Boolean('+code+')'))return;
      await delay(45);
    }
    throw Error('Timeout '+code);
  }
  const click=label=>wait(`(()=>{const b=[...document.querySelectorAll("button:enabled")].find(b=>b.textContent.trim()===${JSON.stringify(label)}&&b.getClientRects().length);if(!b)return false;b.click();return true;})()`);
  const type=async(selector,text)=>{
    await ev('document.querySelector('+JSON.stringify(selector)+').focus();true');
    await wc.insertText(text);
  };
  const shot=async name=>{
    await delay(220);
    writeFileSync(smokeFile+'.'+name+'.png',(await wc.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());
  };
  const suggest='Suggest ranges for my question';
  const question='How does a checkout total reach the UI?';
  const note='Keep integer cents until display.';
  try{
    assert.equal(row().project,join(root,'safe-project'));
    const profiles=Object.values(JSON.parse(readFileSync(join(root,'smoke-user-data','profiles.json'))));
    assert.equal(profiles.length,1);
    assert.ok(profiles[0].launcher.args.includes('--u2'));
    await wait('document.querySelector(".project-group nav button:enabled")');
    await ev('document.querySelector(".project-group nav button:enabled").click();true');
    await wait('document.querySelector("#mode:enabled")');
    await ev('document.querySelector("#mode").value="ask";document.querySelector("#mode").dispatchEvent(new Event("change",{bubbles:true}));true');
    await ev('document.querySelector("[aria-controls=workspace-inspector][aria-expanded=false]")?.click();true');
    await wait('document.querySelector(".context-selection")||document.body.innerText.includes("Review project context")');
    if(!await ev('Boolean(document.querySelector(".context-selection"))'))await click('Review project context');
    await wait('document.querySelector(".context-selection")');
    await wait('document.body.innerText.includes("eligible files")');
    if(stage==='large'){
      assert.equal(row().contextGrant,undefined);
      await wait('document.body.innerText.includes("10000 eligible files")');
      await click(suggest);
      await wait('document.querySelector(".context-progress")');
      await delay(120);
      const start=performance.now();
      await type('#composer','Typing during refresh');
      await wait('document.querySelector("#composer").value.includes("Typing during refresh")&&document.querySelector(".context-progress")');
      report.typingMs=Math.round(performance.now()-start);
      await click('Cancel lookup');
      await wait('document.body.innerText.includes("Local lookup cancelled")');
      await shot('cancel');
      await click(suggest);
      await wait('document.body.innerText.includes("indexed /")');
      report.refresh=await ev('document.body.innerText.split("\\n").find(s=>s.includes("indexed /"))');
      assert.match(report.refresh,/9999 indexed \/ 0 reused/);
      await click(suggest);
      await wait('document.body.innerText.includes("9999 reused")');
      report.warm=await ev('document.body.innerText.split("\\n").find(s=>s.includes("indexed /"))');
    }else if(stage==='save'){
      await type('#composer',question);
      await click(suggest);
      await wait('document.querySelectorAll(".suggested-context .range-card").length>=2');
      for(const path of ['money.js','panel.js']){
        await ev(`[...document.querySelectorAll('.suggested-context .range-card')].find(c=>c.querySelector('strong').textContent.startsWith('${path} ')).querySelector('button:last-child').click();true`);
      }
      await wait('document.querySelector(".context-budget").textContent.includes("2/24")');
      await ev('document.querySelector(".context-advanced").open=true;true');
      await type('#context-note',note);
      await click('Approve for Fixture ChatGPT');
      await wait('document.querySelector(".context-budget .badge")?.textContent==="Approved scope"');
      assert.equal(row().contextGrant.note,note);
      await wait('document.querySelector(".send-button:enabled")');
      await ev('document.querySelector(".send-button").click();true');
      await wait('document.querySelectorAll(".source-citation").length===2');
      const input=readFileSync(join(root,'capture'),'utf8');
      assert.doesNotMatch(input,/EXCLUDED_MARKER|LOCAL_TEST_ONLY|private\.js/);
      assert.ok(input.includes(note)&&input.includes(question));
      for(const [i,match] of ['function checkoutTotal','function display'].entries()){
        await ev('document.querySelectorAll(".source-citation")['+i+'].click();true');
        await wait('document.querySelector(".modal pre")?.textContent.includes('+JSON.stringify(match)+')');
        await shot('citation'+i);
        await ev('document.querySelector(".modal header button").click();true');
      }
    }else if(stage==='forget'){
      await wait('document.querySelector("#context-note").value==='+JSON.stringify(note));
      await ev('document.querySelector(".context-advanced").open=true;document.querySelector("#context-note").scrollIntoView({block:"center"});true');
      await shot('decision');
      await click('Forget project note');
      await wait('document.querySelector(".context-budget .badge").textContent==="Review required"');
      assert.equal(row().contextGrant,undefined);
    }else{
      await wait('document.body.innerText.includes("Saved context expired or changed")');
      assert.equal(await ev('document.querySelector("#context-note").value'),'');
      if(stage==='rename'){
        await type('#composer',question);
        await click(suggest);
        await wait('document.querySelector(".suggested-context")?.innerText.includes("pricing.js")');
        assert.doesNotMatch(await ev('document.querySelector(".suggested-context").innerText'),/money\.js/);
        await ev('document.querySelector("#composer").select();true');
        wc.delete();
      }
      await shot('stale');
    }
    report.passed=true;
  }catch(error){
    report.error=error.message;
    report.visible=await ev('document.body.innerText.slice(0,1500)');
  }finally{writeFileSync(smokeFile,JSON.stringify(report));app.quit();}
};
