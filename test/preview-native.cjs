const {app,BrowserWindow,protocol}=require('electron');
const {scheme,previewApp,captureElement}=require('../desktop/preview.cjs');
const assert=require('node:assert/strict');
app.setPath('userData',require('node:fs').mkdtempSync(require('node:path').join(app.getPath('temp'),'rivytt-preview-test-')));
protocol.registerSchemesAsPrivileged([{scheme,privileges:{standard:true,secure:true}}]);
setTimeout(()=>app.exit(2),15000);
app.whenReady().then(async()=>{
  await previewApp(BrowserWindow,{'index.html':'<link rel="stylesheet" href="./styles.css"><button>Add</button><script src="./app.js"></script>',
    'styles.css':'button{color:rgb(1,2,3)}','app.js':"const b=document.querySelector('button');b.onclick=()=>localStorage.done='1';b.textContent=localStorage.done||'Add';"});
  const [window]=BrowserWindow.getAllWindows(),wc=window.webContents;
  assert.equal(await wc.executeJavaScript("getComputedStyle(document.querySelector('button')).color"),'rgb(1, 2, 3)');
  await wc.executeJavaScript("document.querySelector('button').click()");
  await wc.loadURL(wc.getURL());
  assert.equal(await wc.executeJavaScript("document.querySelector('button').textContent"),'1');
  assert.equal(await wc.executeJavaScript('typeof require'),'undefined');
  assert.match(await captureElement(wc,12,12),/^data:image\/png;base64,iVBOR/);
  await assert.rejects(captureElement(wc,-1,-1));
  const original=wc.getURL();
  assert.equal(await wc.executeJavaScript("window.open('https://example.invalid/')===null"),true);
  await wc.executeJavaScript("location.href='https://example.invalid/';true");
  await new Promise(resolve=>setTimeout(resolve,150));
  assert.equal(wc.getURL(),original);
  assert.equal(BrowserWindow.getAllWindows().length,1);
  assert.equal(await wc.executeJavaScript("fetch('file:///forbidden').then(()=>false,()=>true)"),true);
  window.destroy();console.log('Preview passed');app.exit(0);
}).catch(error=>{console.error(error);app.exit(1);});
