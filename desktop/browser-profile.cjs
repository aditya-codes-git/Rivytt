const {randomUUID}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const {join}=require('node:path');
const {lstatSync}=require('node:fs');

function profileFor(root,has){
 const present=name=>lstatSync(join(root,name),{throwIfNoEntry:false});
 if(present('server.cjs')){
   if(!has('server.cjs')||!has('app.js'))throw Error('The private Node profile requires server.cjs and app.js in scope.');
   return {kind:'server',paths:['index.html','styles.css','server.cjs','app.js']};
 }
 if(present('main.ts')){
   if(has('app.js')||['package-lock.json','npm-shrinkwrap.json','yarn.lock','pnpm-lock.yaml','bun.lock','bun.lockb'].some(present))
     throw Error('Choose the pinned Vite starter without conflicting entries or locks.');
   return {kind:'vite',paths:['index.html','styles.css','package.json','main.ts']};
 }
 return {kind:'static',paths:['index.html','styles.css','app.js']};
}

async function render(services,kind,files,signal){
 if(kind==='static')return files;
 if(kind==='expenses'){
   const {webBundle}=await import('./node-web.mjs');
   return webBundle(files);
 }
 const limit=AbortSignal.timeout(90000);
 const timeout=signal?AbortSignal.any([limit,signal]):limit;
 if(kind==='vite'){
   const {templates,buildTemplate}=await import('./templates.mjs');
   if(files['package.json']!==templates.vite.seeds['package.json']||
     !/<script\s+type=["']module["']\s+src=["'](?:\.?\/)?main\.ts["']/i.test(files['index.html']))
     throw Error('Expected the pinned Vite manifest and main.ts module.');
   const build=await buildTemplate('vite',files['main.ts'],services.projects,timeout);
   if(!build.ok)throw Error('Pinned offline Vite build failed.');
   return {...build.bundle,'index.html':files['index.html'].replace(/(src=["'])(?:\.?\/)?main\.ts(["'])/i,'$1./app.js$2'),'styles.css':files['styles.css']};
 }
 if(kind!=='server')throw Error('Unknown browser profile.');
 const task='probe-'+randomUUID();
 let key;
 const command=(action,extra)=>services.core.execute({action,task,key,...extra});
 try{
   timeout.throwIfAborted();
   key=(await command('term-open',{files:Object.entries(files).map(([path,text])=>({path,text}))})).key;
   await command('term-dev-start');
   for(let i=0;i<10;i++){
     timeout.throwIfAborted();
     const {bundle}=await command('term-dev-read');
     if(bundle){
       for(const path of ['index.html','styles.css','app.js']){
         if(bundle[path]!==files[path])throw Error('Server assets differ from the reviewed sources.');
       }
       return bundle;
     }
     await delay(250,undefined,{signal:timeout});
   }
   throw Error('Private server did not serve the three reviewed assets.');
 }finally{if(key)await command('term-stop');}
}
async function probeStack(services,copy,files,signal,probe){
 const task='probe-'+randomUUID();
 let key;
 const command=(action,extra)=>services.core.execute({action,task,key,...extra});
 const api=(route,body)=>command('term-dev-read',{route,body});
 api.stack=true;
 try{
   signal.throwIfAborted();
   key=(await command('term-open',{files,base:copy.base,vite:copy.cache,stack:true,stackAliases:copy.aliases})).key;
   signal.throwIfAborted();
   await command('term-dev-start');
   for(let i=0;i<16;i++){
     signal.throwIfAborted();
     const {bundle}=await command('term-dev-read');
     if(bundle)return await probe(bundle,api);
     await delay(250,undefined,{signal});
   }
   throw Error('Isolated expense workspace did not serve a checked build.');
 }finally{if(key)await command('term-stop');}
}
module.exports={profileFor,render,probeStack};
