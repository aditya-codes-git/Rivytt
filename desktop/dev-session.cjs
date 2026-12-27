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
 return async(row,{op,expected})=>{
   const id=row.id;
   if(!row.project||row.importedScheduler)throw Error('Choose a local project.');
   const current=sessions.get(id);
   if(pending.has(id))throw Error('Preview operation in progress.');
   const view=()=>({ready:!!sessions.get(id),logs:sessions.get(id)?.logs||[],target:sessions.get(id)?.target});
   if(op==='status')return view();
   if(op==='stop'){current?.window.destroy();return view();}
   if(op==='show'){current?.window.show();current?.window.focus();return view();}
   pending.add(id);
   try{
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
     const entry={digest,logs:[],log(line){this.logs=[...this.logs.slice(-11),line];}};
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
