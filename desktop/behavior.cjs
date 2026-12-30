// Only parse literal steps from the owner's request, never from candidate code.
const {compile,interact}=require('./browser-flow.cjs');
const {setTimeout:delay}=require('node:timers/promises');
function compileCases(prompt){
 const marker=/(?:^|[.!?\n]\s*|\s+(?:check|test|verify):\s*)(?=(?:enter|select|click|tap)\s)/gim;
 const cases=[];
 for(const match of prompt.matchAll(marker)){
  const start=match.index+match[0].length;
  const raw=prompt.slice(start).split(/(?:[.!?]\s+|\n)/,1)[0].trim();
  if(!/\b(?:expect|should show|must show)\b/i.test(raw))continue;
  if(cases.length>=4)throw Error('Use up to four independent browser checks.');
  const parsed=compile(raw,true);
  if(!parsed?.steps)throw Error('End each browser check with a button action and an expected result.');
  cases.push(parsed);
 }
 return cases;
}
async function exerciseCase(wc,flow,width,signal){
 const run=code=>wc.executeJavaScriptInIsolatedWorld(999,[{code}]);
 const act=step=>run('('+interact.toString()+')('+JSON.stringify(step)+')');
 const expected=()=>act({action:'expect',value:flow.expected,exact:true});
 const layout=()=>run('innerWidth==='+width+'&&document.documentElement.scrollWidth<=innerWidth+1');
 for(const [i,step] of flow.steps.entries()){
  signal?.throwIfAborted();
  if(!await layout())return 'layout overflow';
  if(await expected())return 'premature result before step '+(i+1);
  let result;
  for(let j=0;j<10;j++){
   result=await act(step);
   if(result!=='missing')break;
   await delay(50,undefined,{signal});
  }
  if(result!=='ok')return 'step '+(i+1)+' '+result;
 }
 for(let i=0;i<24;i++){
  await delay(60,undefined,{signal});
  if(await expected()){
   await delay(120,undefined,{signal});
   if(!await layout())return 'layout overflow';
   if(await expected())return 'ok';
  }
 }
 return 'expected result missing';
}
// If no expected output was supplied, check responsiveness without claiming feature correctness.
function primary(width){
 const visible=e=>e.checkVisibility({opacityProperty:true,visibilityProperty:true})&&e.getClientRects().length;
 const allowed=e=>visible(e)&&!e.matches(':disabled,[aria-disabled=true],[download]')&&
   !/\b(delete|remove|clear|reset|sign in|password|token|pay|purchase|submit order|download)\b/i.test(e.innerText);
 const buttons=[...document.querySelectorAll('button,[role=button]')].filter(allowed);
 const selected=buttons.filter(b=>b.hasAttribute('data-primary'));
 const el=selected.length===1?selected[0]:buttons.length===1?buttons[0]:null;
 if(!el||el.closest('a')||!el.innerText.trim()&&!el.getAttribute('aria-label'))return 'missing primary action';
 const fits=()=>innerWidth===width&&document.documentElement.scrollWidth<=innerWidth+1;
 if(!fits())return 'layout overflow';
 el.scrollIntoView({block:'center',behavior:'instant'});
 const r=el.getBoundingClientRect();
 if(!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))return 'covered primary action';
 const snapshot=()=>document.body.innerText.trim().slice(0,16000);
 const before=snapshot();
 el.click();
 return new Promise(resolve=>{
   let samples=0;
   const check=()=>{
    const value=snapshot();
    if(!fits())return resolve('layout overflow');
    if(value&&value!==before&&!/\b(error|invalid|required|failed)\b/i.test(value.replace(before,'')))return resolve('ok');
    if(++samples>=12)return resolve('no visible result from primary action');
    setTimeout(check,100);
   };
   setTimeout(check,120);
 });
}
async function exercisePrimary(wc,width,signal){
 signal?.throwIfAborted();
 return wc.executeJavaScriptInIsolatedWorld(999,[{code:'('+primary.toString()+')('+width+')'}]);
}
module.exports={compileCases,exerciseCase,exercisePrimary};
