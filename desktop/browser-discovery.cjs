// Runs only in a disposable, offline renderer. Return bounded control data, never page instructions.
function observe(){
 const visible=e=>e.checkVisibility({opacityProperty:true,visibilityProperty:true})&&e.getClientRects().length>0;
 const label=e=>(e.getAttribute('aria-label')||(e.localName!=='select'&&e.innerText)||e.id||e.labels?.[0]?.innerText||e.placeholder||'').trim();
 const controls=Array.from(document.querySelectorAll('button,input,textarea,select,a[href],[role=button]')).filter(visible);
 if(controls.length>16)return null;
 return {
   controls:controls.map(e=>({tag:e.localName,type:e.type,label:label(e).slice(0,80),
     options:e.localName==='select'?Array.from(e.options).filter(o=>o.value&&!o.disabled).slice(0,3).map(o=>o.text.slice(0,80)):undefined})),
   results:Array.from(document.querySelectorAll('output,[role=status]')).filter(visible).map(e=>e.innerText.trim().slice(0,80)).filter(Boolean).slice(0,2)
 };
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function discover(services,bundle,request,signal,interact){
 const win=await services.previewApp(bundle,undefined,undefined,undefined,true,{width:1280,height:800});
 const close=()=>{if(!win.isDestroyed())win.destroy();};
 signal?.addEventListener('abort',close,{once:true});
 const run=code=>win.webContents.executeJavaScriptInIsolatedWorld(101,[{code}]);
 const inspect=()=>run('('+observe.toString()+')()');
 const steps=[];
 function fail(){throw Error('Could not infer one safe browser flow. Specify the visible steps and expected result.');}
 const safe=value=>typeof value==='string'&&/^[\p{L}\p{N}][\p{L}\p{N} !’'_-]{0,59}$/u.test(value)&&
   !/\b(pass\w*|card|otp|pin|token|key|authorization|credential\w*|secret\w*|code|cvv|sign in|login)\b|\d{5,}/i.test(value);
 async function apply(step){
   signal?.throwIfAborted();
   if(!safe(step.label)||step.value&&!safe(step.value)||steps.length>=8)fail();
   if(await run('('+interact.toString()+')('+JSON.stringify(step)+')')!=='ok')fail();
   steps.push(step);
 }
 try{
   signal?.throwIfAborted();
   await delay(100);
   let state=await inspect();
   if(!state)fail();
   const matches=state.controls.filter(c=>c.label.toLowerCase()===request.target.toLowerCase());
   if(matches.length!==1)fail();
   const target=matches[0];
   if(target.tag==='a'||state.controls.length===1){
     await apply({action:'click',label:target.label});
     await delay(180);
     state=await inspect();
     if(!state)fail();
   }
   if(!steps.length||target.tag==='a'&&!state.results.length){
     const buttons=state.controls.filter(c=>c.tag==='button'||['button','submit'].includes(c.type));
     const button=steps.length?buttons.length===1&&buttons[0]:buttons.includes(target)&&target;
     if(!button)fail();
     for(const c of state.controls){
       if(c.tag==='select'){
         const value=c.options.at(-1);
         if(!value)fail();
         await apply({action:'select',label:c.label,value});
       }else if(['input','textarea'].includes(c.tag)&&!buttons.includes(c)){
         if(!['text','search','textarea','number'].includes(c.type))fail();
         await apply({action:'enter',label:c.label,value:c.type==='number'?'1':'Ada'});
       }
     }
     await apply({action:'click',label:button.label});
   }
   if(request.expected)return {steps,expected:request.expected};
   for(let i=0;i<12;i++){
     await delay(100);
     const results=(await inspect())?.results;
     if(results?.length===1&&safe(results[0])&&!/\b(error|fail(?:ed|ure)?|invalid|denied|unable|missing|not|required)\b/i.test(results[0]))return {steps,expected:results[0],inferred:true};
   }
   fail();
 }finally{signal?.removeEventListener('abort',close);close();}
}
module.exports={discover};
