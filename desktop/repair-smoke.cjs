const {writeFileSync}=require('node:fs');
module.exports=async({window,smokeFile,app,dialog,kind,id})=>{
  const evaluate=code=>window.webContents.executeJavaScript(code,true);
  const wait=async code=>{
    const until=Date.now()+45000;
    while(Date.now()<until){if(await evaluate(code))return;await new Promise(r=>setTimeout(r,75));}
    throw Error('Missing '+code);
  };
  try{
    const mode=kind==='date'?'repair':kind;
    dialog.showMessageBox=async(_window,options)=>({response:options.message.startsWith('Run a bounded repair')||options.message.startsWith('Create a Vite')||options.message.startsWith('Create a Node')?0:1});
    if(kind==='date')await evaluate("window.rivyttDesktop.workspace("+JSON.stringify({version:1,action:'context',id,profile:'google',selection:{readPaths:[],writePaths:['date.cjs'],checks:['date.test.cjs'],newPaths:[],allowDelete:false}})+").then(()=>true)");
    await wait('!!document.querySelector(".project-group nav button:enabled")');
    await evaluate('document.querySelector(".project-group nav button:enabled").click();true');
    await wait('!!document.querySelector("#mode option[value='+mode+']")');
    await evaluate('(()=>{const m=document.querySelector("#mode");m.value="'+mode+'" ;m.dispatchEvent(new Event("change",{bubbles:true}));const c=document.querySelector("#composer");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(c,"Fix leap year validation");c.dispatchEvent(new Event("input",{bubbles:true}));return true})()');
    await wait('!!document.querySelector(".send-button:enabled")');
    await evaluate('document.querySelector(".composer-area").requestSubmit();true');
    await wait('!!document.querySelector(".plan-card")');
    const timeline=await evaluate('document.querySelector("[aria-label=\\"Repair progress\\"]").innerText');
    if(!timeline.includes('Exit code 0')||kind==='date'&&!timeline.includes('Candidate 1 · Failed')||kind==='vite'&&!timeline.includes('persistence · Failed'))throw Error('Missing repair evidence');
    await new Promise(r=>setTimeout(r,250));
    writeFileSync(smokeFile+'.png',(await window.webContents.capturePage()).toPNG());
    writeFileSync(smokeFile,JSON.stringify({passed:true,packaged:app.isPackaged,timeline}));app.exit(0);
  }catch(error){writeFileSync(smokeFile,JSON.stringify({passed:false,error:error.message,text:await evaluate('document.body.innerText.slice(-700)')}));app.exit(1);}
};
