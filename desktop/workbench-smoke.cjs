const assert=require('node:assert/strict');
const {writeFileSync}=require('node:fs');
module.exports=async({window,dialog,wait,evaluate,id,smokeFile})=>{
 const click=async selector=>{
   const code='document.querySelector('+JSON.stringify(selector)+')';
   await wait('!!'+code+' && !'+code+'.disabled');
   await evaluate(code+'.click();true');
 };
 const button=async label=>{
   const code='[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==='+JSON.stringify(label)+'&&!b.disabled)';
   await wait('!!'+code);await evaluate(code+'.click();true');
 };
 const capture=async name=>writeFileSync(smokeFile+'.'+name+'.png',(await window.webContents.capturePage()).toPNG());
 const key=(keyCode,modifiers=[])=>{for(const type of ['keyDown','keyUp'])window.webContents.sendInputEvent({type,keyCode,modifiers});};
 const term=(action,args={})=>evaluate('window.rivyttDesktop.workspace('+JSON.stringify({version:1,id,action,...args})+')');
 dialog.showMessageBox=async(_window,options)=>({response:options.message==='Start an isolated terminal?'?0:1});
 await click('.project-group nav button:enabled');
 await wait('!!document.querySelector("#composer:enabled")');
 const toggle=await evaluate(`(async()=>{
  const button=document.querySelector('.topbar [aria-controls="project-sidebar"]');
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>r()));
  const start=button.getAttribute('aria-expanded');let missing=0;
  for(let n=0;n<100;n++){
    button.click();await frame();
    if(!document.querySelector('.composer-area')?.getBoundingClientRect().width)missing++;
  }
  await frame();return {missing,same:start===button.getAttribute('aria-expanded')};
 })()`);
 assert.ok(toggle.same&&toggle.missing===0);
 key('P',['control']);await wait('!!document.querySelector(".commands input")');
 await click('.commands .pin');await wait('!!document.querySelector(".pin[aria-pressed=true]")');
 await capture('palette');await button('Terminal');await button('Start terminal');
 await wait('!!document.querySelector(".terminal-host .xterm")');
 const session=await term('term-status');assert.ok(session.key);
 await term('term-write',{key:session.key,data:'echo $((43*17))\r'});
 await wait("document.querySelector('.xterm-rows')?.textContent.includes('731')");
 await capture('terminal');await button('Files');await button('Terminal');
 await wait("document.querySelector('.xterm-rows')?.textContent.includes('731')");
 await button('Stop terminal');await button('Files');
 await click('.workspace-file-list button');await button('Edit private copy');
 await wait('!!document.querySelector(".editor-panes textarea")');
 await wait("!!localStorage.getItem('rivytt-editor-layout:"+id+"-files')");
 key('Escape');await wait("!document.querySelector('.local-editor')");
 await click('.workspace-file-list button');await button('Restore panes');
 await wait('!!document.querySelector(".editor-panes textarea")');
 await evaluate(`(()=>{const field=document.querySelector(".editor-panes textarea");
 Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(field,"module.exports = year => year % 4 === 0;");
 field.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
 const select=async(label,value)=>evaluate(`(()=>{const field=document.querySelector('select[aria-label="${label}"]');field.value="${value}";field.dispatchEvent(new Event("change",{bubbles:true}));return true})()`);
 await select('Open another file','reference.cjs');
 await wait("document.querySelector('.editor-panes textarea')?.value.includes('pane check')");
 await select('Reference pane',0);
 await wait("document.querySelectorAll('.editor-panes pre').length===2");
 const width=await evaluate("document.querySelector('.editor-panes textarea').offsetWidth");
 await evaluate(`(()=>{const input=document.querySelector('input[aria-label="Editor width"]');
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"30");
 input.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
 await wait("document.querySelector('.editor-panes textarea').offsetWidth<"+width);
 await wait("localStorage.getItem('rivytt-editor-layout:"+id+"')==='30'");
 await capture('editor');await button('Review changes (1)');await wait('!!document.querySelector(".plan-card")');
 return {toggle,terminal:true,localDraft:true};
};
