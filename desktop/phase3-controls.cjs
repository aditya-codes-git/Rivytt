const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {writeFileSync}=require('node:fs');
const {setTimeout:delay}=require('node:timers/promises');

module.exports=async({window,ev,wait,call,dialog,goal,task,conversations,report,save,smokeFile,axePath})=>{
 const wc=window.webContents;
 const shot=async name=>writeFileSync(smokeFile+'.'+name+'.png',(await wc.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());
 const key=()=>{
   wc.sendInputEvent({type:'keyDown',keyCode:'Space'});
   wc.sendInputEvent({type:'char',keyCode:' '});
   wc.sendInputEvent({type:'keyUp',keyCode:'Space'});
 };
 window.setSize(1500,920);
 await delay(400);
 report.frames={};
 for(const theme of ['dark','light']){
   await ev('document.documentElement.dataset.theme='+JSON.stringify(theme)+';true');
   const frames=await ev(`(async()=>{
     const controls=['project-sidebar','workspace-inspector'].map(id=>document.querySelector('[aria-controls="'+id+'"]'));
     const composer=document.querySelector('#composer');
     composer.focus();
     for(let n=0;n<96;n++){
       const button=controls[Math.floor(n/2)%2],before=button.getAttribute('aria-expanded');
       button.click();await new Promise(requestAnimationFrame);
       if(before===button.getAttribute('aria-expanded')||composer!==document.querySelector('#composer')||
          !composer.getClientRects().length||getComputedStyle(document.querySelector('.app')).opacity!=='1'||
          document.activeElement!==composer)return n;
     }
     return 96;
   })()`);
   report.frames[theme]=frames;save();
   assert.equal(frames,96);
 }
 report.zoom=[];
 for(const factor of [1,1.25,1.5,1.75,2]){
   wc.setZoomFactor(factor);await delay(350);
   const fits=await ev(`(()=>{const box=document.querySelector('#composer').getBoundingClientRect();
     return box.width>100&&box.left>=0&&box.right<=innerWidth+1&&box.bottom<=innerHeight+1&&document.documentElement.scrollWidth<=innerWidth+1;})()`);
   if(!fits)await shot('overflow');
   assert.ok(fits);
   report.zoom.push(factor);save();
 }
 wc.setZoomFactor(1);
 await delay(400);
 assert.ok(await ev('matchMedia("(prefers-reduced-motion: reduce)").matches'));
 const focus='document.querySelector("[aria-controls=project-sidebar]")';
 const before=await ev(focus+'.getAttribute("aria-expanded")');
 await ev(focus+'.focus();true');
 key();await wait(focus+'.getAttribute("aria-expanded")!=='+JSON.stringify(before));
 key();await wait(focus+'.getAttribute("aria-expanded")==='+JSON.stringify(before));
 report.keyboard=true;save();
 let expected=6;
 const row=()=>conversations.get(task.id);
 dialog.showMessageBox=async(_window,{message,detail,cancelId})=>{
   if(message!=='Approve private assignments once?'||!detail?.startsWith(task.path+'\n')||
      !detail.includes(expected+' initial requests')||report.reserved+expected>11)return {response:cancelId};
   report.reserved+=expected;save();return {response:0};
 };
 const turnId=randomUUID();
 const pending=call({action:'goal-submit',text:goal,requestId:turnId});
 for(let n=0;n<400&&!row().turn?.steerable;n++)await delay(50);
 assert.ok(row().turn?.steerable);
 const steer=text=>call({action:'steer',turnId,requestId:randomUUID(),text});
 const workerSummary='[...document.querySelectorAll("summary")].find(x=>x.textContent==="Manage workers")';
 await wait(workerSummary);
 wc.setZoomFactor(2);
 await ev('('+workerSummary+').focus();true');key();
 const stop='[...document.querySelectorAll("button")].find(el=>el.getAttribute("aria-label")==="Stop stock/count.cjs")';
 await wait('('+stop+')&&('+stop+').getClientRects().length');
 await ev('('+stop+').focus();true');
 const visible=await ev('(()=>{const button='+stop+';const box=button.getBoundingClientRect(),composer=document.querySelector("#composer").getBoundingClientRect();return document.activeElement===button&&box.top>=0&&box.bottom<=innerHeight+1&&composer.top>=0&&composer.bottom<=innerHeight+1;})()');
 if(!visible)await shot('worker-overflow');
 report.workerControlsVisible=visible;save();
 assert.ok(visible,'Worker controls or composer are clipped at 200% zoom');
 key();
 wc.setZoomFactor(1);
 await steer('ingest/validate.cjs: Reject quantities over 1000.');
 await pending;
 const prior=row().leadCheckpoint;
 report.kept=prior.slots.filter(Boolean).length;
 save();
 assert.equal(report.kept,1);
 assert.ok(prior.goal.includes('Reject quantities over 1000.'));
 assert.equal(prior.parts[prior.slots.findIndex(Boolean)].path,'ingest/parse.cjs');
 await wait('[...document.querySelectorAll("button.mode-hint")].some(button=>button.textContent.startsWith("Resume goal"))');
 report.accessibility=[];
 await require('./phase3-accessibility.cjs')({window,ev,axePath,name:'Paused goal',
   labels:['Resume goal · 1/6 verified','Message Rivytt'],records:report.accessibility});
 await shot('paused');
 expected=5;
 await call({action:'goal-submit',text:prior.goal,pin:'one',requestId:randomUUID()});
 const [latest,previous]=await call({action:'goal-history'});
 report.steps=[previous,latest].map(item=>item.steps.map(step=>[step.n,step.outcome.status]));
 save();
 assert.equal(latest.state,'complete');
 assert.equal(latest.steps.length,5);
 assert.ok(latest.steps.every(step=>step.n!==2&&step.outcome.status==='verified'&&!step.outcome.overlapMs));
 assert.equal(row().draft.plan.tasks.length,6);
 await shot('resumed');
 report.runs[0].status='resumed';report.passed=true;
};
