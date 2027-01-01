const {createHash,randomUUID}=require('node:crypto');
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
 return async(row,input,fix)=>{
   const {op,expected}=input;
   const id=row.id;
   if(!row.project||row.importedScheduler)throw Error('Choose a local project.');
   const current=sessions.get(id);
   if(op==='browser'){
     if(!current?.live||!current.ready||!current.bundle||current.copy?.authorized&&!current.copy.authorized())
       throw Error('Start or reconnect this project’s private server in Workspace.');
     return services.inlinePreview.open(current.bundle,undefined,current.api);
   }
   if(op==='revoke'){if(current?.live)await current.stop();return;}
   if(pending.has(id)&&op!=='status')throw Error('Preview operation in progress.');
   const view=()=>{
     const session=sessions.get(id);
     return {instance:session?.instance,planned:session?.copy?.planned,revision:session?.revision,kind:session?.copy?.kind,saved:row.privateCopy?.revision,
       paths:session?.copy?.base.map(f=>f.path),ready:!!session,live:!!session?.live,serving:session?.ready??!!session,
       logs:[...(session?.logs||[]),...(session?.output?[session.output]:[])],target:session?.target,repair:session?.repair};
   };
   if(op==='frame'){
     if(!current?.ready&&current?.live||!current?.window||current.window.isDestroyed())return null;
     const {window}=current,before=current.digest;
     pending.add(id);
     try{
       const valid=()=>sessions.get(id)===current&&!window.isDestroyed()&&current.digest===before&&
         (!current.copy?.authorized||current.copy.authorized());
       for(let attempt=0;attempt<3&&valid();attempt++){
         try{
           const image=await window.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true});
           if(!valid())return null;
           if(!image.isEmpty()){
             const png=image.resize({width:560}).toPNG();
             return png.length<=438000?{png:'data:image/png;base64,'+png.toString('base64'),revision:current.revision||before}:null;
           }
         }catch(error){
           if(!valid())return null;
           if(!/display surface|capture|viz/i.test(error.message))throw error;
         }
         if(attempt<2)await new Promise(resolve=>setTimeout(resolve,140));
       }
       return null;
     }finally{pending.delete(id);}
   }
   if(op==='status')return view();
   if(op==='discard'){
     if(current)throw Error('Stop the preview before discarding the private copy.');
     const prior=row.privateCopy;
     pending.add(id);
     try{
       if(prior&&await services.confirm('Discard saved private edits?', 'Revision '+prior.revision.slice(0,12)+'. Owner files are unchanged.')&&row.privateCopy===prior){
         delete row.privateCopy;services.conversations.save();
       }
       return view();
     }finally{pending.delete(id);}
   }
   if(['tree','save','worker','checkpoint'].includes(op)){
     if(!current?.live)throw Error('Reconnect to a live private workspace.');
     pending.add(id);
     try{
       if(op==='tree'){
         const tree=await current.tree();
         return {...tree,base:current.copy.base};
       }
       return await require('./dev-copy.cjs').editCopy(row,services,current,input,()=>sessions.get(id)===current);
     }finally{pending.delete(id);}
   }
   if(op==='restart'||op==='renew'){
     if(!['stack','next'].includes(current?.copy?.kind)||op==='restart'&&current.copy.kind!=='stack')throw Error('Start a supported private workspace first.');
     pending.add(id);
     try{
       if(op==='renew'){
         current.copy.check();
         if(!await services.confirm('Renew this private lease once?', 'Keep this isolated workspace for up to ten more minutes.'))return view();
         current.copy.check();
         await current.renew();
       }else{await current.restart();current.log('Restarting Express and keeping private SQLite data.');}
       return view();
     }finally{pending.delete(id);}
   }
   if(op==='clear'){if(current)current.target=undefined;captures.delete(id);return view();}
   if(op==='stack-fix'){
     if(!current?.live||current.copy?.kind!=='stack'||!fix)throw Error('Start the private expense workspace first.');
     pending.add(id);
     try{
       const proposal=await fix(current,()=>sessions.get(id)===current);
       if(!proposal)return false;
       current.repair=proposal;
       return proposal;
     }finally{pending.delete(id);}
   }
   if(op==='repair-apply'||op==='repair-discard'){
     const proposal=current?.repair;
     if(!proposal||input.revision!==proposal.id)throw Error('Review the current repair before proceeding.');
     if(op==='repair-discard'){delete current.repair;services.onChange?.(row.id);return view();}
     pending.add(id);
     try{
       await require('./dev-copy.cjs').editCopy(row,services,current,{op:'save',path:proposal.path,text:proposal.after,revision:proposal.base},
         ()=>sessions.get(id)===current&&current.repair===proposal);
       delete current.repair;
       services.onChange?.(row.id);
       return view();
     }finally{pending.delete(id);}
   }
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
     if(['live','vite','vite-hot','stack','next'].includes(op)){
       if(current||sessions.size>=2)throw Error('Stop an existing preview first.');
       const {prepareCopy,prepareStackCopy}=require('./dev-copy.cjs');
       const copy=['stack','next'].includes(op)?await prepareStackCopy(row,services,op):await prepareCopy(row,services,op==='live'?'node':op);
       if(!copy)return view();
       const {files}=copy;
       let entry;
       entry=await require('./live-preview.cjs').startLive(services,row,files,(png,target)=>{
         if(!entry||sessions.get(id)!==entry)return;
         entry.target=target;if(png)captures.set(id,png);else captures.delete(id);services.onChange?.(id);
       },()=>{captures.delete(id);services.onChange?.(id);},copy);
       entry.instance=randomUUID();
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
       entry.target=target;if(png)captures.set(id,png);else captures.delete(id);services.onChange?.(id);
     },line=>entry.log(line));
     entry.window=window;sessions.set(id,entry);entry.log('Ready · 3 private assets');
     window.once('closed',()=>{if(sessions.get(id)===entry){sessions.delete(id);captures.delete(id);services.onChange?.(id);}});
     return view();
   }finally{pending.delete(id);}
 };
}
module.exports={development,replay};
