const {createHash}=require('node:crypto');
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function startLive(services,row,files,attach,changed){
 const task=row.id;
 let key,window,timer,running=false,closed=false,stopping;
 const command=(action,data={})=>services.core.execute({action,task,key,...data});
 const entry={live:true,logs:[],ready:false,stop,refresh,log(line){this.logs=[...this.logs.slice(-9),line];}};
 const api=(route,body)=>command('term-dev-read',{route,body});
 entry.api=api;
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
   running=true;
   try{
     const result=await command('term-dev-read');
     if(closed)return;
     entry.output=result.logs;entry.ready=!!result.bundle;
     if(!result.bundle)return;
     const digest=hash(result.bundle);
     if(digest!==entry.digest){
       if(!window){
         window=await services.previewApp(result.bundle,attach,line=>entry.log(line),api);
         entry.window=window;
         window.once('closed',()=>void stop().catch(()=>changed('Server cleanup unconfirmed.')));
       }else{
         entry.target=undefined;changed();
         await window.replaceAssets(result.bundle);
       }
       entry.log(entry.digest?'Reloaded private changes':'Ready · Docker loopback');
       entry.digest=digest;entry.bundle=result.bundle;
     }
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
   key=(await command('term-open',{files})).key;
   await command('term-dev-start');
   for(let n=0;n<8&&!entry.ready;n++){await sleep(250);await refresh();}
   if(!entry.ready)throw Error('Server must listen on PORT and serve /, /styles.css and /app.js. '+(entry.output||'').slice(-400));
   timer=setTimeout(poll,1800);
   return entry;
 }catch(error){await stop();throw error;}
}
module.exports={startLive};
