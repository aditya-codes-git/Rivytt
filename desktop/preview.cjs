const {randomUUID}=require('node:crypto');
const types={'index.html':'text/html','styles.css':'text/css','app.js':'text/javascript'};
const hotTypes={'index.html':'text/html','styles.css':'text/css','main.ts':'text/javascript','@vite/client':'text/javascript','@vite/env':'text/javascript'};
const scheme='rivytt-preview';
function grant(bundle,now=Date.now,api,embedded=false,projectHost){
  const origin=scheme+'://'+(projectHost||randomUUID());
  const entry=origin+'/index.html';
  const page=projectHost?entry+'?view='+randomUUID():entry;
  const assets=new Map();
  function replace(bundle){
  const next=new Map();
  const entries=api?.next?Object.keys(bundle).map(path=>[path,path==='index.html'?'text/html':path.endsWith('.css')?'text/css':'text/javascript']):Object.entries(api?.hot?hotTypes:types);
  if(!api){
    const paths=Object.keys(bundle).filter(p=>p.startsWith('src/')||p.startsWith('styles/'));
    for(const path of require('./app-assets.cjs').assets(paths))entries.push([path,path.endsWith('.js')?'text/javascript':'text/css']);
  }
  if(api?.next&&(!Object.hasOwn(bundle,'index.html')||entries.length>24))throw Error('Invalid Next.js preview');
  let total=0;
  for(const [path,type] of entries){
    if(api?.next&&path!=='index.html'&&!/^_next\/static\/(?:[a-zA-Z0-9_-]+\/){1,5}[a-zA-Z0-9_.-]+\.(?:js|css)$/.test(path))
      throw Error('Unexpected Next.js asset');
    const body=bundle[path];
    const limit=api?.hot?(path==='@vite/client'?96*1024:32768):api?.next?280*1024:api?.stack?(path==='app.js'?280*1024:16384):api?32768:8192;
    if(typeof body!=='string'||Buffer.byteLength(body)>limit||(total+=Buffer.byteLength(body))>1024*1024)throw Error('Invalid app preview');
    next.set(origin+'/'+path,{body,type});
  }
  assets.clear();
  for(const [path,file] of next)assets.set(path,file);
  }
  replace(bundle);
  const expires=projectHost?Infinity:now()+(api?.stack?1200000:900000);
  const route=url=>api&&!api.next&&url.startsWith(origin+'/api/')&&/^\/api\/[a-zA-Z0-9_-]{1,64}$/.test(url.slice(origin.length));
  const asset=url=>{
    if(projectHost&&url.startsWith(entry)&&url!==page)return;
    if(projectHost&&url===page)return assets.get(entry);
    if(assets.has(url))return assets.get(url);
    if(api?.hot&&url.startsWith(origin+'/')&&/^\/(?:main\.ts|styles\.css)\?(?:import&)?t=\d{1,16}$/.test(url.slice(origin.length)))
      return assets.get(url.split('?')[0]);
  };
  const allowed=url=>now()<expires&&assets.size>0&&(asset(url)||!!route(url));
  async function respondApi(request){
    try{
      if(!['GET','POST'].includes(request.method))throw Error();
      let body;
      if(request.method==='POST'){
        const reader=request.body?.getReader();
        if(!reader)throw Error();
        const chunks=[];let size=0;
        for(;;){
          const {done,value}=await reader.read();
          if(done)break;
          if((size+=value.byteLength)>8192){void reader.cancel().catch(()=>{});throw Error();}
          chunks.push(value);
        }
        body=Buffer.concat(chunks).toString();
      }
      if(body!==undefined&&(Buffer.byteLength(body)>8192||!request.headers.get('content-type')?.startsWith('application/json')))throw Error();
      const result=await api(request.url.slice(origin.length),body);
      if(!allowed(request.url)||typeof result!=='string'||Buffer.byteLength(result)>32768)throw Error();
      JSON.parse(result);
      return new Response(result,{headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'"}});
    }catch{return new Response(null,{status:403});}
  }
  return {url:page,origin,retained:Boolean(projectHost),allowed,replace,revoke:()=>assets.clear(),respond:request=>{
    const {url,method}=request;
    if(allowed(url)&&route(url))return respondApi(request);
    if(!allowed(url)||!['GET','HEAD'].includes(method))return new Response(null,{status:403});
    const {body,type}=asset(url);
    return new Response(method==='HEAD'?null:body,{headers:{
      'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
      'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'none'; object-src 'none'; frame-src 'none'; form-action 'none'; "+
        (embedded?'':"frame-ancestors 'none'; ")+"connect-src "+(api&&!api.next?"'self'":"'none'")
    }});
  }};
}
function inlinePreview(clearStorage=()=>{}){
  let current,timer;
  function close(url){
    if(!current||url!==undefined&&current.url!==url)return;
    clearTimeout(timer);
    const access=current;
    current=undefined;
    access.revoke();
    if(!access.retained)clearStorage(access.origin);
  }
  return {
    open(bundle,projectHost,api){
      const access=grant(bundle,Date.now,api,true,projectHost);
      close();
      current=access;
      if(!access.retained){
        timer=setTimeout(()=>close(access.url),900000);
        timer.unref();
      }
      return access.url;
    },
    close,
    allows:url=>Boolean(current?.allowed(url)),
    page:url=>current?.url===url&&Boolean(current.allowed(url)),
    respond:request=>current?.respond(request)??new Response(null,{status:403})
  };
}
async function captureElement(contents,x,y){
  if(!Number.isInteger(x)||!Number.isInteger(y))throw Error('Invalid point');
  const rect=await contents.executeJavaScriptInIsolatedWorld(101,[{code:
    '(()=>{const e=document.elementFromPoint('+x+','+y+');if(!e)return null;'+
    'const sensitive="input[type=password],input[type=file],[autocomplete*=password],[autocomplete*=cc-],[autocomplete=one-time-code]";'+
    'if(e.matches(sensitive)||e.querySelector(sensitive))return null;'+
    'const r=e.getBoundingClientRect(),x=Math.max(0,Math.floor(r.left)),y=Math.max(0,Math.floor(r.top));'+
    'return {x,y,width:Math.min(innerWidth,Math.ceil(r.right))-x,height:Math.min(innerHeight,Math.ceil(r.bottom))-y}})()'}]);
  if(!rect||rect.width<1||rect.height<1||rect.width*rect.height>4000000)throw Error('Select a smaller visible element.');
  const image=await contents.capturePage(rect,{stayHidden:true,stayAwake:true});
  if(image.isEmpty())throw Error('No image available');
  const png=image.toPNG();
  if(png.length>2097152)throw Error('Select a smaller element.');
  return 'data:image/png;base64,'+png.toString('base64');
}
async function previewApp(BrowserWindow,bundle,probe=false,attach,log=()=>{},api,hidden=false,viewport){

  const access=grant(bundle,Date.now,api);
  const preview=new BrowserWindow({title:'Rivytt app preview',show:!probe&&!hidden,width:viewport?.width||1100,height:viewport?.height||800,
    ...(viewport&&{useContentSize:true,enableLargerThanScreen:true,frame:false}),
    webPreferences:{partition:'rivytt-preview-'+randomUUID(),sandbox:true,contextIsolation:true,
      nodeIntegration:false,webviewTag:false,webSecurity:true,disableDialogs:true}});
  const contents=preview.webContents,session=contents.session;
  const timer=setTimeout(()=>preview.destroy(),probe?9500:viewport?45000:api?.stack?1200000:900000);
  if(viewport){
    contents.setBackgroundThrottling(false);
    preview.setContentSize(viewport.width,viewport.height);
  }
  let generation=0;
  let attached=false;
  const invalidate=()=>{
    generation++;
    if(attached){attached=false;attach?.(null,null);}
  };
  contents.on('did-start-navigation',invalidate);
  contents.on('did-navigate-in-page',invalidate);
  contents.on('will-navigate',invalidate);
  preview.once('closed',()=>{
    clearTimeout(timer);access.revoke();
    session.protocol.unhandle(scheme);
    void session.clearStorageData().catch(()=>{});
  });
  try{
    preview.setMenuBarVisibility(false);
    contents.on('console-message',event=>{
      const kind=/^(?:Uncaught )?(TypeError|ReferenceError|SyntaxError|RangeError)\b/.exec(event.message)?.[1];
      const line=Number.isSafeInteger(event.lineNumber)&&event.lineNumber>0&&event.lineNumber<=9999?event.lineNumber:null;
      log('Browser '+(event.level||'message'),viewport?(kind||'console')+(line?' line '+line:''):undefined);
    });
    contents.on('render-process-gone',()=>{if(!preview.isDestroyed())preview.destroy();});
    if(!probe&&attach)contents.on('context-menu',(_event,{x,y})=>{
      const {Menu}=require('electron'),opened=generation;
      Menu.buildFromTemplate([{label:'Attach element to this task locally',click:async()=>{
        try{
          if(!access.allowed(contents.getURL()))throw Error('Preview expired.');
          if(opened!==generation)return;
          const captured=generation;
          const png=await captureElement(contents,x,y);
          if(!access.allowed(contents.getURL()))return;
          const target=await contents.executeJavaScriptInIsolatedWorld(101,[{code:
            '(()=>{const el=document.elementFromPoint('+x+','+y+')?.closest("button,input,a,select,[role=button]");return el?{tag:el.localName,index:[...document.querySelectorAll(el.localName)].indexOf(el)}:null})()'}]);
          if(generation!==captured||!access.allowed(contents.getURL()))return;
          attached=true;attach(png,target);preview.setTitle('Attached locally · Open Browser in Rivytt');
        }catch{if(!preview.isDestroyed())preview.setTitle('Could not attach element · Select a smaller visible element');}
      }}]).popup({window:preview});
    });
    contents.on('will-prevent-unload',event=>event.preventDefault());
    contents.on('will-attach-webview',event=>event.preventDefault());
    session.protocol.handle(scheme,access.respond);
    session.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
    session.setPermissionCheckHandler(()=>false);
    session.webRequest.onBeforeRequest((details,callback)=>{const cancel=!access.allowed(details.url);if(cancel)log('Blocked request');callback({cancel});});
    session.on('will-download',event=>event.preventDefault());
    contents.setWindowOpenHandler(()=>({action:'deny'}));
    contents.on('will-navigate',(event,url)=>{if(url!==access.url)event.preventDefault();});
    contents.on('will-redirect',event=>event.preventDefault());
    await preview.loadURL(access.url);
    // Chromium needs a committed document before accepting emulation commands.
    // Native sizing normally suffices. Override only if the OS clamped the page.
    if(hidden&&viewport?.emulate){
      const [width,height]=await contents.executeJavaScriptInIsolatedWorld(999,[{code:'[innerWidth,innerHeight]'}]);
      if(width!==viewport.width||height!==viewport.height){
        contents.debugger.attach();
        await contents.debugger.sendCommand('Emulation.setDeviceMetricsOverride',
          {width:viewport.width,height:viewport.height,deviceScaleFactor:1,mobile:false});
        await preview.loadURL(access.url);
      }
    }
    if(!probe){
      preview.replaceAssets=async next=>{invalidate();access.replace(next);await preview.loadURL(access.url);};
      if(api?.hot)preview.applyHotAssets=async(next,message)=>{
        invalidate();access.replace(next);
        await contents.executeJavaScript('window.dispatchEvent(new CustomEvent("rivytt:vite",{detail:'+JSON.stringify(message)+'}))');
      };
      return preview;
    }
    if(probe){
      const key='task-'+randomUUID();
      const check="document.querySelector('#tasks')?.textContent.includes("+JSON.stringify(key)+")===true";
      try{
        await contents.executeJavaScript("(()=>{const e=document.querySelector('#task');e.value="+JSON.stringify(key)+";e.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#add').click();return true;})()");
        if(!await contents.executeJavaScript(check))return false;
        await preview.loadURL(access.url);
        if(!await contents.executeJavaScript(check))return false;
        const remove="(()=>{const item=[...document.querySelectorAll('#tasks li')].find(node=>node.textContent.includes("+JSON.stringify(key)+"));const button=item?.querySelector('button[data-remove]');if(!button)return false;button.click();return true})()";
        if(!await contents.executeJavaScript(remove)||await contents.executeJavaScript(check))return false;
        await preview.loadURL(access.url);
        return await contents.executeJavaScript("!!document.querySelector('#tasks')&&!("+check+")");
      }finally{if(!preview.isDestroyed())preview.destroy();}
    }
  }catch(error){if(!preview.isDestroyed())preview.destroy();throw error;}
}
module.exports={scheme,grant,inlinePreview,previewApp,captureElement};
