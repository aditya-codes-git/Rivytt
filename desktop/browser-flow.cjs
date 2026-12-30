const {createHash}=require('node:crypto');
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const sizes=[['Mobile',392,848],['Desktop',1280,800]];
const example='Try “Fix mobile checkout. Click Checkout, enter Ada in Name, click Pay, expect Order placed”.';
function compile(text,allowFieldStart=false){
 const raw=text.trim().replace(/\s+/g,' ');
 const short=raw.match(/^(?:please )?(?:fix|repair|correct) (?:the )?(?:broken )?(?:mobile |desktop )?([\w -]{1,40}?)(?: button| form)?(?: on mobile| on desktop)?(?:[.,:]? (?:it )?(?:should show|must show|expect) ([\w !'-]{1,60}))?[.!]?$/i);
 if(short&&(/\b(mobile|desktop|checkout|button|form)\b/i.test(raw)||short[2])&&!/\b(click|tap|enter|select|and|api|service|backend|ui)\b/i.test(raw)){
   if(/\b(password|passcode|otp|token|secret|card|cvv|login|pin|cookie|authorization)\b/i.test(raw))throw Error('Use non-credential controls only.');
   return {target:short[1],...(short[2]&&{expected:short[2]})};
 }
 if(!/\b(?:click|tap)(?:ing)?\b/i.test(raw)||!/\b(?:expect|should show|must show)\b/i.test(raw))return;
 if(raw.length>500||/\b(password|passcode|otp|token|secret|credit card|cvv|login|pin|cookie|authorization)\b/i.test(raw))throw Error('Use synthetic, non-credential fields only.');
 const match=raw.match(/^(?:(?:please )?(?:fix|repair|correct) [\w -]{1,60}[.:,] )?((?:click|tap)(?:ing)? .+?)(?:[,.;]?\s+)(?:expect|should show|must show) (.+?)\.?$/i);
 const parsed=match||(allowFieldStart&&raw.match(/^((?:enter|select) .+?)(?:[,.;]?\s+)(?:expect|should show|must show) (.+?)\.?$/i));
 if(!parsed)throw Error(example);
 function literal(value){
   const s=value.trim().replace(/^["“](.+)["”]$/,'$1');
   if(!/^[\p{L}\p{N}][\p{L}\p{N} _!'’-]{0,59}$/u.test(s))throw Error(example);
   return s;
 }
 const parts=parsed[1].split(/(?:\s*[,;.]|\s+and)?\s+then\s+|\s*[,;.]\s+|\s+and\s+(?=click|tap|enter|select)/i);
 if(parts.length>8)throw Error('Use up to eight browser steps.');
 const steps=parts.map(part=>{
   const click=part.match(/^(?:click|tap)(?:ing)? (?:the )?(.+)$/i);
   if(click)return {action:'click',label:literal(click[1])};
   const field=part.match(/^(enter|select) (.+?) (?:in|into|from) (.+)$/i);
   if(!field||/\d{5,}/.test(field[2]))throw Error(example);
   return {action:field[1].toLowerCase(),label:literal(field[3]),value:literal(field[2])};
 });
 if(steps.at(-1).action!=='click')throw Error(example);
 return {steps,expected:literal(parsed[2])};
}

// Serialized into an isolated world. Page content never supplies instructions or code.
function interact(step){
 const normalize=s=>(s||'').trim().replace(/\s+/g,' ').toLowerCase();
 const visible=e=>e.checkVisibility({opacityProperty:true,visibilityProperty:true})&&e.getClientRects().length>0;
 if(step.action==='expect'){
   const wanted=normalize(step.value);
   const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
   while(walker.nextNode()){
     const node=walker.currentNode;
     const value=normalize(node.textContent);
     if(!(step.exact?value===wanted:value.includes(wanted))||!visible(node.parentElement))continue;
     const range=document.createRange();range.selectNodeContents(node);
     if([...range.getClientRects()].some(r=>r.width>0&&r.height>0&&r.right>0&&r.left<innerWidth&&r.bottom>0&&r.top<innerHeight))return true;
   }
   return false;
 }
 const click=step.action==='click';
 const selector=click?'button,a[href],[role=button],input[type=submit],input[type=button]':step.action==='enter'?'input,textarea':'select';
 const hits=[...document.querySelectorAll(selector)].filter(e=>visible(e)&&
   [e.getAttribute('aria-label'),e.id,e.name,e.placeholder,...Array.from(e.labels||[],l=>l.innerText),
    click&&(e.localName==='input'?e.value:e.innerText)].some(v=>v&&normalize(v)===normalize(step.label)));
 if(!hits.length)return 'missing';
 if(hits.length!==1)return 'ambiguous';
 const el=hits[0];
 if(el.matches(':disabled,[aria-disabled=true]'))return 'disabled';
 el.scrollIntoView({block:'center',behavior:'instant'});
 const rect=el.getBoundingClientRect();
 if(!el.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)))return 'covered';
 if(click){
   const link=el.closest('a');
   if(el.closest('[download]')||link&&!/^#[\w-]+$/.test(link.getAttribute('href')))return 'blocked';
   el.click();
 }else{
   if(el.readOnly||el.autocomplete&&el.autocomplete!=='off'||step.action==='enter'&&!['text','textarea','number','search'].includes(el.type))return 'blocked';
   if(step.action==='select'){
     const choices=[...el.options].filter(o=>!o.disabled&&normalize(o.text)===normalize(step.value));
     if(choices.length!==1)return 'blocked';
     el.value=choices[0].value;
   }else{
     const prototype=el.localName==='textarea'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
     Object.getOwnPropertyDescriptor(prototype,'value').set.call(el,step.value);
   }
   if(!el.value)return 'blocked';
   for(const type of ['input','change'])el.dispatchEvent(new Event(type,{bubbles:true}));
 }
 return 'ok';
}

async function diagnose(services,bundle,flow,signal,api){
 const reports=[];
 for(const [name,width,height] of sizes){
   signal?.throwIfAborted();
   let errors=0,diagnostic;
   const win=await services.previewApp(bundle,undefined,(line,detail)=>{
     if(/^Browser (error|3)$/.test(line)){
       errors=Math.min(99,errors+1);
       diagnostic??=detail;
     }
   },api,true,{width,height});
   const close=()=>{if(!win.isDestroyed())win.destroy();};
   signal?.addEventListener('abort',close,{once:true});
   const wc=win.webContents;
   const run=code=>wc.executeJavaScriptInIsolatedWorld(101,[{code}]);
   const act=step=>run('('+interact.toString()+')('+JSON.stringify(step)+')');
   const expect=()=>act({action:'expect',value:flow.expected});
   try{
     signal?.throwIfAborted();
     const actual=await run('innerWidth');if(actual!==width)throw Error('Browser viewport unavailable '+actual+' vs '+width);
     if(flow.kind==='expenses'){
       const {exercise}=require('./expense-check.cjs');
       const {label,cases}=await run('('+exercise.toString()+')()');
       const passed=label&&cases.length===4&&cases.every(c=>c.passed)&&!errors;
       reports.push({name,width,passed,errors,diagnostic,cases,label});
       continue;
     }
     if(await expect())throw Error('Expected result already visible before the flow.');
     for(const [i,step] of flow.steps.entries()){
       let result;
       for(let j=0;j<15;j++){
         result=await act(step);
         if(result!=='missing')break;
         await new Promise(resolve=>setTimeout(resolve,60));
       }
       if(result!=='ok')throw Error(name+' step '+(i+1)+' unavailable ('+result+'). Check the visible label.');
       if(i<flow.steps.length-1&&await expect())throw Error('Expected outcome appeared before the final action.');
     }
     let visible=false;
     for(let j=0;j<24&&!visible;j++){
       await new Promise(resolve=>setTimeout(resolve,60));
       visible=await expect();
     }
     await new Promise(resolve=>setTimeout(resolve,120));
     const passed=visible&&await expect()&&errors===0;
     reports.push({name,width,passed,errors,diagnostic});
   }finally{signal?.removeEventListener('abort',close);close();}
 }
 return {assets:digest(bundle),reports,passed:reports.every(r=>r.passed)};
}
const summary=proof=>proof.reports.map(r=>r.name+' '+r.width+'px '+(r.passed?'passed':'failed')+' ('+r.errors+' console error'+(r.errors===1?'':'s')+(r.diagnostic?', '+r.diagnostic:'')+')').join(' · ');
async function verifyCommit(services,bundle,proof){
 if(digest(bundle)!==proof.after.assets)throw Error('Integrated browser files changed. Review the candidate again.');
 const result=await diagnose(services,bundle,proof.flow);
 if(!result.passed)throw Error('Browser verification failed. Publication blocked. '+summary(result));
}
const discover=(services,bundle,request,signal,api)=>require('./browser-discovery.cjs').discover(services,bundle,request,signal,interact,api);
module.exports={interact,compile,discover,diagnose,summary,digest,verifyCommit};
