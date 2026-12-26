const {writeFileSync}=require('node:fs');
module.exports=async({window,smokeFile,app,positive,core,trayCheck,recovery,task})=>{
  const evaluate=code=>window.webContents.executeJavaScript(code,true);
  async function wait(code){
    const until=Date.now()+15000;
    while(Date.now()<until){
      if(await evaluate(code))return;
      await new Promise(resolve=>setTimeout(resolve,50));
    }
    throw Error('Restricted check demo timed out: '+code);
  }
  try{
    await wait('!!document.querySelector(".project-group nav button:enabled")');
    await evaluate('document.querySelector(".project-group nav button:enabled").click();true');
    await wait('!!document.querySelector(".private-check")');
    if(recovery){
      trayCheck();
      let count=0;
      const start=performance.now();
      window.hide();
      await core.effect(task,'folder-apply',async()=>{
        count++;const exited=require('node:events').once(core.process,'close');core.process.kill();await exited;
      }).catch(()=>{});
      await new Promise(resolve=>setTimeout(resolve,250));
      if(count!==1||(await core.inspect(task)).length!==1)throw Error('Recovery replay mismatch');
      await evaluate('document.querySelector("#main-tab-Checks").click();true');
      await wait('document.body.innerText.includes("inspect before retrying")');
      const elapsed=performance.now()-start;
      await new Promise(resolve=>setTimeout(resolve,150));
      writeFileSync(smokeFile+'.png',(await window.webContents.capturePage()).toPNG());
      writeFileSync(smokeFile,JSON.stringify({passed:elapsed<1000,packaged:app.isPackaged,count,elapsed}));
      core.close();app.exit(elapsed<1000?0:1);return;
    }
    await evaluate('document.querySelector("#main-tab-Checks").click();true');
    const click=()=>evaluate('document.querySelector(".private-check button").click();true');
    const samples=[];
    if(positive){
      for(const file of ['sample.test.cjs','sample.test.cjs','long.test.cjs']){
        await evaluate('(()=>{const s=document.querySelector(".private-check select");s.value='+JSON.stringify(file)+';s.dispatchEvent(new Event("change",{bubbles:true}));return true})()');
        await click();
        await wait('document.querySelector(".private-check button").textContent==="Approve and run"');
        await wait('document.querySelector(".private-check code").textContent.includes('+JSON.stringify(file)+')');
        if(!samples.length){
          await new Promise(r=>setTimeout(r,150));
          writeFileSync(smokeFile+'.review.png',(await window.webContents.capturePage()).toPNG());
        }
        const start=performance.now();
        await click();
        await wait('document.querySelector(".private-check button").textContent==="Cancel"');
        const ack=performance.now()-start;
        if(file==='long.test.cjs'){
          await new Promise(r=>setTimeout(r,2400));
          const stop=performance.now();
          await click();
          await wait('document.querySelector(".private-check [role=status]").textContent.includes("Stopping")||!!document.querySelector(".private-check [role=alert]")');
          const fence=performance.now()-stop;
          await wait('!!document.querySelector(".private-check [role=alert]")');
          if(fence>250)throw Error('Slow cancellation fence');
          samples.push({file,ack,fence,stopMs:performance.now()-stop});
        }else{
          await wait('document.querySelector(".private-check pre")?.textContent.includes("sample-passed")');
          samples.push({file,ack,elapsed:performance.now()-start});
          await new Promise(r=>setTimeout(r,150));
          writeFileSync(smokeFile+'.output.png',(await window.webContents.capturePage()).toPNG());
        }
      }
    }else{
    await click();
    await wait('!!document.querySelector(".private-check [role=alert]")?.textContent.startsWith("Restricted mode")');
    if(await evaluate('document.querySelector(".private-check").innerText.includes("Approve and run")'))throw Error('Unsafe approval visible');
    }
    await evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
    await new Promise(resolve=>setTimeout(resolve,150));
    writeFileSync(smokeFile+'.png',(await window.webContents.capturePage()).toPNG());
    writeFileSync(smokeFile,JSON.stringify({passed:true,packaged:app.isPackaged,restricted:!positive,samples}));
    app.exit(0);
  }catch(error){writeFileSync(smokeFile,JSON.stringify({passed:false,error:error.message}));app.exit(1);}
};
