const {createHash}=require('node:crypto');
const paths=['index.html','styles.css','app.js'];
async function replay(contents,target,expected){
 if(!target||!['button','input','a','select'].includes(target.tag)||!Number.isInteger(target.index)||target.index<0||!expected?.trim())throw Error('Select a control and enter expected text.');
 const run=code=>contents.executeJavaScriptInIsolatedWorld(101,[{code}]);
 const matches='document.body.innerText.includes('+JSON.stringify(expected)+')';
 if(await run(matches))throw Error('Expected text already visible. Choose a new outcome.');
 if(!await run('(()=>{const e=document.querySelectorAll('+JSON.stringify(target.tag)+')['+target.index+'];if(!e||e.disabled)return false;e.click();return true})()'))throw Error('Selected control unavailable.');
 for(let i=0;i<20;i++){
   if(await run(matches))return true;
   await new Promise(resolve=>setTimeout(resolve,100));
 }
 return false;
}
function development(services,captures){
 const sessions=new Map(),pending=new Set();
 return async(row,{op,expected},fix)=>{
   const id=row.id;
   if(!row.project||row.importedScheduler)throw Error('Choose a local project.');
   const current=sessions.get(id);
   if(pending.has(id)&&op!=='status')throw Error('Preview operation in progress.');
   const view=()=>{
     const session=sessions.get(id);
     return {ready:!!session,live:!!session?.live,serving:session?.ready??!!session,
       logs:[...(session?.logs||[]),...(session?.output?[session.output]:[])],target:session?.target};
   };
   if(op==='status')return view();
   if(op==='clear'){if(current)current.target=undefined;captures.delete(id);return view();}
   if(op==='fix'){
     if(!current?.target||!fix||current.live&&!current.ready)throw Error('Select a control in a ready preview.');
     pending.add(id);
     try{return await fix(current,()=>sessions.get(id)===current);}finally{pending.delete(id);}
   }
   if(op==='stop'){
     if(current?.live)await current.stop();else current?.window.destroy();
     return view();
   }
   if(op==='show'){current?.window.show();current?.window.focus();return view();}
   if(!current&&new Set([...sessions.keys(),...pending]).size>=2)throw Error('Stop an existing preview first.');
   pending.add(id);
   try{
     if(op==='live'){
       if(current||sessions.size>=2)throw Error('Stop an existing preview first.');
       const {contextIndex,previewRange}=await import('./context.mjs');
       const revision=row.contextRevision,allowed=contextIndex(row.project,row.contextExcluded).files.map(f=>f.path);
       const paths=['server.cjs','index.html','styles.css','app.js','client.js','ui.cjs','api.cjs'].filter(p=>allowed.includes(p));
       if(!paths.includes('server.cjs'))throw Error('Add server.cjs listening on process.env.PORT, or start a static preview.');
       if(!await services.confirm('Run private Node server?', 'Copy into an isolated 10-minute Docker shell and run server.cjs:\n'+paths.join('\n')+'\nNo external network, mounts or credentials. Changes in the private terminal rebuild automatically. Closing the preview discards them.'))return view();
       if(revision!==row.contextRevision)throw Error('Context changed. Review again.');
       const files=paths.map(path=>{
         const {text}=previewRange(row.project,{path,wholeFile:true},row.contextExcluded);
         return {path,text};
       });
       let entry;
       entry=await require('./live-preview.cjs').startLive(services,row,files,(png,target)=>{
         if(!entry||sessions.get(id)!==entry)return;
         entry.target=target;captures.set(id,png);services.onChange?.(id);
       },()=>{captures.delete(id);services.onChange?.(id);});
       sessions.set(id,entry);
       entry.window.once('closed',()=>{sessions.delete(id);captures.delete(id);services.onChange?.(id);});
       return view();
     }
     if(current?.live){
       if(op!=='verify'||!current.ready)throw Error('Wait for the live server or stop it first.');
       const digest=current.digest;
       const passed=await replay(current.window.webContents,current.target,expected);
       await current.refresh();
       if(current!==sessions.get(id)||!current.ready||current.digest!==digest)throw Error('Server changed during verification.');
       current.log(passed?'Interaction passed':'Expected text missing');
       return {...view(),passed};
     }
     if(op==='start'&&!await services.confirm('Start private preview?', 'Serve index.html, styles.css and app.js from a private snapshot for 15 minutes. No external network. Right-click a control to capture locally.'))return view();
     const snapshot=async()=>{
       const bundle={};
       for(const path of paths){
         const value=await services.operation({action:'context-preview',repository:row.project,range:{path,wholeFile:true},excluded:row.contextExcluded});
         if(value.path!==path||typeof value.text!=='string')throw Error('Preview input unavailable.');
         bundle[path]=value.text;
       }
       return bundle;
     };
     const bundle=await snapshot(),digest=createHash('sha256').update(JSON.stringify(bundle)).digest('hex');
     if(op==='verify'){
       if(!current||current.digest!==digest)throw Error('Files changed. Restart preview and select the control again.');
       const passed=await replay(current.window.webContents,current.target,expected);
       if(current!==sessions.get(id)||JSON.stringify(await snapshot())!==JSON.stringify(bundle))throw Error('Preview changed during verification.');
       current.log(passed?'Interaction passed':'Expected text missing');
       return {...view(),passed};
     }
     if(op!=='start')throw Error('Unknown preview command.');
     if(!current&&sessions.size>=2)throw Error('Stop another preview first.');
     current?.window.destroy();
     const entry={digest,bundle,logs:[],log(line){this.logs=[...this.logs.slice(-11),line];}};
     const window=await services.previewApp(bundle,(png,target)=>{
       if(sessions.get(id)!==entry)return;
       entry.target=target;captures.set(id,png);services.onChange?.(id);
     },line=>entry.log(line));
     entry.window=window;sessions.set(id,entry);entry.log('Ready · 3 private assets');
     window.once('closed',()=>{if(sessions.get(id)===entry){sessions.delete(id);captures.delete(id);services.onChange?.(id);}});
     return view();
   }finally{pending.delete(id);}
 };
}
module.exports={development,replay};
