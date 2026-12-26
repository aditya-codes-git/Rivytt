const {randomUUID}=require('node:crypto');
const types={'index.html':'text/html','styles.css':'text/css','app.js':'text/javascript'};
const scheme='rivytt-preview';
function grant(bundle,now=Date.now){
  const origin=scheme+'://'+randomUUID();
  const assets=new Map();
  for(const [path,type] of Object.entries(types)){
    const body=bundle[path];
    if(typeof body!=='string'||Buffer.byteLength(body)>8192)throw Error('Invalid app preview');
    assets.set(origin+'/'+path,{body,type});
  }
  const expires=now()+900000;
  const allowed=url=>now()<expires&&assets.has(url);
  return {url:origin+'/index.html',allowed,revoke:()=>assets.clear(),respond:({url,method})=>{
    if(!allowed(url)||!['GET','HEAD'].includes(method))return new Response(null,{status:403});
    const {body,type}=assets.get(url);
    return new Response(method==='HEAD'?null:body,{headers:{
      'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
      'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'none'; connect-src 'none'"
    }});
  }};
}
async function previewApp(BrowserWindow,bundle,probe=false){
  const access=grant(bundle);
  const preview=new BrowserWindow({title:'Rivytt app preview',show:!probe,width:1100,height:800,
    webPreferences:{partition:'rivytt-preview-'+randomUUID(),sandbox:true,contextIsolation:true,
      nodeIntegration:false,webviewTag:false,webSecurity:true}});
  const contents=preview.webContents,session=contents.session;
  const timer=setTimeout(()=>preview.destroy(),probe?9500:900000);
  preview.once('closed',()=>{
    clearTimeout(timer);access.revoke();
    session.protocol.unhandle(scheme);
    void session.clearStorageData().catch(()=>{});
  });
  try{
    preview.setMenuBarVisibility(false);
    session.protocol.handle(scheme,access.respond);
    session.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
    session.setPermissionCheckHandler(()=>false);
    session.webRequest.onBeforeRequest((details,callback)=>callback({cancel:!access.allowed(details.url)}));
    session.on('will-download',event=>event.preventDefault());
    contents.setWindowOpenHandler(()=>({action:'deny'}));
    contents.on('will-navigate',(event,url)=>{if(url!==access.url)event.preventDefault();});
    contents.on('will-redirect',event=>event.preventDefault());
    await preview.loadURL(access.url);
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
module.exports={scheme,grant,previewApp};
