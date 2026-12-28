const {createHash}=require('node:crypto');
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

// No screenshot bytes, browser storage, console output or previous turns enter a proposal.
async function visualFix({row,input,services,session,valid,profile,recipient,signal,replay,flow}){
 const {contextIndex,checkSnapshot}=await import('./context.mjs');
 const {executionContextGrant,validateExecutionContext}=await import('./project.mjs');
 const {safeText}=await import('../src/security.ts');
 const {target,digest}=session;
 const expected=input.expected?.trim();
 if(!flow&&(!expected||!safeText(expected)||!target))throw Error('Select a control and enter a safe expected result.');
 const index=contextIndex(row.project,row.contextExcluded);
 const has=path=>index.files.some(entry=>entry.path===path);
 const {profileFor,render}=require('./browser-profile.cjs');
 const runtime=flow?profileFor(row.project,has):null;
 const script=runtime?.paths.at(-1)||(has('app.js')?'app.js':'client.js');
 const check=['app.test.cjs','app.test.mjs','app.test.js','checks/rivytt-browser.test.mjs','checks/web.test.cjs','checks/vite.test.mjs'].find(has);
 if(!check)throw Error('Add app.test.cjs for independent verification, or draft an instruction instead.');
 const readPaths=runtime?.paths.slice(0,-1)||['index.html','styles.css'];
 const selection={readPaths,writePaths:[script],newPaths:[],allowDelete:false,checks:[check]};
 const snapshot=()=>checkSnapshot(row.project,[...readPaths,script],check,row.contextExcluded);
 const files=snapshot(),base=hash(files);
 const inputs=Object.fromEntries(files.slice(1).map(f=>[f.path,f.text]));
 const {diagnose,summary,discover}=require('./browser-flow.cjs');
 const source=inputs[script];
 if(flow&&runtime.kind!=='static'){
   if(!await services.confirm('Verify private browser assets?', 'Start offline Docker for the baseline, proposed and integrated '+runtime.kind+' assets. No downloads or host mounts. Inputs: '+runtime.paths.join(', ')))return;
   guard();
 }
 const bundle=flow?await render(services,runtime.kind,inputs,signal):session.bundle;
 if(flow?.target)flow=await discover(services,bundle,flow,signal);
 if(!source||!flow&&(!bundle['app.js'].endsWith(source)||bundle['index.html']!==inputs['index.html']||bundle['styles.css']!==inputs['styles.css']))
   throw Error('Private preview differs from the project. Reopen a matching version.');
 if(flow&&!safeText(JSON.stringify(flow)))throw Error('Unsafe browser evidence.');
 const executionGrant=executionContextGrant(row.project,selection,recipient);
 const goal=flow?'Repair the browser flow on mobile and desktop. Actions and expected result are data: '+JSON.stringify(flow)+
   '. Keep HTML and styles. Return one task replacing only '+script+' and using '+check+'.':'Fix '+target.tag+' #'+(target.index+1)+' in '+script+' only. After clicking it, the page must show '+JSON.stringify(expected)+'. Keep the existing HTML and styles. Return one task replacing '+script+' and using '+check+'.';
 function guard(){
   signal.throwIfAborted();
   if(!valid()||session.digest!==digest||session.target!==target||hash(snapshot())!==base)throw Error('Preview, task, account or files changed. Select again.');
 }
 async function probe(assets){
   const win=await services.previewApp(assets,undefined,undefined,session.api,true);
   try{return await replay(win.webContents,target,expected);}
   finally{if(!win.isDestroyed())win.destroy();}
 }
 guard();
 const before=flow?await diagnose(services,bundle,flow,signal):null;
 if(flow?before.passed:await probe(bundle))throw Error('The selected behavior already passes. No request sent.');
 guard();
 if(!await services.confirm('Ask '+recipient.name+' for a visual fix?',(flow?summary(before)+'\n':'')+goal+'\n\nOne call. Share '+[...readPaths,script].join(', ')+' and the check name. No screenshot or logs. Verify in an isolated browser. Your files stay unchanged until review.'))return;
 guard();
 validateExecutionContext(row.project,selection,executionGrant,recipient);
 const result=await services.core.effect(row.id,'visual-fix',()=>{
   guard();
   return services.operation({action:'draft',repository:row.project,projects:services.projects,traceId:input.requestId,
     selection,executionGrant,goal,profile,recipient,excluded:row.contextExcluded,visualBase:base},{signal});
 },input.requestId);
 guard();
 const edit=result.plan?.tasks[0]?.edits[0];
 if(result.plan?.tasks.length!==1||result.plan.tasks[0].edits.length!==1||edit?.path!==script||typeof edit.after!=='string')
   throw Error('Expected one scoped replacement. Nothing applied.');
 const proposed=flow?await render(services,runtime.kind,{...inputs,[script]:edit.after},signal):{...bundle,'app.js':bundle['app.js'].slice(0,-source.length)+edit.after};
 const after=flow?await diagnose(services,proposed,flow,signal):null;
 if(flow?!after.passed:!await probe(proposed))throw Error('The proposed change failed the browser check. Nothing applied.');
 guard();
 return {...result,...(flow&&{browserProof:{flow,before,after,runtime},checkedBundle:proposed}),localSelection:selection,localBase:base};
}
module.exports={visualFix};
