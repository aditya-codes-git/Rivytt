// Trusted interaction contracts are selected from the request before generation.
// Only fixed failure codes can enter a repair prompt. Page text never leaves the preview.
const {createHash,randomUUID}=require('node:crypto');
const {tools}=require('./agent-steps.cjs');
const fingerprint=files=>createHash('sha256').update(JSON.stringify(Object.entries(files).sort(([a],[b])=>a.localeCompare(b)))).digest('hex');
function select(text){
 const building=/^(?:please )?(?:build|create|make|develop|implement)\b/i.test(text);
 if(building){
  const cases=require('./behavior.cjs').compileCases(text);
  if(cases.length)return {type:'behavior',cases};
 }
 if(/\bexpenses?\b/i.test(text)&&/\b(?:date|category|categories)\b/i.test(text)&&/\bfilters?\b/i.test(text))
   return /\bcsv\b/i.test(text)?'ledger-csv':'ledger';
 if(/\b(?:tip|gratuity) calculator\b/i.test(text))return 'tip';
 if(building&&/\b(?:to[ -]?do|task) list\b/i.test(text)&&
    [/\badd\b/i,/\bedit\b/i,/\b(?:delete|remove)\b/i,/\bcomplet\w*\b/i,/\bfilter\b/i,/\b(?:persist\w*|localstorage|reload)\b/i].every(pattern=>pattern.test(text)))return 'todo';
 if(building&&/\b(app|application|tool|calculator|counter|game|tracker|timer|quiz|interactive)\b/i.test(text))return 'interaction';
}
function instructions(kind){
 if(kind==='interaction')return 'Provide a primary, accessible button that visibly changes the main content. Mark it data-primary. Provide valid default inputs so the first action can be tested. Do not add test-only controls.';
 if(kind?.type==='behavior')return 'Follow these interaction checks. Match labels literally. Show expected output as a separate visible text node only after the last action. Use native labels and controls. Compute results from inputs. '+JSON.stringify(kind.cases);
 if(kind==='tip')return 'Tip calculator. Required DOM IDs bill, percent and people (number inputs), calculate button, share (per person including tip, plain decimal with two places), error (visible message on invalid input).';
 if(kind==='todo')return 'Use #task-input as the editable task title, #task-save to submit the add or edit form, #task-list for visible tasks (one direct child per task), #task-count for the remaining count, and buttons #filter-all, #filter-active and #filter-completed. Each task has accessible [data-edit], [data-remove] and [data-toggle] controls. Edit through the task form. Reject whitespace, trim titles, toggle completion both ways, and persist edits, completion and deletion in localStorage. Render user text as text. Keep the layout usable at a 390px width. IDs and attributes are on the real controls.';
 return 'Offline expense tracker. Use these DOM IDs: amount (positive decimal), category (text), date (date), save (add/update button), error (visible nonempty validation message), rows (only visible expenses, each child includes category, date, decimal amount and buttons with data-edit and data-remove attributes), empty (visible empty state), total (visible filtered sum, plain decimal with two places), filter (category text), from and to (inclusive dates). Filter immediately on input. Use type=button for all buttons. Show explicit errors in #error even on negative amounts. Do not use native alerts or browser validation popups. Display dates as YYYY-MM-DD. Each visible child of #rows must show the category, date and amount with two decimal places. The empty state must be outside #rows. Persist rows across reload. Edit through the same form. Remove immediately.'+
 (kind==='ledger-csv'?' Add #export button populating visible textarea#csv with filtered CSV, header date,category,amount and amounts with two decimals. Do not quote safe values. Use lowercase header, quote only when needed and guard spreadsheet formulas. Preserve all previous IDs, interactions and storage keys.':'');
}
// Runs in an isolated world. The page cannot replace these DOM prototypes.
function exercise(kind,phase,key,width){
 const el=id=>document.getElementById(id);
 const visible=e=>!!e&&e.checkVisibility({visibilityProperty:true,opacityProperty:true})&&e.getBoundingClientRect().width>0;
 const put=(id,v)=>{const e=el(id);if(!visible(e))throw Error();e.value=v;for(const t of ['input','change'])e.dispatchEvent(new Event(t,{bubbles:true}));};
 const click=e=>{if(!visible(e)||e.disabled)throw Error();e.click();};
 const text=id=>visible(el(id))?el(id).innerText.trim():'';
 const layout=()=>innerWidth===width&&document.documentElement.scrollWidth<=innerWidth+1;
 let stage='layout';
 try{
  if(!layout())return stage+' '+innerWidth+' '+document.documentElement.scrollWidth;
  if(kind==='todo'){
    const first='Read '+key,edited='Read again '+key,second='Walk '+key;
    const rows=()=>Array.from(el('task-list').children).filter(row=>visible(row)&&row.querySelector('[data-toggle]'));
    const has=(name,count)=>rows().length===count&&rows().some(row=>row.innerText.includes(name));
    const action=(name,control)=>click(rows().find(row=>row.innerText.includes(name)).querySelector('[data-'+control+']'));
    const save=value=>{put('task-input',value);click(el('task-save'));};
    const count=n=>new RegExp('\\b'+n+'\\b').test(text('task-count'));
    if(phase===0){
      stage='empty input';save('   ');if(rows().length||!count(0))return stage;
      stage='add tasks';save('  '+first+'  ');save(second);if(!has(first,2)||!has(second,2)||!count(2))return stage;
      stage='edit task';action(first,'edit');save(edited);if(!has(edited,2)||has(first,2))return stage;
      stage='complete task';action(edited,'toggle');return count(1)&&layout()?'ok':stage;
    }
    if(phase===2)return has(edited,1)&&count(1)&&layout()?'ok':'persistent deletion and reopened task';
    stage='reload persistence';if(!has(edited,2)||!has(second,2)||!count(1))return stage;
    stage='completed filter';click(el('filter-completed'));if(!has(edited,1))return stage;
    stage='active filter';click(el('filter-active'));if(!has(second,1))return stage;
    stage='reopen task';click(el('filter-all'));action(edited,'toggle');if(!count(2))return stage;
    stage='delete task';action(second,'remove');return has(edited,1)&&count(1)&&layout()?'ok':stage;
  }
  if(kind==='tip'){
    stage='invalid split';put('bill','80');put('percent','15');put('people','0');click(el('calculate'));
    if(!text('error'))return stage;
    stage='split including tip';put('people','4');click(el('calculate'));
    if(text('share')!=='23.00')return stage;
    put('bill','100');put('percent','20');put('people','3');click(el('calculate'));
    return text('share')==='40.00'&&layout()?'ok':stage;
  }
  const a='Food'+key,b='Trip'+key;
  const rows=()=>Array.from(el('rows').children).filter(visible);
  const match=(name,date)=>rows().find(e=>e.innerText.includes(name)&&e.innerText.includes(date));
  const sum=(n,total)=>rows().length===n&&text('total')===total&&layout();
  const enter=(amount,category,date)=>{put('amount',amount);put('category',category);put('date',date);click(el('save'));};
  const first='2026-04-01',last='2026-04-22';
  if(phase===0){
   stage='empty state';if(!sum(0,'0.00')||!text('empty'))return stage;
   stage='invalid amount';enter('-1',a,first);if(!sum(0,'0.00')||!text('error'))return stage;
   stage='add expenses';enter('3.20',a,first);enter('4.50',b,last);enter('11',a,last);
   if(!sum(3,'18.70')||!match(a,first)||!match(b,last)||!match(a,last))return stage;
   stage='edit expense';click(match(a,last).querySelector('[data-edit]'));put('amount','12.25');click(el('save'));
   return sum(3,'19.95')&&match(a,last)?.innerText.includes('12.25')?'ok':stage;
  }
  if(phase===2)return sum(0,'0.00')&&text('empty')?'ok':'persistent removal';
  stage='reload persistence';if(!sum(3,'19.95'))return stage;
  stage='inclusive end date';put('to',first);if(!sum(1,'3.20'))return stage;
  stage='combined filters';put('to',last);put('from',last);put('filter',a);
  if(!sum(1,'12.25')||!match(a,last))return stage;
  if(kind==='ledger-csv'){
    stage='filtered CSV';click(el('export'));
    if(!visible(el('csv'))||el('csv').value.trim().replaceAll('\r','')!=='date,category,amount\n'+last+','+a+',12.25')return stage;
  }
  stage='clear filters';put('filter','');put('from','');put('to','');if(!sum(3,'19.95'))return stage;
  stage='remove expenses';for(let i=0;i<3;i++)click(rows()[0].querySelector('[data-remove]'));
  return sum(0,'0.00')&&text('empty')?'ok':stage;
 }catch{return stage;}
}
function previewBundle(files){
 const bundle={...files};delete bundle['README.md'];
 return bundle;
}
function contentBounds(){
 const elements=[...document.body.children].filter(element=>!element.matches('script,style,template,noscript')&&
   element.checkVisibility({visibilityProperty:true,opacityProperty:true}));
 if([...document.body.childNodes].some(node=>node.nodeType===Node.TEXT_NODE&&node.textContent.trim()))return null;
 const boxes=elements.map(element=>element.getBoundingClientRect()).filter(rect=>rect.width>0&&rect.height>0);
 if(!boxes.length)return null;
 const padding=20;
 const x=Math.max(0,Math.floor(Math.min(...boxes.map(rect=>rect.left)))-padding);
 const y=Math.max(0,Math.floor(Math.min(...boxes.map(rect=>rect.top)))-padding);
 const right=Math.min(innerWidth,Math.ceil(Math.max(...boxes.map(rect=>rect.right)))+padding);
 const bottom=Math.min(innerHeight,Math.ceil(Math.max(...boxes.map(rect=>rect.bottom)))+padding);
 return right-x>=160&&bottom-y>=100?{x,y,width:right-x,height:bottom-y}:null;
}
async function captureClean(wc){
 // Font readiness can precede the first composited frame of a deferred script.
 const bounds=await wc.executeJavaScriptInIsolatedWorld(999,[{code:'document.fonts.ready.then(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))).then(() => ('+contentBounds.toString()+')())'}]);
 const image=await wc.capturePage(bounds||undefined,{stayHidden:true,stayAwake:true});
 if(image.isEmpty())throw Error('Missing browser screenshot.');
 return image.toPNG();
}
// Restart a failed local navigation once in an empty partition. Never retry
// a blocked action, page error, failed assertion, cancellation or model call.
async function withViewport(services,bundle,width,signal,run){
 for(let attempt=0;attempt<2;attempt++){
  signal?.throwIfAborted();
  let preview,unsafe=false,navigating=true;
  const close=()=>{if(preview&&!preview.isDestroyed())preview.destroy();};
  const log=level=>{if(['Browser error','Browser 3','Blocked request'].includes(level))unsafe=true;};
  try{
   preview=await services.previewApp(bundle,undefined,log,undefined,true,{width,height:800,emulate:true});
   navigating=false;
   signal?.throwIfAborted();
   signal?.addEventListener('abort',close,{once:true});
   const wc=preview.webContents,url=wc.getURL();
   const reload=async()=>{
    if(unsafe||url!==wc.getURL())throw Error('Preview navigation blocked.');
    navigating=true;
    await wc.loadURL(url);
    navigating=false;
   };
   const result=await run(wc,reload,()=>unsafe||url!==wc.getURL());
   signal?.throwIfAborted();
   return result;
  }catch(error){
   signal?.throwIfAborted();
   if(attempt||unsafe||!navigating||
      !/^ERR_FAILED \(-2\) loading 'rivytt-preview:\/\/[0-9a-f-]{36}\/index\.html'$/.test(error.message))throw error;
  }finally{signal?.removeEventListener('abort',close);close();}
 }
}
async function deliveryPreview(services,files){
 return withViewport(services,previewBundle(files),1100,undefined,async(wc,_reload,unsafe)=>{
  const png=await captureClean(wc);
  if(unsafe())throw Error('Preview navigation blocked.');
  return png;
 });
}
async function verify(services,files,kind,signal){
 const bundle=previewBundle(files);
 const screenshots=[];
 for(const width of [390,1100]){
  const result=await withViewport(services,bundle,width,signal,async(wc,reload,unsafe)=>{
   const png=await captureClean(wc);
   const key=randomUUID().slice(0,6);
   const generic=kind?.type==='behavior',interaction=kind==='interaction';
   for(let phase=0;phase<(generic?kind.cases.length:kind==='tip'||interaction?1:3);phase++){
    signal?.throwIfAborted();
    if(phase){
     if(generic)await wc.session.clearStorageData({storages:['localstorage','indexdb']});
     await reload();
    }
    const code='('+exercise.toString()+')(...'+JSON.stringify([kind,phase,key,width])+')';
    const status=interaction?await require('./behavior.cjs').exercisePrimary(wc,width,signal):generic?await require('./behavior.cjs').exerciseCase(wc,kind.cases[phase],width,signal):
      await wc.executeJavaScriptInIsolatedWorld(999,[{code}]);
    if(status!=='ok')return {failure:(generic?'Case '+(phase+1)+': ':'')+status+' at '+width+'px'};
    if(unsafe())return {failure:'browser error or blocked request at '+width+'px'};
   }
   return {width,png};
  });
  if(result.failure)return result;
  screenshots.push(result);
 }
 return {revision:fingerprint(files),screenshots};
}
async function qualify({services,kind,request,dispatch,signal,progress,previous}){
 const record=step=>services.core.goal({op:'app-step',task:request.taskId,id:request.traceId,step});
 const run=tools(record,signal);
 const baseline=previous;
 let failure;
 for(let attempt=1;attempt<=2;attempt++){
  progress(attempt===1?'Building app':'Repairing '+failure);
  const result=await run('provider',[kind,request.goal,failure,previous&&fingerprint(previous)],()=>dispatch({...request,contract:{kind,previous,failure}}));
  if(!result.plan)return result;
  const files={...baseline,...Object.fromEntries(result.plan.tasks[0].edits.map(e=>[e.path,e.after]))};
  progress('Testing interactions at 390 and 1100 px');
  const proof=await run('check',[kind,fingerprint(files)],()=>verify(services,files,kind,signal),v=>({failure:v.failure,revision:v.revision}));
  if(!proof.failure){
   const {writeFileSync}=require('node:fs'),{join}=require('node:path');
   for(const {width,png} of proof.screenshots)writeFileSync(join(result.directory,'delivery-preview-'+width+'.png'),png,{flag:'wx'});
   result.appContract={kind,revision:proof.revision,attempts:attempt,corrected:failure,...(baseline&&{baseline})};
   return result;
  }
  failure=proof.failure;previous=files;
 }
 throw Error('App check failed twice: '+failure+'. Original files unchanged.');
}
module.exports={select,instructions,verify,qualify,fingerprint,deliveryPreview};
