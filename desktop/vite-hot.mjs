// Vite owns the watcher, module graph, update payloads and browser HMR runtime.
export async function viteHotServer(){
 const fs=require('node:fs');
 const {createServer,DevEnvironment}=await import('/tools/node_modules/vite/dist/node/index.js');
 let update=null,sequence=0;
 const transport={send(message){
   if(message.type==='update'||message.type==='full-reload')update={sequence:++sequence,message};
 },on(){},off(){},listen(){},close(){}};
 const server=await createServer({
   root:'/work',configFile:false,envFile:false,publicDir:false,cacheDir:'/tools/cache',logLevel:'silent',
   optimizeDeps:{noDiscovery:true,include:[]},
   environments:{client:{dev:{createEnvironment(name,config){return new DevEnvironment(name,config,{hot:true,transport});}}}},
   server:{host:'127.0.0.1',port:4173,strictPort:true,cors:false,ws:false,hmr:{overlay:false},fs:{allow:['/work']}},
   plugins:[{name:'rivytt-private-hot',configureServer(instance){
     instance.middlewares.use(async(req,res)=>{
       try{
         if(req.method!=='GET')throw Error();
         let text;
         if(req.url==='/'){
           const html=await instance.transformIndexHtml('/index.html',fs.readFileSync('/work/index.html','utf8'));
           // Vite stamps the initial script tag after invalidation. Live imports carry their own timestamp.
           text=html.replace(/(\bsrc=["'](?:\.\/|\/)?main\.ts)\?t=\d+(?=["'])/g,'$1');
         }else if(req.url==='/main.ts'){
           const source=fs.readFileSync('/work/main.ts','utf8');
           if(/\b(?:import(?!\s*\.meta)|export)\s*(?:["'({*]|[a-zA-Z_$])/.test(source.replaceAll('import.meta.hot','')))throw Error();
           text=(await instance.transformRequest('/main.ts')).code;
         }else if(req.url==='/styles.css'){
           text=(await instance.transformRequest('/styles.css?direct')).code;
         }else if(req.url==='/@vite/client'){
           text=(await instance.transformRequest('/@vite/client')).code
             .replace('"/@fs/tools/node_modules/vite/dist/client/env.mjs"','"/@vite/env"');
           const start=text.indexOf('const transport = normalizeModuleRunnerTransport((() => {');
           const end=text.indexOf('let willUnload = false;',start);
           if(start<0||end<0)throw Error('Unexpected pinned Vite transport layout.');
           const bridge=`const transport = normalizeModuleRunnerTransport({
             connect(handlers){
               window.addEventListener('rivytt:vite',event=>handlers.onMessage(event.detail));
               handlers.onMessage({type:'connected'});
             },
             send(){},
           });
           `;
           text=text.slice(0,start)+bridge+text.slice(end);
         }else if(req.url==='/@vite/env'){
           text=(await instance.transformRequest('/@vite/env')).code;
         }else if(req.url==='/__rivytt_hmr'){
           text=JSON.stringify(update);
         }else throw Error();
         res.end(text);
       }catch{res.writeHead(404).end();}
     });
   }}]
 });
 await server.listen();
 fs.writeFileSync('.rivytt-preview.log','Vite HMR ready on private loopback\n');
}

export function nativeUpdate(value){
 const {sequence,message}=value||{};
 if(!Number.isSafeInteger(sequence)||sequence<1||message?.type!=='update'||!Array.isArray(message.updates)||!message.updates.length||message.updates.length>4)return;
 const updates=[];
 for(const update of message.updates){
   if(!update||!Number.isSafeInteger(update.timestamp)||update.timestamp<1||
      !((update.type==='js-update'&&update.path==='/main.ts'&&update.acceptedPath==='/main.ts')||
        (update.type==='css-update'&&['/styles.css','/styles.css?direct'].includes(update.path)&&update.path===update.acceptedPath)))return;
   updates.push({type:update.type,path:update.path,acceptedPath:update.acceptedPath,timestamp:update.timestamp});
 }
 return {sequence,message:{type:'update',updates}};
}
