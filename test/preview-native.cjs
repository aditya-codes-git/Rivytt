const {app,BrowserWindow,protocol}=require('electron');
const {scheme,previewApp,captureElement}=require('../desktop/preview.cjs');
const assert=require('node:assert/strict');
app.setPath('userData',require('node:fs').mkdtempSync(require('node:path').join(app.getPath('temp'),'rivytt-preview-test-')));
protocol.registerSchemesAsPrivileged([{scheme,privileges:{standard:true,secure:true}}]);
setTimeout(()=>app.exit(2),15000);
app.on('window-all-closed',()=>{});
app.whenReady().then(async()=>{
  await previewApp(BrowserWindow,{'index.html':'<link rel="stylesheet" href="./styles.css"><button>Add</button><script src="./app.js"></script>',
    'styles.css':'button{color:rgb(1,2,3)}','app.js':"const b=document.querySelector('button');b.onclick=()=>localStorage.done='1';b.textContent=localStorage.done||'Add';"});
  const [window]=BrowserWindow.getAllWindows(),wc=window.webContents;
  assert.equal(await wc.executeJavaScript("getComputedStyle(document.querySelector('button')).color"),'rgb(1, 2, 3)');
  await wc.executeJavaScript("document.querySelector('button').click()");
  await wc.loadURL(wc.getURL());
  assert.equal(await wc.executeJavaScript("document.querySelector('button').textContent"),'1');
  assert.equal(await wc.executeJavaScript('typeof require'),'undefined');
  // Hidden Windows CI runs can throttle animation frames until the watchdog expires.
  wc.setBackgroundThrottling(false);
  await wc.executeJavaScript('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))');
  assert.match(await captureElement(wc,12,12),/^data:image\/png;base64,iVBOR/);
  await assert.rejects(captureElement(wc,-1,-1));
  const original=wc.getURL();
  assert.equal(await wc.executeJavaScript("window.open('https://example.invalid/')===null"),true);
  await wc.executeJavaScript("location.href='https://example.invalid/';true");
  await new Promise(resolve=>setTimeout(resolve,150));
  assert.equal(wc.getURL(),original);
  assert.equal(BrowserWindow.getAllWindows().length,1);
  assert.equal(await wc.executeJavaScript("fetch('file:///forbidden').then(()=>false,()=>true)"),true);
  window.destroy();
  const {replay,development}=require('../desktop/dev-session.cjs');
  let fixed=false,capture,session;
  const sessions=development({confirm:async()=>true,operation:async({range:{path}})=>({path,text:{
    'index.html':'<button>Go</button><script src="./app.js"></script>',
    'styles.css':'button{color:red}',
    'app.js':fixed?'document.querySelector("button").onclick=e=>e.target.textContent="Updated"':''
  }[path]}),previewApp:async(bundle,attach,log)=>{
    session=await previewApp(BrowserWindow,bundle,false,attach,log);
    capture=()=>attach('local-image',{tag:'button',index:0});
    return session;
  }},new Map());
  const run=(op,id='A')=>sessions({id,project:'fixture'},{op,expected:'Updated'});
  assert.ok((await run('start')).ready);capture();
  assert.equal((await run('status','B')).ready,false);
  assert.equal((await run('verify')).passed,false);
  fixed=true;
  await assert.rejects(run('verify'),/changed/);
  await run('start');capture();await run('show');
  assert.equal((await run('verify')).passed,true);
  await run('stop');assert.equal(session.isDestroyed(),true);
  assert.equal((await run('status')).ready,false);
  console.log('Preview passed');app.exit(0);
}).catch(error=>{console.error(error);app.exit(1);});
