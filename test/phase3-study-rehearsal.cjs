const {app, BrowserWindow} = require('electron');
const assert = require('node:assert/strict');
const {mkdtempSync, writeFileSync, readFileSync} = require('node:fs');
const {tmpdir} = require('node:os');
const {join} = require('node:path');

const directory = mkdtempSync(join(tmpdir(), 'rivytt-offline-study-'));
app.setPath('userData', directory);
app.on('window-all-closed', () => {});
const ready = (async () => {
  await app.whenReady();
  const results = [];
  for (const [variant, kind, entry] of [['A', 'Reading', 'Atlas'], ['B', 'Packing', 'Lantern']]) {
    const win = new BrowserWindow({show:false, width:390, height:740,
      webPreferences:{sandbox:true, contextIsolation:true, nodeIntegration:false, partition:'study-'+variant}});
    try {
      await win.webContents.session.enableNetworkEmulation({offline:true});
      win.webContents.setWindowOpenHandler(() => ({action:'deny'}));
      const file = join(directory, variant+'.html');
      const page = fixed => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
        <title>${kind} List</title><h1>${kind} List</h1><label>${kind==='Reading'?'Title':'Item'} <input></label>
        <button>Add</button><p role="alert"></p><ul></ul>
        <script>const q=s=>document.querySelector(s);let items=JSON.parse(localStorage.getItem('list')||'[]');
        const render=()=>q('ul').replaceChildren(...items.map(text=>{const row=document.createElement('li');row.textContent=text;return row}));
        render();q('button').onclick=()=>{const value=q('input').value;
          if(${fixed}&&!value.trim()){q('[role=alert]').textContent='Entry required';return}
          items.push(value);localStorage.setItem('list',JSON.stringify(items));render();
        }</script>`;
      writeFileSync(file, page(false));
      await win.loadFile(file);
      const ev = code => win.webContents.executeJavaScript(code);
      const add = value => ev('document.querySelector("input").value='+JSON.stringify(value)+';document.querySelector("button").click()');
      const rows = () => ev('[...document.querySelectorAll("li")].map(el=>el.textContent)');
      await add(entry);
      await win.loadFile(file);
      assert.deepEqual(await rows(), [entry]);
      const original = readFileSync(file, 'utf8');
      writeFileSync(file, page(true));
      assert.notEqual(readFileSync(file, 'utf8'), original);
      await win.loadFile(file);
      await add('   ');
      assert.deepEqual(await rows(), [entry]);
      assert.equal(await ev('document.querySelector("[role=alert]").textContent'), 'Entry required');
      assert.ok(await ev('document.documentElement.scrollWidth<=innerWidth'));
      results.push({variant, creation:true, correction:true, review:true, providerCalls:0});
    } finally {
      win.destroy();
    }
  }
  const mobile = new BrowserWindow({show:false, useContentSize:true, width:390, height:740,
    webPreferences:{sandbox:true, contextIsolation:true, nodeIntegration:false, partition:"mobile-rehearsal"}});
  try {
    const fixture = (await import("./phase3-freeze-fixtures.mjs")).cases["09"];
    const file = join(directory,"checkout.html");
    await mobile.webContents.session.enableNetworkEmulation({offline:true});
    writeFileSync(file,fixture.files["index.html"]);
    await mobile.loadFile(file);
    const visible = () => mobile.webContents.executeJavaScript("document.querySelector(\"button\").getBoundingClientRect().right<=innerWidth");
    assert.equal(await visible(),false);
    writeFileSync(file,fixture.files["index.html"].replace("margin-left:440px","margin-left:0"));
    for(const width of [390,1280]){
      mobile.setContentSize(width,740);
      await mobile.loadFile(file);
      assert.equal(await visible(),true);
      const receipt=await mobile.webContents.executeJavaScript('document.querySelector("button").click();document.querySelector("output").textContent');
      assert.equal(receipt,"Confirmed");
    }
  } finally {mobile.destroy();}
  assert.equal(results.length,2);
  writeFileSync(join(directory,'receipt.json'),JSON.stringify({kind:'fixture rehearsal',participantResults:false,results,mobileFixture:{baselineClipped:true,widths:[390,1280],receipt:"Confirmed"}},null,2));
  console.log(join(directory,'receipt.json'));
})();
ready.then(()=>app.exit(0),error=>{console.error(error);app.exit(1)});
