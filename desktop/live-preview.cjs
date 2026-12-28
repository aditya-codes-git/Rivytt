const {createHash}=require('node:crypto');
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function startLive(services,row,files,attach,changed,copy){
 const task=row.id;
 let key,window,timer,running=false,closed=false,stopping;
 const command=(action,data={})=>services.core.execute({action,task,key,...data});
 const entry={live:true,logs:[],ready:false,stop,refresh,log(line){this.logs=[...this.logs.slice(-9),line];}};
 const api=(route,body)=>{
   if(closed||copy?.authorized&&!copy.authorized())throw Error('Private preview grant changed.');
   return command('term-dev-read',{route,body});
 };
 api.stack=['stack','next'].includes(copy?.kind);
 api.next=copy?.kind==='next';
 api.hot=copy?.kind==='vite-hot';
 entry.restart=()=>command('term-dev-restart');
 entry.renew=()=>command('term-renew');
 entry.api=api;
 entry.copy=copy;
 entry.tree=()=>command('term-dev-tree');
 entry.save=data=>command('term-dev-save',data);
 function stop(){
   if(stopping)return stopping;
   closed=true;clearTimeout(timer);
   stopping=Promise.resolve().then(async()=>{
     if(window&&!window.isDestroyed())window.destroy();
     if(key){
       const state=await command('term-status');
       if(state?.key===key)await command('term-stop');
     }
   });
   return stopping;
 }
 async function refresh(){
   if(closed||running)return;
   if(copy?.authorized&&!copy.authorized()){await stop();return;}
   running=true;
   try{
     const result=await command('term-dev-read');
     if(closed)return;
     if(entry.observed&&entry.observed!==result.revision){entry.target=undefined;changed();}
     entry.observed=result.revision;
     entry.revision=result.revision;entry.output=result.logs;entry.ready=!!result.bundle;
     if(!result.bundle)return;
     const digest=hash(result.bundle);
     const hot=api.hot&&result.hot?.sequence===(entry.hotSequence??0)+1&&result.hot;
     const changedPaths=window&&api.hot&&Object.keys(result.bundle).filter(path=>result.bundle[path]!==entry.bundle[path]);
     const covered=hot&&changedPaths&&changedPaths.every(path=>hot.message.updates.some(update=>update.path.split('?')[0]==='/'+path));
     if(changedPaths?.length&&!covered&&entry.waitForUpdate!==digest){
       entry.waitForUpdate=digest;
       return;
     }
     entry.waitForUpdate=null;
     if(digest!==entry.digest){
       if(!window){
         window=await services.previewApp(result.bundle,attach,line=>entry.log(line),api);
         entry.window=window;
         window.once('closed',()=>void stop().catch(()=>changed('Server cleanup unconfirmed.')));
       }else{
         entry.target=undefined;changed();
         if(covered)await window.applyHotAssets(result.bundle,hot.message);
         else await window.replaceAssets(result.bundle);
       }
       entry.log(entry.digest?(covered?'Vite applied a hot update':'Reloaded private changes'):'Ready · Docker loopback');
       entry.digest=digest;entry.bundle=result.bundle;
     }
     if(result.hot)entry.hotSequence=result.hot.sequence;
     if(entry.revision&&!closed)window.setTitle('Private preview · '+result.revision.slice(0,12));
   }finally{running=false;}
 }
 async function poll(){
   try{await refresh();}
   catch{
     entry.ready=false;
     const status=await command('term-status').catch(()=>null);
     if(!status||status.key!==key||status.closed){await stop().catch(()=>{});changed('Server lease ended.');return;}
     entry.log('Waiting for the server to restart…');
   }
   if(!closed)timer=setTimeout(poll,1800);
 }
 try{
   const prior=await command('term-status');
   if(prior)throw Error('Stop or clear the existing terminal first.');
   key=(await command('term-open',{files,base:copy?.base,vite:copy?.cache,stack:api.stack,next:api.next,stackAliases:copy?.aliases})).key;
   await command('term-dev-start');
   for(let n=0;n<(api.next?1:api.stack?16:10)&&!entry.ready;n++){await sleep(250);await refresh();}
   if(!entry.ready)throw Error(api.next?'Next.js export failed. '+(entry.output||'').slice(-400):api.stack?'The approved React build or Express health check failed.':'Server must listen on PORT and serve /, /styles.css and /app.js. '+(entry.output||'').slice(-400));
   timer=setTimeout(poll,1800);
   return entry;
 }catch(error){await stop();throw error;}
}
module.exports={startLive};
