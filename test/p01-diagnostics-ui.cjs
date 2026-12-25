// Native sandbox verification using synthetic errors, isolated data and no provider calls.
const { app, BrowserWindow, ipcMain } = require('electron');
const assert = require('node:assert/strict');
const { mkdirSync, writeFileSync, readFileSync } = require('node:fs');
const { resolve, join } = require('node:path');
const directory = resolve(process.env.RIVYTT_P01_QA || '.desktop/p01-completion/diagnostics');
const appRoot = resolve(process.env.RIVYTT_P01_APP_ROOT || '.');
const createDiagnostics = require(join(appRoot, 'desktop/diagnostics.cjs'));
mkdirSync(directory, { recursive: true });
app.setPath('userData', join(directory, 'user-data'));
const diagnostics = createDiagnostics(directory);
const page = join(directory, 'fixture.html');
writeFileSync(page, '<!doctype html><title>P01 diagnostic fixture</title><h1>Native replay and local diagnostics</h1><p>Only synthetic metadata is logged.</p><script>throw new TypeError("SYNTHETIC_SECRET C:/private https://private.invalid")</script>');
const deadline = setTimeout(() => app.exit(1), 30000);
app.whenReady().then(async () => {
  const window = new BrowserWindow({ show: true, width: 800, height: 600, webPreferences: {
    preload: join(appRoot, 'desktop/preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false,
  } });
  const evaluate = code => {
    writeFileSync(join(directory, 'progress.txt'), code);
    return window.webContents.executeJavaScript(code, true);
  };
  ipcMain.on('desktop:renderer-error', (event, input) => {
    if (event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame) diagnostics.renderer(input);
  });
  diagnostics.lifecycle('shell-start');
  try {
    await window.loadFile(page);
    window.webContents.send('desktop:conversation-changed', 'early');
    window.webContents.send('desktop:conversation-changed', 'early');
    await new Promise(resolve => setTimeout(resolve, 100));
    assert.deepEqual(await evaluate('window.received=[];window.unsubscribe=window.rivyttDesktop.onConversationChanged(id=>received.push(id));received'), ['early']);
    window.webContents.send('desktop:conversation-changed', 'live');
    await new Promise(resolve => setTimeout(resolve, 100));
    assert.deepEqual(await evaluate('received'), ['early', 'live']);
    await evaluate('unsubscribe();true');
    window.webContents.send('desktop:conversation-changed', 'remount');
    await new Promise(resolve => setTimeout(resolve, 100));
    assert.deepEqual(await evaluate('window.unsubscribe=window.rivyttDesktop.onConversationChanged(id=>received.push(id));received'), ['early', 'live', 'remount']);
    await evaluate('window.dispatchEvent(new PromiseRejectionEvent("unhandledrejection",{promise:Promise.resolve(),reason:new RangeError("SYNTHETIC_SECRET")}));for(let i=0;i<400;i++)window.dispatchEvent(new ErrorEvent("error",{error:new TypeError("flood")}));true');
    await new Promise(resolve => setTimeout(resolve, 100));
    const text = readFileSync(join(directory, 'desktop-lifecycle.jsonl'), 'utf8');
    assert.doesNotMatch(text, /SYNTHETIC_SECRET|private|https:|C:\//);
    const rows = text.trim().split('\n').map(line => JSON.parse(line));
    assert.ok(rows.some(row => row.type === 'TypeError'));
    assert.ok(rows.some(row => row.kind === 'rejection'));
    assert.equal(rows.filter(row => row.type === 'TypeError').length, 6);
    await window.loadFile(page);
    await new Promise(resolve => setTimeout(resolve, 100));
    assert.equal(await evaluate('typeof window.rivyttDesktop.onConversationChanged'), 'function');
    diagnostics.lifecycle('renderer-ready');
    writeFileSync(join(directory, 'result.json'), JSON.stringify({ passed: true, appRoot,
      phases: ['early-main-world-error', 'sandbox-replay-coalescing-live-unsubscribe-remount', 'bounded-redacted-error-rejection-flood', 'reload-recovery'], providerCalls: 0 }, null, 2));
  } catch (error) {
    writeFileSync(join(directory, 'result.json'), JSON.stringify({ passed: false, error: error.stack }, null, 2));
    process.exitCode = 1;
  } finally { clearTimeout(deadline); window.destroy(); app.exit(process.exitCode || 0); }
}).catch(error => { console.error(error); app.exit(1); });
