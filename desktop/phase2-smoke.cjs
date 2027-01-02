const {writeFileSync}=require('node:fs');
const {setTimeout:delay}=require('node:timers/promises');
const assert=require('node:assert/strict');
module.exports=async({window,app,dialog,smokeFile,setupSmoke:s,conversations})=>{
 const wc=window.webContents,row=()=>conversations.get(s.id);
 async function bounded(operation,label){
   let timer;
   try{return await Promise.race([operation,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Timed out '+label)),5000);})]);}
   finally{clearTimeout(timer);}
 }
 const ev=code=>bounded(wc.executeJavaScript(code,true),'reading chat');
 const report={packaged:app.isPackaged,dialogs:0,resume:s.resume};
 const wait=async expr=>{
   const stop=Date.now()+(['browser-restart','chat-switch','notice-toast'].includes(s.kind)?14000:s.live?420000:s.repair?315000:160000);
   while(!await ev('Boolean('+expr+')')){
     if(Date.now()>stop||s.kind!=='notice-toast'&&row().turn?.status==='error'||conversations.rows.some(r=>r.delivery?.state==='attention')||report.dialogs)throw Error(expr);
     await delay(60);
   }
 };
 const click=async selector=>{
   const expr='document.querySelector('+JSON.stringify(selector)+')';
   await wait(expr);
   await ev(expr+'.click();true');
 };
 const compose=async text=>{
   await wait('document.querySelector("#composer:enabled")');
   await ev(`(()=>{
     const field=document.querySelector('#composer');
     field.focus();
     Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(field,${JSON.stringify(text)});
     field.dispatchEvent(new Event('input',{bubbles:true}));
   })()`);
 };
 async function previewFrame(){
   await wait('document.querySelector(".chat-app-preview")?.src.startsWith("rivytt-preview:")');
   for(let i=0;i<50;i++){
     const url=await ev('document.querySelector(".chat-app-preview")?.src');
     const frame=wc.mainFrame.frames.find(item=>item.url===url);
     if(frame&&await frame.executeJavaScript('document.readyState==="complete"').catch(()=>false))return frame;
     await delay(100);
   }
   throw Error('Missing embedded app frame');
 }
 try{
   if(s.kind!=='notice-toast')dialog.showMessageBox=async(_,options)=>{
     if(s.repair==='subset'&&['Apply verified changes to your folder?','Restore folder files from backup?'].includes(options.message))return {response:0};
     report.dialogs++;return {response:1};
   };
   if(s.kind==='todo'){
     conversations.message(row(),'assistant','Earlier read-only reply.','answer');
     await ev(`localStorage.setItem('rivytt-auto:'+ ${JSON.stringify(s.id)},'off');localStorage.setItem('rivytt-mode:'+ ${JSON.stringify(s.id)},'ask');true`);
   }
   if(s.kind==='notice-toast'){
     const region='.rivytt-notice-toaster';
     for(const [theme,project] of [['light','toast-light'],['dark','toast-dark']]){
       report.step=theme+' project removal';
       const remove='button[aria-label="Delete project '+project+'"]:enabled';
       await wait('document.querySelector('+JSON.stringify(remove)+')');
       await ev('document.documentElement.dataset.theme='+JSON.stringify(theme)+';true');
       await click(remove);
       await click('.rivytt-confirmation[open] button[data-emphasis="danger"]');
       report.step=theme+' toast placement';
       const toast='document.querySelector('+JSON.stringify(region+' [data-glass-toast]:not([data-ending-style])')+')';
       await wait(toast+'?.innerText.includes("Project removed from Rivytt.")');
       await delay(500);
       const geometry=await ev('(()=>{const t='+toast+',r=t.getBoundingClientRect(),style=getComputedStyle(t),'+
         'c=t.querySelector("button[aria-label=Close]");'+
         'return {right:innerWidth-r.right,bottom:innerHeight-r.bottom,width:t.offsetWidth,height:t.offsetHeight,'+
         'marker:style.listStyleType,blur:style.backdropFilter,fill:style.backgroundColor,'+
         'cross:[c.offsetWidth,c.offsetHeight,getComputedStyle(c).opacity],inline:!!document.querySelector(".conversation-head~.notice")}})()');
       assert.ok(geometry.right>=10&&geometry.right<=28&&geometry.bottom>=10&&geometry.bottom<=30&&
         Math.abs(geometry.width-320)<2&&geometry.height>=42&&geometry.height<=56&&!geometry.inline,JSON.stringify(geometry));
       assert.equal(geometry.marker,'none');
       assert.match(geometry.blur,/blur\(14px\)/);
       assert.equal(geometry.fill,theme==='light'?'rgba(255, 255, 255, 0.54)':'rgba(43, 45, 50, 0.65)');
       assert.deepEqual(geometry.cross,[21,21,'1']);
       if(s.capture){
         const image=await bounded(wc.capturePage(undefined,{stayHidden:true,stayAwake:true}),'capturing '+theme+' toast');
         writeFileSync(smokeFile+'.'+theme+'.png',image.toPNG());
       }
       if(theme==='light'){
         const close=await ev('(()=>{const b='+toast+'.querySelector("button[aria-label=Close]"),r=b.getBoundingClientRect(),'+
           'x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);return {x,y,hit:b.contains(document.elementFromPoint(x,y))}})()');
         assert.ok(close.hit,'The toast close button is covered');
         const {x,y}=close;
         wc.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,x,y});
         wc.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,x,y});
         wc.sendInputEvent({type:'mouseMove',x:400,y:160});
       }
       report.step=theme+' toast dismissal';
       await wait('!'+toast);
     }
     delete report.step;report.passed=true;
     writeFileSync(smokeFile,JSON.stringify(report));app.quit();return;
   }
   if(s.kind==='chat-switch'){
     const buttons=s.titles.map(title=>'.project-group .session-row[title='+JSON.stringify(title)+']');
     const idle='document.querySelector(".conversation-panel")?.getAttribute("aria-busy")==="false"';
     const selected=(index)=>'document.querySelector('+JSON.stringify(buttons[index])+')?.getAttribute("aria-current")==="page"';
     await ev('window.chatSwitchErrors=[];new MutationObserver(()=>{const error=document.querySelector(".notice.error");if(error)window.chatSwitchErrors.push(error.textContent)}).observe(document.body,{childList:true,subtree:true,characterData:true});true');
     const confirmChat=async index=>{
       await wait(idle+'&&'+selected(index));
       const errors=await ev('window.chatSwitchErrors');
       assert.deepEqual(errors,[]);
       if(index===0)assert.ok(await ev('Boolean(document.querySelector(".chat-delivery"))'));
     };
     const open=async index=>{
       await click(buttons[index]+':enabled');
       await confirmChat(index);
     };
     await open(0);
     for(let i=0;i<10;i++)await open(0);
     for(let i=0;i<12;i++)await open(i%2===0?1:0);
     // Dispatch both requests before React commits the loading state.
     await ev('(()=>{for(const selector of '+JSON.stringify([buttons[1],buttons[0]])+'){const button=document.querySelector(selector);if(!button||button.disabled)throw Error("Chat switch disabled");button.click()}return true})()');
     await confirmChat(0);
     assert.equal(report.dialogs,0);
     report.chatSwitch={reopens:10,switches:12,burstClicks:2,reloaded:s.reopen};
     report.passed=true;
     writeFileSync(smokeFile,JSON.stringify(report));app.quit();return;
   }
   await click('.project-group nav button:enabled');
   if(s.kind==='browser-restart'){
    const frame=await previewFrame();
    assert.equal(await ev('document.querySelector(".project-browser [role=tab]").textContent'),row().name);
    assert.equal(await frame.executeJavaScript('typeof window.rivyttDesktop'),'undefined');
    if(s.reopen)assert.equal(await frame.executeJavaScript('document.querySelector("#task-list").innerText.includes("Browser restart probe")'),true);
    else{
      assert.equal(await frame.executeJavaScript("(()=>{document.querySelector('#task-input').value='Browser restart probe';document.querySelector('#task-save').click();return document.querySelector('#task-list').innerText.includes('Browser restart probe')})()"),true);
      const separator='document.querySelector(\'[aria-label="Resize browser"]\')';
      const width=await ev('document.querySelector("#project-browser").getBoundingClientRect().width');
      await ev(separator+'.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowLeft",bubbles:true}));true');
      await wait('document.querySelector("#project-browser").getBoundingClientRect().width>'+width);
      const grip=await ev('(()=>{const r='+separator+'.getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)}})()');
      const beforeDrag=await ev('document.querySelector("#project-browser").getBoundingClientRect().width');
      wc.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,...grip});
      wc.sendInputEvent({type:'mouseMove',x:grip.x-45,y:grip.y,modifiers:['leftButtonDown']});
      wc.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,x:grip.x-45,y:grip.y});
      await wait('document.querySelector("#project-browser").getBoundingClientRect().width>'+beforeDrag);
      await click('button[aria-label="Expand browser"]');
      await wait('document.querySelector(".project-browser-split").dataset.expanded==="true"');
      await click('button[aria-label="Split view"]');
      await wait('document.querySelector(".project-browser-split").dataset.expanded==="false"');
      await click('button[aria-label="Collapse browser"]');
      await wait('document.querySelector("#project-browser").hidden');
      await click('button[aria-label="Show browser"]');
      await wait('!document.querySelector("#project-browser").hidden');
      assert.equal((await previewFrame()).url,frame.url);
      const trigger='button[aria-label="Details"]';
      const menu='.flyout-overlay[aria-label="Details"]';
      for(const [theme,key] of [['light','End'],['dark','Home']]){
        await ev('document.documentElement.dataset.theme='+JSON.stringify(theme)+';'+separator+
          '.dispatchEvent(new KeyboardEvent("keydown",{key:'+JSON.stringify(key)+',bubbles:true}));true');
        await delay(100);
        await click(trigger);
        await wait('document.querySelector('+JSON.stringify(menu)+')');
        await delay(150);
        const fit=await ev('(()=>{const t=document.querySelector('+JSON.stringify(trigger)+'),'+
          'm=document.querySelector('+JSON.stringify(menu)+'),r=t.getBoundingClientRect(),p=m.getBoundingClientRect(),'+
          'h=t.closest(".conversation-head").getBoundingClientRect(),text=t.querySelector("span").getBoundingClientRect(),'+
          'icon=t.querySelector("svg").getBoundingClientRect();return {width:r.width,'+
          'fits:text.left>=r.left&&icon.right<=r.right&&icon.left>=text.right&&r.right<=h.right-8,'+
          'aligned:Math.abs(r.right-p.right)<=1&&p.top>=r.bottom&&p.bottom<=innerHeight,rows:m.querySelectorAll("button").length}})()');
        assert.ok(fit.fits&&fit.aligned&&fit.width>60&&fit.rows>=8,JSON.stringify({theme,...fit}));
        await wc.sendInputEvent({type:'keyDown',keyCode:'Escape'});
        await wait('!document.querySelector('+JSON.stringify(menu)+')&&document.activeElement.matches('+JSON.stringify(trigger)+')');
      }
      await click(trigger);
      const option='[...document.querySelectorAll(\'.flyout-overlay[aria-label="Details"] button\')].find(item=>item.textContent.trim()==="Checks")';
      await wait('Boolean('+option+')');
      const hit=await ev('(()=>{const b='+option+',r=b.getBoundingClientRect(),x=Math.floor(r.left+r.width/2),y=Math.floor(r.top+r.height/2);return {x,y,reachable:b.contains(document.elementFromPoint(x,y))}})()');
      assert.equal(hit.reachable,true,'Details option is clipped or covered');
      wc.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,x:hit.x,y:hit.y});
      wc.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,x:hit.x,y:hit.y});
      await wait('!document.querySelector("#main-panel-Checks").hidden');
      await click('#main-tab-Chat');
      await previewFrame();
      await click('button[aria-label="New tab"]');
      await wait('!document.querySelector(".chat-app-preview")');
      await ev('document.querySelector(".project-browser-empty button").click();true');
      const reopened=await previewFrame();
      assert.equal(await reopened.executeJavaScript('document.querySelector("#task-list").innerText.includes("Browser restart probe")'),true);
      assert.doesNotMatch(await ev('document.querySelector(".project-browser").innerText'),/Saved project/);
      assert.match(await ev('document.querySelector(".chat-delivery").innerText'),/Verified:.*syntax/);
      if(s.webURL){
        await click('button[aria-label="New tab"]');
        await ev('document.querySelector(\'[aria-label="Project URL"]\').focus();true');
        await wc.insertText(s.webURL);
        await wait('document.querySelector(\'[aria-label="Project URL"]\').value==='+JSON.stringify(s.webURL));
        await click('button[aria-label="Go to address"]');
        await wait('document.querySelector(".project-browser [role=tab][aria-selected=true]")?.textContent==="First page"');
        const native=window.contentView.children.find(child=>child.webContents?.getURL()===s.webURL);
        assert.ok(native);
        assert.equal(await native.webContents.executeJavaScript('typeof window.rivyttDesktop'),'undefined');
        await native.webContents.executeJavaScript('document.querySelector("a").click()',true).catch(()=>{});
        await wait('document.querySelector(".project-browser [role=tab][aria-selected=true]")?.textContent==="Second page"');
        assert.equal(native.webContents.navigationHistory.canGoBack(),true);
        await click('.project-browser-toolbar button[aria-label=Back]:enabled');
        await wait('document.querySelector(".project-browser [role=tab][aria-selected=true]")?.textContent==="First page"');
        await click('.project-browser-toolbar button[aria-label=Forward]:enabled');
        await wait('document.querySelector(".project-browser [role=tab][aria-selected=true]")?.textContent==="Second page"');
        await click('button[aria-label="Collapse browser pane"]');
        await wait('document.querySelector("#project-browser").hidden');
        assert.match(native.webContents.getURL(),/\/two$/);
        await click('button[aria-label="Show browser"]');
        await wait('!document.querySelector("#project-browser").hidden');
        assert.match(native.webContents.getURL(),/\/two$/);
        await ev('document.documentElement.dataset.theme="light";true');
        await click('.project-browser-tabs [data-active=true] button[aria-label="Close tab"]');
        await previewFrame();
        assert.equal(await ev('document.querySelectorAll(".project-browser [role=tab]").length'),2);
      }
    }
    assert.equal(report.dialogs,0);
    report.passed=true;
    writeFileSync(smokeFile,JSON.stringify(report));app.exit();return;
   }
   if(s.kind==='streaming'){
    const timings=()=>ev('JSON.parse(localStorage.getItem("rivytt-ui-timing")||"[]")');
    report.samples=[];
    for(const provider of [s.provider]){
      await click('#account:enabled');
      await click('button[aria-label="Select '+provider+'"]:enabled');
      await click('#account[aria-expanded="true"]');
      await wait('!document.querySelector("#account-picker-panel")');
      if(provider==='Antigravity'&&!s.live)await wait('document.querySelector("#account")?.innerText.includes("Gemini Hydrogen")');
      for(let i=0;i<(s.samples||1);i++){
        const previous=row().turn?.id;
        await compose(s.prompt||'Discuss fictional café menu ideas.');
        await click('.send-button:enabled');
        let sawPartial=false,request;
        const end=Date.now()+160000;
        while(Date.now()<end){
          request=row().turn;
          if(request?.id!==previous&&request?.status==='error')throw Error(request.stage);
          if(request?.id!==previous&&request?.status==='complete')break;
          if(await ev('Boolean(document.querySelector(".working-note")?.textContent.includes("Receiving response")&&document.querySelector(".message.assistant"))'))sawPartial=true;
          await delay(15);
        }
        assert.equal(request?.status,'complete');
        assert.notEqual(request?.id,previous);
        const reply=row().messages.at(-1);
        assert.match(reply.text,s.live?/STREAM_END/:provider==='Antigravity'?/STREAM_END/:/First answer|Second related answer/);
        await wait('document.querySelector(".conversation-panel").getAttribute("aria-busy")==="false"');
        await wait('JSON.parse(localStorage.getItem("rivytt-ui-timing")||"[]").some(r=>r.requestId==='+JSON.stringify(request.id)+'&&r.stage==="response-frame")');
        const measured=(await timings()).filter(item=>item.requestId===request.id);
        const stages=Object.fromEntries(measured.map(item=>[item.stage,Math.round(item.ms)]));
        if(!s.live){
          assert.ok(sawPartial&&reply.delivery.partial&&stages['partial-painted']<stages['response-frame'],JSON.stringify(stages));
          assert.ok(Number.isFinite(stages['first-delta-to-paint'])&&Number.isFinite(stages['acknowledgement-painted']),JSON.stringify(stages));
        }
        const backend=JSON.parse(require('node:fs').readFileSync(require('node:path').join(require('node:path').dirname(smokeFile),'smoke-user-data','operation-timing.json'),'utf8')).find(item=>item.traceId===request.id);
        const dispatch=backend?.stages.find(item=>item.stage==='provider-start');
        report.samples.push({provider,sawPartial,connection:reply.delivery.connection,stages,
          requestId:request.id,dispatchMs:dispatch&&measured[0]?.submittedAt?Math.round(backend.at-backend.totalMs+dispatch.ms-measured[0].submittedAt):undefined});
      }
    }
    if(!s.live){
      const p95=name=>{
        const spans=report.samples.map(sample=>sample.stages[name]).sort((a,b)=>a-b);
        return spans[Math.ceil(spans.length*0.95)-1];
      };
      report.p95={acknowledgement:p95('acknowledgement-painted'),firstDeltaToPaint:p95('first-delta-to-paint')};
      assert.ok(report.p95.acknowledgement<100&&report.p95.firstDeltaToPaint<100,JSON.stringify(report.p95));
      await compose('Discuss another fictional menu.');
      await click('.send-button:enabled');
      await wait('document.querySelector(".working-note")?.textContent.includes("Receiving response")');
      if((s.samples||1)>4){
        await ev('(()=>{const node=document.querySelector(".message-scroll");node.scrollTop=0;node.dispatchEvent(new Event("scroll"));})()');
        await compose('Unsent follow-up');
        await delay(100);
        assert.equal(await ev('document.querySelector(".message-scroll").scrollTop'),0);
        assert.equal(await ev('document.querySelector("#composer").value'),'Unsent follow-up');
      }
      await click('button[aria-label="Stop response"]:enabled');
      await wait('document.querySelector(".reply-state")?.textContent.includes("Interrupted")');
      assert.equal(row().turn.status,'interrupted');
      assert.equal(row().messages.at(-1).status,'interrupted');
      if((s.samples||1)>4)assert.equal(await ev('document.querySelector("#composer").value'),'Unsent follow-up');
      report.stop=true;
    }
    if(!s.live&&s.provider==='Antigravity'){
      const root=require('node:path').dirname(smokeFile);
      assert.equal(Number(require('node:fs').readFileSync(require('node:path').join(root,'requests.txt.models'),'utf8')),1);
      assert.equal(Number(require('node:fs').readFileSync(require('node:path').join(root,'requests.txt'),'utf8')),(s.samples||1)+1);
    }
    report.passed=true;writeFileSync(smokeFile,JSON.stringify(report));app.exit();return;
   }
   if(s.kind==='queue-handoff'){
    const {readFileSync,readdirSync,existsSync}=require('node:fs'),{join,dirname}=require('node:path');
    const log=join(dirname(smokeFile),'calls.jsonl');
    const calls=()=>existsSync(log)?readFileSync(log,'utf8').trim().split('\n').map(line=>JSON.parse(line)):[];
    const command=data=>ev('window.rivyttDesktop.workspace('+JSON.stringify({version:1,id:s.id,...data})+')');
    const choose=async provider=>{
      await click('#account:enabled');
      await click('button[aria-label="Select '+provider+'"]:enabled');
      await click('#account[aria-expanded="true"]');
      await wait('!document.querySelector("#account-picker-panel")');
    };
    const send=async(text,queued=false)=>{
      await compose(text);
      const selector='.send-button[aria-label="'+(queued?'Queue':'Send')+' message"]:enabled';
      if(queued){
        const button='document.querySelector('+JSON.stringify(selector)+')';
        await wait(button);
        await ev('(()=>{const button='+button+';button.click();button.click();})()');
      }else await click(selector);
      await wait('document.querySelector("#composer").value===""');
    };
    const waiting='document.querySelector(".queue-progress [role=status]")?.innerText';
    report.stage=s.stage;
    if(s.stage==='queue'){
      await command({action:'permissions-set',mode:'full'});
      await choose('Antigravity');
      await send('Discuss an offline recipe organizer with ingredient search and favorites.');
      await wait('document.querySelector('+JSON.stringify('button[aria-label="Stop response"]:enabled')+')');
      for(let i=0;i<100&&calls().length===0;i++)await delay(50);
      assert.equal(calls().length,1);
      await send('Keep version one simple. Save recipes across reload, use neutral colors, and do not create files yet.',true);
      for(const provider of ['Codex','Antigravity','Codex'])await choose(provider);
      await send('Build it.',true);
      await command({action:'queue-submit',profile:'revoked',text:'Discuss another recipe layout.',
        requestId:require('node:crypto').randomUUID(),revision:row().queueRevision});
      await wait(waiting+'?.includes("3 · Queued")');
      assert.deepEqual(row().queue.map(item=>item.target.profile),['google','codex','revoked']);
      assert.equal(calls().length,1);
      assert.deepEqual(readdirSync(row().project),[]);
      window.setSize(780,720);
      for(const theme of ['light','dark']){
        await ev('document.documentElement.dataset.theme='+JSON.stringify(theme));
        await wait('document.documentElement.scrollWidth<=innerWidth');
        await ev('document.querySelector(".queue-progress button").focus()');
        await click('.queue-progress button');
        await wait('document.activeElement===document.querySelector("dialog[open] textarea")');
        await wait('document.querySelector("dialog[open]")?.innerText.includes("Fixture ChatGPT · Queued")');
        await click('dialog[open] button[aria-label="Close dialog"]');
        await wait('document.activeElement===document.querySelector(".queue-progress button")');
      }
      writeFileSync(log+'.release','release');
      await wait(waiting+'?.includes("Needs approval")');
      assert.equal(calls().length,2);
      assert.equal(row().messages.filter(message=>message.role==='assistant'&&message.status==='complete').length,2);
    }else if(s.stage==='resume'){
      await wait(waiting+'?.includes("Needs approval")');
      assert.equal(calls().length,2);
      assert.equal(row().queue[0].target.profile,'codex');
      await click('[aria-label="Permission"] summary');
      await wait('document.querySelector("[aria-label=Permission]")?.innerText.includes("use neutral colors")');
      await click('[aria-label="Permission"] .primary');
      const frame=await previewFrame();
      assert.equal(await frame.executeJavaScript('document.querySelector("h1").textContent'),'Recipes');
      await wait(waiting+'?.includes("Needs review")');
      assert.deepEqual(calls().map(call=>call.provider),['antigravity','antigravity','codex']);
      await click('.queue-progress button');
      await wait('document.querySelector("dialog[open]")?.innerText.includes("Account changed")');
      await click('dialog[open] button[aria-label="Move to composer"]:enabled');
      await wait('document.activeElement===document.querySelector("#composer") && document.querySelector("#composer").value==="Discuss another recipe layout."');
    }else{
      assert.equal(calls().length,3);
      await wait('document.body.innerText.includes("Added recipe entry, ingredient search and persistent favorites.")');
      assert.equal(row().messages.filter(message=>message.role==='user'&&message.text==='Build it.').length,1);
      assert.equal(row().delivery.state,'complete');
      assert.match(readFileSync(join(row().project,'index.html'),'utf8'),/<h1>Recipes<\/h1>/);
      assert.equal(row().queue.length,0);
    }
    assert.equal(report.dialogs,0);
    report.calls=calls().length;report.passed=true;
    writeFileSync(smokeFile,JSON.stringify(report));app.exit();return;
   }
   if(s.kind==='handoff'){
    const {readFileSync,readdirSync,unlinkSync,existsSync}=require('node:fs'),{join,dirname}=require('node:path');
    const log=join(require('node:path').dirname(smokeFile),'calls.jsonl');
    const meter=join(dirname(smokeFile),'meter');
    const calls=()=>s.live?(existsSync(meter)?readdirSync(meter).sort().map(file=>JSON.parse(readFileSync(join(meter,file),'utf8'))):[]):
      readFileSync(log,'utf8').trim().split('\n').map(line=>JSON.parse(line));
    const recipeText='document.querySelector("#recipes")?.innerText.includes("Lemon pasta")';
    if(s.reopen){
      const preview=await previewFrame();
      assert.equal(await preview.executeJavaScript(recipeText),true);
      assert.equal(conversations.rows.length,1);
      assert.equal(row().delivery.state,'complete');
      report.handoff={reopened:true,calls:calls().length};report.passed=true;
      writeFileSync(smokeFile,JSON.stringify(report));app.exit();return;
    }
    report.timings=[];
    let submitted;
    async function measure(from){
      const turn=row().turn?.id;
      await wait('JSON.parse(localStorage.getItem("rivytt-ui-timing")||"[]").some(item=>item.requestId==='+JSON.stringify(turn)+'&&item.stage==="response-frame")');
      const timings=await ev('JSON.parse(localStorage.getItem("rivytt-ui-timing")||"[]").filter(item=>item.requestId==='+JSON.stringify(turn)+')');
      const message=row().messages.findLast(message=>message.handoff);
      report.timings.push({phase:from,elapsedMs:Date.now()-submitted,bytes:message?.handoff?.bytes??0,output:row().turn?.output,
        ui:Object.fromEntries(timings.map(item=>[item.stage,Math.round(item.ms)]))});
    }
    const choose=async provider=>{
      await click('#account:enabled');
      await click('button[aria-label="Select '+provider+'"]:enabled');
      await click('#account[aria-expanded="true"]');
      await wait('!document.querySelector("#account-picker-panel")');
    };
    const send=async text=>{await compose(text);submitted=Date.now();await click('.send-button:enabled');};
    await ev('window.rivyttDesktop.workspace('+JSON.stringify({action:'permissions-set',version:1,id:s.id,mode:'full'})+')');
    const [source,target]=s.providers;
    report.step='Discuss requirements';
    await choose(source);
    for(const prompt of ['Discuss an offline recipe organizer with ingredient search and favorites.',
      'Keep version one simple. Save recipes across reload, use neutral colors, and do not create files yet.'+
      (s.live?' For the eventual implementation, use the heading Recipes, a form with the required input #recipe and its submit button, and show recipes in #recipes. Keep it readable and dependency-free.':'')]){
      await send(prompt);
      await wait('document.querySelector("#composer").value===""&&document.querySelector(".conversation-panel").getAttribute("aria-busy")==="false"');
      if(s.live)await measure('discussion');
    }
    assert.deepEqual(readdirSync(row().project),[]);
    assert.equal(calls().length,2);
    if(s.rollback){
      await choose(target);
      await send('Build it.');
      await wait('document.body.innerText.includes("Project handoff is disabled.")');
      assert.equal(await ev('!!document.querySelector(\'[aria-label="Permission"]\')'),false);
      assert.equal(calls().length,2);
      assert.deepEqual(readdirSync(row().project),[]);
      assert.equal(row().messages.filter(message=>message.role==='user').length,2);
      report.handoff={source,target,calls:2,deniedCalls:0,disabled:true};report.passed=true;
      writeFileSync(smokeFile,JSON.stringify(report));app.exit();return;
    }
    report.step='Cancel provider disclosure';
    await choose(target);
    await send('Build it.');
    await click('[aria-label="Permission"] summary');
    await wait('document.querySelector("[aria-label=Permission]")?.innerText.includes("ingredient search and favorites")');
    await click('[aria-label="Permission"] button:last-child');
    await wait('!document.querySelector("[aria-label=Permission]")&&document.querySelector(".conversation-panel").getAttribute("aria-busy")==="false"');
    assert.equal(calls().length,2);
    assert.deepEqual(readdirSync(row().project),[]);
    report.step='Reject stale folder consent';
    await send('Build it.');
    await wait('document.querySelector("[aria-label=Permission]")');
    const changed=join(row().project,'changed.txt');
    writeFileSync(changed,'Synthetic edit while consent is open');
    try{
      await click('[aria-label="Permission"] .primary');
      await wait('document.body.innerText.includes("The project changed after handoff approval.")');
      assert.equal(calls().length,2);
    }finally{unlinkSync(changed);}
    report.step='Build recipe app';
    await send('Build it.');
    await click('[aria-label="Permission"] .primary');
    const first=await previewFrame();
    assert.equal(await first.executeJavaScript('document.querySelector("h1").textContent'),'Recipes');
    assert.equal(await first.executeJavaScript('(()=>{document.querySelector("#recipe").value="Lemon pasta";document.querySelector("form button").click();return document.querySelector("#recipes").innerText.includes("Lemon pasta")})()'),true);
    assert.equal(row().delivery.state,'complete');
    if(s.live)await measure('build');
    assert.equal(calls().length,3);
    if(source===target){
      assert.equal(conversations.rows.length,1);
      assert.equal(row().messages.filter(message=>message.role==='user').length,3);
      assert.equal(report.dialogs,0);
      report.handoff={source,target,calls:3,deniedCalls:0};report.passed=true;
      writeFileSync(smokeFile,JSON.stringify(report));app.exit();return;
    }
    report.step='Switch back and edit the same folder';
    const firstDelivery=row().delivery.id,firstUrl=first.url;
    await choose(source);
    await send('Rename the Recipes heading to My Recipes. Keep existing recipes.');
    await click('[aria-label="Permission"] .primary');
    await wait('document.querySelector(".chat-delivery")?.dataset.deliveryId!=='+JSON.stringify(firstDelivery)+
      ' && document.querySelector(".chat-delivery")?.dataset.deliveryState==="complete"');
    assert.match(readFileSync(join(row().project,'index.html'),'utf8'),/<h1>My Recipes<\/h1>/);
    await wait('document.querySelector(".chat-app-preview")?.src && document.querySelector(".chat-app-preview").src!=='+JSON.stringify(firstUrl));
    const updated=await previewFrame();
    assert.equal(await updated.executeJavaScript('document.querySelector("h1").textContent'),'My Recipes');
    assert.equal(await updated.executeJavaScript('document.querySelector("#recipes").innerText.includes("Lemon pasta")'),true);
    if(s.live)await measure('follow-up');
    assert.equal(conversations.rows.length,1);
    assert.equal(row().completedRuns.length,1);
    assert.equal(row().messages.filter(message=>message.role==='user').length,4);
    assert.deepEqual(calls().map(call=>call.provider),[source,source,target,source].map(label=>label==='Codex'?'codex':'antigravity'));
    report.step='Read handoff receipt';
    await click('button[aria-label="Details"]');
    await click('button[aria-label="Latest handoff"]');
    await wait('document.querySelector("section[aria-label=\\"Latest handoff\\"]")?.innerText.includes("earlier user messages")');
    await click('section[aria-label="Latest handoff"] summary');
    await wait('document.querySelector("section[aria-label=\\"Latest handoff\\"]")?.innerText.includes("use neutral colors")');
    assert.equal(report.dialogs,0);
    report.handoff={source,target,calls:4,deniedCalls:0};report.passed=true;
    writeFileSync(smokeFile,JSON.stringify(report));app.exit();return;
   }
   if(s.kind==='followup'){
    const {readFileSync}=require('node:fs'),{join}=require('node:path');
    const original=readFileSync(join(row().project,'index.html'),'utf8');
    const command=data=>ev('window.rivyttDesktop.workspace('+JSON.stringify({version:1,id:s.id,...data})+')');
    await command({action:'permissions-set',mode:'full'});
    await wait('document.querySelector("#account")?.innerText.includes("Gemini Hydrogen") && document.querySelector("#account")?.innerText.includes("Medium")');
    const submit=async text=>{await compose(text);await click('.send-button:enabled');};
    for(const [i,text] of ['Check what this folder has and explain how it works.','How does it keep them after closing?'].entries()){
      await submit(text);
      await wait('document.querySelectorAll(".message.assistant").length==='+String(i+1)+' && document.querySelector(".message.assistant:last-of-type")?.innerText.includes("keeps tasks")');
    }
    await submit('the current todolist is in light mode make a button at the top right which can make it switch between dark and light mode and keep the dark mode colors to be black grey and around that only dont introduce dark blue and all those sorts of colors please');
    const before=require('electron').BrowserWindow.getAllWindows().length;
    const preview=await previewFrame();
    await wait('document.querySelectorAll(".message.assistant .message-markdown strong")[0]?.textContent==="Theme"');
    assert.equal(row().delivery.state,'complete');
    assert.equal(row().delivery.starter,false);
    assert.equal(row().messages.filter(message=>message.role==='user').length,3);
    assert.notEqual(readFileSync(join(row().project,'index.html'),'utf8'),original);
    assert.match(readFileSync(join(row().project,'index.html'),'utf8'),/id="theme-toggle"/);
    const flipped=await preview.executeJavaScript("(()=>{const b=document.getElementById('theme-toggle');b.click();return [document.documentElement.dataset.theme,getComputedStyle(document.documentElement).backgroundColor,localStorage.theme]})()");
    assert.deepEqual(flipped,['dark','rgb(18, 18, 18)','dark']);
    assert.equal(await preview.executeJavaScript('typeof window.rivyttDesktop'),'undefined');
    assert.equal(require('electron').BrowserWindow.getAllWindows().length,before);
    assert.doesNotMatch(await ev('document.querySelector(".chat-delivery").innerText'),/Apply to folder|View checks|View changes/);
    assert.equal(await ev('document.querySelector(".main-tabs").getClientRects().length'),0);
    const savedRun=row().run.runId;
    const firstDelivery=row().delivery.id;
    const firstUrl=preview.url;
    assert.equal(await preview.executeJavaScript("(localStorage.browserRegression='kept')"),'kept');
    await ev('window.browserTab=document.querySelector(".project-browser [role=tab]");true');
    await submit('Rename the Tasks heading to My tasks. Keep the theme toggle and verify the app.');
    await wait('document.querySelector(".chat-delivery")?.dataset.deliveryId!=='+JSON.stringify(firstDelivery)+
      ' && document.querySelector(".chat-delivery")?.dataset.deliveryState==="complete"');
    const replies='[...document.querySelectorAll(".message.assistant .message-markdown strong")].map(node=>node.textContent).slice(-2)';
    assert.deepEqual(await ev(replies),['Theme','My tasks']);
    assert.doesNotMatch(await ev('document.querySelector(".chat-delivery").innerText'),/Saved to your project|Verified:/);
    await wait('document.querySelector(".chat-app-preview")?.src && document.querySelector(".chat-app-preview").src!=='+JSON.stringify(firstUrl));
    const updated=await previewFrame();
    assert.equal(await ev('window.browserTab===document.querySelector(".project-browser [role=tab]")'),true);
    assert.equal(await updated.executeJavaScript('localStorage.browserRegression'),'kept');
    assert.equal(await updated.executeJavaScript('document.querySelector("h1").textContent'),'My tasks');
    assert.notEqual(row().run.runId,savedRun);
    assert.equal(row().completedRuns.at(-1).run.runId,savedRun);
    assert.match(readFileSync(join(row().project,'index.html'),'utf8'),/<h1>My tasks<\/h1>/);
    await click('button[aria-label="Details"]');
    await wait('document.querySelector(".flyout-options[aria-label=Details]")?.innerText.includes("Checks")&&document.querySelector(".flyout-options[aria-label=Details]")?.innerText.includes("Workspace")');
    wc.reload();
    await click('.project-group nav button:enabled');
    const reopened=await previewFrame();
    assert.equal(await reopened.executeJavaScript('Boolean(document.getElementById("theme-toggle"))'),true);
    assert.deepEqual(await ev(replies),['Theme','My tasks']);
    assert.equal(report.dialogs,0);
    assert.equal(readFileSync(join(require('node:path').dirname(smokeFile),'google-count.txt'),'utf8'),'4');
    report.passed=true;
    writeFileSync(smokeFile,JSON.stringify(report));app.exit();return;
   }

   async function send(goal,kind){
    const start=Date.now(),revision=row().revision;
    if(s.quietChat)await ev('window.fixtureComposer=document.querySelector("#composer");true');
    await compose(goal);
    if(kind==='todo'){
      assert.equal(await ev('document.querySelector("#mode, .auto-goal, .task-options-controls")'),null);
      assert.equal(row().messages.filter(m=>m.role==='user').length,0);
    }
    await click('.send-button:enabled');
    while((row().revision===revision||row().delivery?.state==='running')&&row().turn?.status!=='error'&&Date.now()-start<(s.live?410000:155000))await delay(100);
    await wait('document.querySelector(".chat-app-preview")?.src.startsWith("rivytt-preview:")&&'+
      'document.querySelector("#composer").value===""');
    assert.equal(row().delivery.state,'complete',row().delivery.stage);
    assert.equal(row().draft.appContract.kind?.type||row().draft.appContract.kind,kind);
    if(s.quietChat){
      assert.ok(await ev('window.fixtureComposer===document.querySelector("#composer")&&document.querySelector(".app").dataset.composerCentered==="false"'));
      const frame=await previewFrame();
      assert.equal(await ev('document.querySelectorAll(".chat-delivery .actions button").length'),0);
      if(kind==='todo'){
        const fs=require('node:fs'),join=require('node:path').join;
        const screenshot=join(row().draft.directory,'delivery-preview-1100.png');
        const first=fs.readFileSync(screenshot);
        fs.renameSync(screenshot,join(row().draft.directory,'preview-1100.png'));
        const regenerated=await ev('window.rivyttDesktop.workspace('+JSON.stringify({action:'delivery-preview',id:s.id,deliveryId:row().delivery.id})+')');
        assert.ok(regenerated?.startsWith('data:image/png;base64,'));
        assert.deepEqual(fs.readFileSync(screenshot),first);
        const before=require('electron').BrowserWindow.getAllWindows().length;
        const inside=code=>bounded(frame.executeJavaScript(code),'interacting with app in chat');
        assert.equal(await inside('typeof window.rivyttDesktop'),'undefined');
        assert.equal(await inside('(()=>{try{return Boolean(parent.document);}catch(error){return error.name;}})()'),'SecurityError');
        assert.equal(await inside('fetch("http://127.0.0.1:9/").then(()=>false,()=>true)'),true);
        assert.equal(await inside('document.querySelector("#task-count").textContent'),'0 remaining');
        assert.equal(await inside(`(()=>{
          const field=document.querySelector('#task-input');
          field.value='Try inside Rivytt';
          document.querySelector('#task-save').click();
          document.querySelector('[data-toggle]').click();
          document.querySelector('#filter-completed').click();
          return document.querySelector('#task-list').innerText.includes('Try inside Rivytt')&&
            document.querySelector('#task-count').textContent==='0 remaining';
        })()`),true);
        assert.equal(require('electron').BrowserWindow.getAllWindows().length,before);
        await ev('localStorage.setItem("preview-storage-sentinel","kept");true');
        await click('button[aria-label="Collapse browser pane"]');
        await wait('document.querySelector("#project-browser").hidden');
        await wait('document.querySelector(".chat-delivery-preview")?.naturalHeight>0&&document.querySelector(".chat-delivery-preview").naturalHeight<500');
        assert.equal(await ev('localStorage.getItem("preview-storage-sentinel")'),'kept');
        report.interactive={added:true,completed:true,filtered:true,childWindows:0,isolated:true};
      }
      assert.equal(await ev('document.querySelectorAll("#main-panel-Chat article.message.system, #main-panel-Chat .message-meta, #main-panel-Chat .message-avatar, #main-panel-Chat [aria-label=Permission]").length'),0);
      assert.ok(await ev('document.querySelector("#main-panel-Chat").getClientRects().length>0&&document.querySelector("#workspace-inspector").inert'));
      assert.equal(await ev('[...document.querySelectorAll("#main-panel-Chat button")].filter(b=>["Start work","Finish automatically","Allow once"].includes(b.textContent.trim())).length'),0);
      assert.equal(conversations.public(row()).hasRun,true);
      const file=require('node:path').join(row().project,'index.html');
      assert.ok(require('node:fs').existsSync(file),'Verified app was not saved');
      if(kind==='ledger-csv')assert.match(require('node:fs').readFileSync(file,'utf8'),/id="export"/);
      if(kind==='ledger'){
        await delay(200);
        const screenshot=await bounded(wc.capturePage(undefined,{stayHidden:true,stayAwake:true}),'capturing verified chat');
        writeFileSync(smokeFile+'.verified-chat.png',screenshot.toPNG());
      }
      report.chat={routineApprovals:0,remainedInChat:true,inlinePreview:true,sameComposer:true};
    }
    if(s.live)assert.equal(row().turn.provider,s.live);
    if(!s.live&&kind==='tip'){
      await wait('[...document.querySelectorAll(".message.assistant")].some(node=>node.innerText.includes("Open the local app to try the finished controls."))');
    }
    const {attempts,corrected,revision:hash}=row().draft.appContract;report[kind]={attempts,corrected,hash};
    await click('button[aria-label="Details"]');
    await click('.flyout-options[aria-label=Details] button[aria-label="Open app in a window"]');
    const windows=require('electron').BrowserWindow;
    let preview;
    for(let i=0;i<100&&!preview;i++){
      await delay(100);
      preview=windows.getAllWindows().find(w=>w.webContents.getURL().startsWith('rivytt-preview:')&&!w.webContents.isLoading());
    }
    assert.ok(preview,'Missing verified preview');
    const control=kind==='behavior'?'!!document.querySelector("button")':'!!document.getElementById('+JSON.stringify(kind==='todo'?'task-input':kind==='tip'?'calculate':kind==='ledger'?'save':'export')+')';
    assert.equal(await bounded(preview.webContents.executeJavaScriptInIsolatedWorld(999,[{code:control}]),'checking preview'),true);
    preview.destroy();
    if(kind==='behavior')assert.match(report.behavior.corrected,/expected result missing/);
    if(!s.live&&kind==='ledger')assert.match(report.ledger.corrected,/combined filters/);
   }
   if(s.outcome){
    await compose(s.goal);
    await click('.send-button:enabled');
    if(s.outcome==='stop'){
      await wait('document.querySelector(".stop-turn:enabled")');
      await click('.stop-turn:enabled');
    }
    const state=s.outcome==='stop'?'interrupted':'error';
    const end=Date.now()+20000;
    while(row().turn?.status!==state&&Date.now()<end)await delay(80);
    assert.equal(row().turn?.status,state);
    assert.deepEqual(require('node:fs').readdirSync(row().project),[]);
    assert.equal(await ev('!!document.querySelector("[aria-label=Delivery], [aria-label=Permission]")'),false);
    assert.equal(row().messages.filter(message=>message.role==='user').length,1);
    report.outcome=state;
    report.passed=true;
    writeFileSync(smokeFile,JSON.stringify(report));app.exit();return;
   }
   if(s.repair){
    await compose(s.goal);await click('.send-button:enabled');
    await click('[aria-label="Permission"] .primary');
    await wait('document.querySelector("[aria-label=Delivery]")?.innerText.includes("View changes")');
    assert.equal(row().delivery.state,'complete');
    report.repair=row().delivery.commit;
    if(s.repair==='subset'){
     const selector='[aria-label=Delivery] details.local-editor';
     await click(selector+' > summary');
     await click(selector+' input[type=checkbox]:nth-of-type(1)');
     await click(selector+' button:enabled');
     await wait('document.body.innerText.includes("Selected changes ·")||document.querySelector("[aria-label=Delivery] [role=alert]")');
     assert.equal(await ev('document.querySelector("[aria-label=Delivery] [role=alert]")?.innerText||""'),'');
     await wait('document.querySelector("[aria-label=Delivery]")?.innerText.includes("Apply to folder")');
     const next=conversations.rows.find(r=>r.id!==s.id&&r.draft?.localSelection);
     assert.ok(next?.delivery?.commit&&next.delivery.commit!==report.repair);
     assert.deepEqual(next.draft.localSelection.writePaths,['cost.cjs']);
     await click('#main-tab-Changes');
     const fs=require('node:fs'),cost=require('node:path').join(next.project,'cost.cjs'),original=fs.readFileSync(cost,'utf8');
     fs.writeFileSync(cost,'module.exports=n=>n*11;');
     await click('#main-panel-Changes button[aria-label="Apply verified changes"]:enabled');
     await wait('document.querySelector(".notice[role=alert]")?.innerText.includes("Folder changed")');
     assert.equal(fs.readFileSync(cost,'utf8'),'module.exports=n=>n*11;');
     fs.writeFileSync(cost,original);
     await click('#main-panel-Changes button[aria-label="Apply verified changes"]:enabled');
     await wait('document.querySelector("#main-panel-Changes")?.innerText.includes("Applied to project")');
     assert.equal(require('node:fs').readFileSync(require('node:path').join(next.project,'label.cjs'),'utf8'),"module.exports='ticket';");
     assert.equal(require('node:fs').readFileSync(require('node:path').join(next.project,'cost.cjs'),'utf8'),'module.exports=n=>n*3;');
     await click('#main-panel-Changes button[aria-label="Restore backup"]:enabled');
     await wait('document.querySelector("#main-panel-Changes")?.innerText.includes("Original files restored")');
     assert.equal(fs.readFileSync(cost,'utf8'),original);
     report.subset=next.delivery.commit;
    }
   }else await send(s.goal,s.kind);
   if(s.kind==='ledger'){await send('Add an Export CSV button for the currently filtered expenses. Include date, category, and amount. Keep all existing data and behavior. Verify that the export respects the active filters.','ledger-csv');assert.equal(row().messages.filter(m=>m.role==='user').length,2);}
   report.passed=true;
 }catch(error){
   report.error=error.message;
   if(s.kind!=='notice-toast')report.state=row().turn?.stage;
   if(s.kind==='chat-switch')report.detail=await ev('window.chatSwitchErrors').catch(e=>e.message);
   else if(!s.live)report.detail=await ev('document.body.innerText.slice(-800)').catch(e=>e.message);
 }
 writeFileSync(smokeFile,JSON.stringify(report));app.exit();
};
