const {WebContentsView,session}=require('electron');

function webAddress(value){
  if(typeof value!=='string'||value.length>4096)throw Error('Enter a valid web address.');
  const url=new URL(value);
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('Use an HTTP or HTTPS address without credentials.');
  return url.href;
}

function browserViews(window,notify){
  const tabs=new Map();
  const partition=session.fromPartition('rivytt-web-browser');
  partition.setPermissionRequestHandler((_contents,_permission,reply)=>reply(false));
  partition.setPermissionCheckHandler(()=>false);
  partition.on('will-download',event=>event.preventDefault());
  partition.webRequest.onBeforeRequest(({url},reply)=>reply({cancel:!/^https?:\/\//i.test(url)&&!/^data:/i.test(url)}));
  const bounds=input=>{
    if(input===null)return null;
    if(!input||!['x','y','width','height'].every(k=>Number.isFinite(input[k])))throw Error('Invalid browser viewport.');
    const [w,h]=window.getContentSize();
    const x=Math.max(0,Math.min(w,Math.ceil(input.x))),y=Math.max(40,Math.min(h,Math.ceil(input.y)));
    return {x,y,width:Math.max(0,Math.min(w-x,Math.floor(input.width))),height:Math.max(0,Math.min(h-y,Math.floor(input.height)))};
  };
  function close(id){
    const tab=tabs.get(id);
    if(!tab)return;
    tabs.delete(id);
    if(!window.isDestroyed())window.contentView.removeChildView(tab.view);
    if(!tab.view.webContents.isDestroyed())tab.view.webContents.close();
  }
  function open(id){
    if(tabs.size>=12)throw Error('Close a browser tab before opening another.');
    const view=new WebContentsView({webPreferences:{session:partition,nodeIntegration:false,contextIsolation:true,
      sandbox:true,webSecurity:true,webviewTag:false,disableDialogs:true}});
    const wc=view.webContents,tab={view,error:'',emit};
    tabs.set(id,tab);
    view.setVisible(false);
    window.contentView.addChildView(view);
    function emit(){
      if(wc.isDestroyed()||window.isDestroyed())return;
      notify({id,url:wc.getURL(),title:wc.getTitle(),loading:wc.isLoadingMainFrame(),
        back:wc.navigationHistory.canGoBack(),forward:wc.navigationHistory.canGoForward(),error:tab.error});
    }
    function guard(event){try{webAddress(event.url);}catch{event.preventDefault();}}
    wc.on('will-frame-navigate',event=>{if(event.isMainFrame)guard(event);});
    wc.on('will-redirect',event=>{if(event.isMainFrame)guard(event);});
    wc.setWindowOpenHandler(()=>({action:'deny'}));
    for(const signal of ['did-start-loading','did-stop-loading','did-navigate','did-navigate-in-page','page-title-updated'])wc.on(signal,emit);
    wc.on('did-fail-load',(_event,code,description,_url,mainFrame)=>{
      if(mainFrame&&code!==-3){tab.error=description;emit();}
    });
    wc.on('render-process-gone',()=>{tab.error='Page process stopped. Reload to recover.';emit();});
    return tab;
  }
  function command(input){
    const {id,op}=input||{};
    if(typeof id!=='string'||!/^[0-9a-f-]{36}$/.test(id))throw Error('Invalid browser tab.');
    if(op==='close')return close(id);
    let tab=tabs.get(id);
    if(op==='navigate'){
      const url=webAddress(input.url);
      tab??=open(id);
      tab.error='';
      void tab.view.webContents.loadURL(url).catch(()=>{});
      return;
    }
    if(!tab)return;
    const wc=tab.view.webContents;
    if(op==='viewport'){
      const box=bounds(input.bounds);
      tab.view.setVisible(Boolean(box?.width&&box?.height));
      if(box)tab.view.setBounds(box);
    }else if(op==='back'||op==='forward'){
      const history=wc.navigationHistory;
      const available=op==='back'?history.canGoBack():history.canGoForward();
      if(available){if(op==='back')history.goBack();else history.goForward();}
      return available;
    }
    else if(op==='reload'){tab.error='';wc.reload();}
  }
  return {command,close(){for(const id of tabs.keys())close(id);}};
}
module.exports={webAddress,browserViews};
