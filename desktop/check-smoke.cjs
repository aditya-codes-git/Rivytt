const {writeFileSync}=require('node:fs');
module.exports=async({window,smokeFile,app})=>{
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
    await evaluate('document.querySelector("#main-tab-Checks").click();true');
    await evaluate('document.querySelector(".private-check button").click();true');
    await wait('!!document.querySelector(".private-check [role=alert]")?.textContent.startsWith("Restricted mode")');
    if(await evaluate('document.querySelector(".private-check").innerText.includes("Approve and run")'))throw Error('Unsafe approval visible');
    await evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
    await new Promise(resolve=>setTimeout(resolve,150));
    writeFileSync(smokeFile+'.png',(await window.webContents.capturePage()).toPNG());
    writeFileSync(smokeFile,JSON.stringify({passed:true,packaged:app.isPackaged,restricted:true}));
    app.exit(0);
  }catch(error){writeFileSync(smokeFile,JSON.stringify({passed:false,error:error.message}));app.exit(1);}
};
