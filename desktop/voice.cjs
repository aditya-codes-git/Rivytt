const {BrowserWindow,session,ipcMain,app}=require('electron');
const {join}=require('node:path');
const {readFile}=require('node:fs/promises');
const {modelStore}=require('./voice-model.cjs');
const base='rivytt-voice://local/';
function voiceService(parent,store=modelStore(app.getPath('userData')),showPrompt){
  let active,pending=false,generation=0;
  const isolated=session.fromPartition('rivytt-voice-memory',{cache:false});
  const runtime=app.isPackaged?join(__dirname,'whisper-runtime.js'):join(__dirname,'../node_modules/@remotion/whisper-web/main.js');
  const files=new Map([['',join(__dirname,'voice.html')],['record.js',join(__dirname,'voice-record.js')],['main.js',runtime]]);
  const valid=contents=>active&&contents===active.win.webContents&&contents.getURL()===base;
  isolated.setPermissionCheckHandler((contents,type,origin,details)=>
    Boolean(valid(contents)&&type==='media'&&details.mediaType==='audio'&&active.win.isFocused()));
  isolated.setPermissionRequestHandler((contents,type,cb,details)=>{
    cb(Boolean(valid(contents)&&active.win.isFocused()&&type==='media'&&details.mediaTypes?.length===1&&details.mediaTypes[0]==='audio'));
  });
  isolated.webRequest.onBeforeRequest((details,cb)=>cb({cancel:!details.url.startsWith(base)}));
  isolated.on('will-download',event=>event.preventDefault());
  isolated.protocol.handle('rivytt-voice',async request=>{
    const key=request.url.slice(base.length);
    if(!active||request.method!=='GET'||!request.url.startsWith(base)||(!files.has(key)&&key!=='model'))return new Response(null,{status:403});
    const headers={'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp',
      'Cross-Origin-Resource-Policy':'same-origin','Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'none'; script-src 'self' 'unsafe-eval'; worker-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
      'Content-Type':key==='model'?'application/octet-stream':key?'text/javascript':'text/html'};
    return new Response(key==='model'?active.model:await readFile(files.get(key)),{headers});
  });
  function finish(text=''){
    const job=active;
    if(!job)return;
    active=undefined;clearTimeout(job.timer);
    if(!job.win.isDestroyed())job.win.destroy();
    job.resolve(text);
  }
  ipcMain.on('voice:done',(event,text)=>{
    if(valid(event.sender)&&event.senderFrame===event.sender.mainFrame&&typeof text==='string'&&text.length<=4096)finish(text);
  });
  const cancel=()=>{generation++;finish();};
  parent.on('closed',cancel);
  parent.webContents.on('did-start-navigation',cancel);
  parent.webContents.on('render-process-gone',cancel);
  app.on('before-quit',cancel);
  async function command(input){
    if(input==='cancel'){cancel();return '';}
    if(active||pending)throw Error('Voice input is busy.');
    const owner=generation;
    pending=true;
    try{
      if(input==='settings'){
        let installed;
        try{installed=!!await store.load();}catch{installed=true;}
        const result=await showPrompt({type:'question',danger:installed,
          message:installed?'Remove the local speech model?':'Install English dictation?',
          detail:'Whisper tiny.en · 77.7 MB · ggerganov/whisper.cpp on Hugging Face. Verified by SHA-256. Speech stays in memory on this computer. Remove the model here at any time.',
          buttons:[installed?'Remove model':'Download model','Cancel'],defaultId:1,cancelId:1});
        if(result.response!==0)return '';
        if(installed){await store.remove();return 'Speech model removed.';}
        try{await store.install();return 'English dictation is ready.';}
        catch{throw Error('Model download or verification failed. Try again or use Windows dictation.');}
      }
      if(input!=='open')throw Error('Unsupported voice command.');
      const model=await store.load();
      if(!model)throw Error('Choose Voice setup to install English dictation, or use Win + H in the composer.');
      if(parent.isDestroyed()||owner!==generation)return '';
      return await new Promise(resolve=>{
        const win=new BrowserWindow({parent,modal:true,width:445,height:315,show:false,resizable:false,
          title:'Rivytt dictation',autoHideMenuBar:true,webPreferences:{session:isolated,contextIsolation:true,sandbox:true,
            nodeIntegration:false,webSecurity:true,webviewTag:false,devTools:false,preload:join(__dirname,'voice-preload.cjs')}});
        active={win,model,resolve,timer:setTimeout(cancel,120000)};
        win.setMenu(null);win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
        win.webContents.on('will-navigate',event=>event.preventDefault());
        const close=()=>{if(active?.win===win)cancel();};
        win.webContents.once('render-process-gone',close);
        win.once('closed',close);
        win.once('blur',close);
        win.loadURL(base).then(()=>{if(!win.isDestroyed())win.show();},close);
      });
    }finally{pending=false;}
  }
  return {command,cancel};
}
module.exports={voiceService};
