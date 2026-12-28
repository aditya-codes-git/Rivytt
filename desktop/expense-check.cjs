// Frozen independent browser check for the local expense starter. All amounts are integer cents.
function exercise(){
 const find=s=>document.querySelector(s);
 const write=(selector,value)=>{
   const field=find(selector);
   field.value=value;
   field.dispatchEvent(new Event('input',{bubbles:true}));
 };
 return (async()=>{
   const filter=find('#minimum');
   if(!filter?.getClientRects().length||!filter.labels?.[0]?.innerText.match(/minimum amount/i))return {label:false,cases:[]};
   const items=[['Tea',99],['Lunch',100],['Train',101]];
   for(const [name,cents] of items){
     write('#name',name);write('#amount',(cents/100).toFixed(2));find('form').requestSubmit();
   }
   const cases=[];
   for(const min of [100,101,102,null]){
     write('#minimum',min===null?'':(min/100).toFixed(2));
     await new Promise(resolve=>setTimeout(resolve,90));
     const expected=items.filter(([,cents])=>cents>=min);
     const rows=Array.from(document.querySelectorAll('ul li'));
     const total=expected.reduce((sum,[,cents])=>sum+cents,0);
     const matches=rows.length===expected.length&&rows.every((li,i)=>li.getClientRects().length&&
       li.innerText.startsWith(expected[i][0]+' · '+(expected[i][1]/100).toFixed(2)));
     const passed=matches&&find('h2').getClientRects().length>0&&find('h2').innerText==='Total · '+(total/100).toFixed(2)&&!find('[role=alert]').innerText;
     cases.push({min,total,passed});
   }
   return {label:true,cases};
 })();
}
const {digest,diagnose,summary}=require('./browser-flow.cjs');
const runtime={kind:'expenses',paths:['ui.cjs','api.cjs']};
const flow={kind:'expenses'};
async function sources(row){
 const {previewRange}=await import('./context.mjs');
 return Object.fromEntries(runtime.paths.map(path=>[path,previewRange(row.project,{path,wholeFile:true},row.contextExcluded).text]));
}
async function probe(services,inputs,signal){
 const bundle=await require('./browser-profile.cjs').render(services,runtime.kind,inputs,signal);
 return diagnose(services,bundle,flow,signal);
}
async function baseline(row,services,signal){
 const files=await sources(row);
 return {files,proof:await probe(services,files,signal)};
}
async function verify(row,services,base,plan,signal){
 const files={...base?.files};
 for(const edit of plan.tasks.flatMap(task=>task.edits)){
   if(!runtime.paths.includes(edit.path)||edit.before!==(files[edit.path]??null)||typeof edit.after!=='string')
     throw Error('Browser candidate differs from the scoped modules.');
   files[edit.path]=edit.after;
 }
 if(runtime.paths.some(path=>!files[path]))throw Error('Both expense modules are required.');
 const checkedBundle=await require('./browser-profile.cjs').render(services,runtime.kind,files,signal);
 const after=await diagnose(services,checkedBundle,flow,signal);
 if(!after.passed)throw Error('Expense checks failed. '+summary(after));
 if(base&&digest(await sources(row))!==digest(base.files))throw Error('Project changed during expense verification.');
 return {browserProof:{before:base?.proof,after,flow,runtime},checkedBundle};
}
function report({before,after}){
 return ['**Expense checks**',before?'Before · '+summary(before):'New local starter', 'After · '+summary(after),
   'Minimum 1.00 includes 1.00 and 1.01 (total 2.01). At 1.01 the total is 1.01. At 1.02 it is zero. Clearing restores all three (3.00).',
   'Review the private changes before creating a run.'].join('\n\n');
}
module.exports={exercise,baseline,verify,report};
