const {writeFileSync}=require('node:fs');
module.exports=async({window,smokeFile,app,dialog,kind,id})=>{
  const evaluate=code=>window.webContents.executeJavaScript(code,true);
  const wait=async code=>{
    const until=Date.now()+(kind==='lead'?100000:45000);
    while(Date.now()<until){if(await evaluate(code))return;await new Promise(r=>setTimeout(r,75));}
    throw Error('Missing '+code);
  };
  try{
    if(kind==='workbench'||kind==='visual'){
      const report=await require(kind==='visual'?'./visual-smoke.cjs':'./workbench-smoke.cjs')({window,dialog,wait,evaluate,id,smokeFile});
      writeFileSync(smokeFile,JSON.stringify({passed:true,packaged:app.isPackaged,...report}));app.exit(0);return;
    }
    const mode=kind==='lead'?'split':kind==='date'?'repair':kind==='node-filter'?'node':kind;
    let repairReviews=0;
    dialog.showMessageBox=async(_window,options)=>{
      if(kind==='lead'){
        const limit=[4,3,1][repairReviews++];
        if(!options.message.startsWith(limit===4?'Delegate to two accounts':'Run serially')||
          !['Also share verified output of contract.cjs','Up to '+limit+' calls','integration.test.cjs','Fixture Google',limit===4?'Fixture Two':'Recheck locally'].every(t=>options.detail.includes(t)))throw Error('Incorrect consent for '+limit+' calls');
        return {response:0};
      }
      if(mode==='node'){
        repairReviews++;
        if(!options.message.startsWith('Run offline Node recipe')||!['ui.cjs','api.cjs','3 requests','checks/web.test.cjs'].every(x=>options.detail.includes(x)))throw Error('Missing Node approval');
        return {response:0};
      }
      if(kind==='date'){
        repairReviews++;
        if(!options.detail?.includes('Rivytt found one matching test')||!options.detail.includes('date.test.cjs')||
          !options.detail.includes('date.cjs')||!options.detail.includes('3 requests'))throw Error('Incomplete scope review');
      }
      return {response:options.message.startsWith('Delegate to two accounts')||options.message.startsWith('Run a bounded repair')||options.message.startsWith('Create a Vite')||options.message.startsWith('Create a Node')?0:1};
    };
    await wait('!!document.querySelector(".project-group nav button:enabled")');
    await evaluate('document.querySelector(".project-group nav button:enabled").click();true');
    await wait('!!document.querySelector("#mode option[value='+mode+']")');
    if(mode==='split'){
      await evaluate('document.querySelector("#account").click();true');
      await wait('!!document.querySelector("[data-profile=google]")');
      await evaluate('document.querySelector("[data-profile=google]").click();true');
    }
    const goal=kind==='lead'?'Add currency\nDefine pricing contract\nAfter 2: Build pricing API\nAfter 2: Build pricing UI':kind==='node'?'Build a travel expense tracker':kind==='node-filter'?'Add an inclusive minimum amount filter to both UI and API':kind==='split'?'Edit label and Fix parser':kind==='http'?'Return a greeting':kind==='vite'?'Build a persistent task list':'Fix leap year validation';
    await evaluate('(()=>{const m=document.querySelector("#mode");m.value="'+mode+'" ;m.dispatchEvent(new Event("change",{bubbles:true}));const c=document.querySelector("#composer");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(c,'+JSON.stringify(goal)+');c.dispatchEvent(new Event("input",{bubbles:true}));return true})()');
    if(mode==='split'){
      await wait('!!document.querySelector(".composer-area option[value=other]")');
      await evaluate('(()=>{const m=document.querySelector(".composer-area option[value=other]").parentElement;m.value="other";m.dispatchEvent(new Event("change",{bubbles:true}));return true})()');
    }
    await wait('!!document.querySelector(".send-button:enabled")');
    await evaluate('document.querySelector(".composer-area").requestSubmit();true');
    if(kind==='lead'){
      for(const [done,suffix] of [[1,''],[4,' with correct cent conversion']]){
        await wait('document.body.innerText.includes("Resume split · '+done+'/4")');
        if(done===4)await wait('document.body.innerText.includes("integration.test.cjs failed")');
        writeFileSync(smokeFile+'.'+done+'.png',(await window.webContents.capturePage()).toPNG());
        await evaluate('(()=>{const b=[...document.querySelectorAll("button")].find(b=>b.textContent.startsWith("Resume split"));b.click();return true})()');
        await evaluate('(()=>{const m=document.querySelector(".composer-area option[value=other]").parentElement;m.value="";m.dispatchEvent(new Event("change",{bubbles:true}));const c=document.querySelector("#composer");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(c,'+JSON.stringify(goal+suffix)+');c.dispatchEvent(new Event("input",{bubbles:true}));return true})()');
        await wait('!!document.querySelector(".send-button:enabled")');
        await evaluate('document.querySelector(".composer-area").requestSubmit();true');
      }
    }
    await wait('!!document.querySelector(".plan-card")');
    if(kind==='date'&&repairReviews!==1)throw Error('Expected one scope review');
    const timeline=await evaluate('[...document.querySelectorAll("[aria-label=\\"Repair progress\\"]")].at(-1).innerText');
    if(mode==='node'&&(repairReviews!==1||!timeline.includes('Fresh check · Exit code 0')||!timeline.includes('Browser assets and loopback API · Exit code 0')||kind==='node-filter'&&!timeline.includes('Candidate 1 · Failed')))throw Error('Missing Node evidence');
    if(kind==='lead'){
      const {join,dirname}=require('node:path'),{readFileSync}=require('node:fs');
      const get=path=>readFileSync(join(dirname(smokeFile),path),'utf8').trim();
      if(repairReviews!==3||get('counter')!=='5'||get('counter-b')!=='1'||!['contract','currency','api','ui'].every(p=>get('calendar/'+p+'.cjs')==='module.exports=null;'))throw Error('Unexpected spend or owner write');
    }
    if(mode==='split'&&!timeline.includes('Integrated integration.test.cjs'))throw Error('Missing combined verification');
    if(!timeline.includes('Exit code 0')||kind==='date'&&!timeline.includes('Candidate 1 · Failed')||kind==='vite'&&!timeline.includes('persistence · Failed'))throw Error('Missing repair evidence');
    await new Promise(r=>setTimeout(r,250));
    writeFileSync(smokeFile+'.png',(await window.webContents.capturePage()).toPNG());
    if(kind==='split'){
      async function press(label){
        await wait('(()=>{const b=[...document.querySelectorAll("button:enabled")].find(b=>b.textContent.trim()==='+JSON.stringify(label)+');if(!b)return false;b.click();return true})()');
      }
      await press('Queue');
      await wait('!!document.querySelector("dialog textarea")');
      await evaluate('(()=>{const c=document.querySelector("dialog textarea");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(c,"Review parser coverage");c.dispatchEvent(new Event("input",{bubbles:true}));return true})()');
      await press('Add to queue');
      await wait('document.querySelector("dialog li p")?.textContent==="Review parser coverage"');
      await new Promise(r=>setTimeout(r,200));
      writeFileSync(smokeFile+'.queue.png',(await window.webContents.capturePage()).toPNG());
      await press('Fork latest reply');
      await wait('document.body.innerText.includes("Forked checkpoint.")');
    }
    writeFileSync(smokeFile,JSON.stringify({passed:true,packaged:app.isPackaged,repairReviews,timeline}));app.exit(0);
  }catch(error){writeFileSync(smokeFile,JSON.stringify({passed:false,error:error.message,text:await evaluate('document.body.innerText.slice(-700)')}));app.exit(1);}
};
