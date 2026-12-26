const { app, BrowserWindow, Tray, nativeImage, Menu, dialog, session, ipcMain, shell } = require('electron');
const { spawn, spawnSync } = require('node:child_process');
const { randomUUID,createHash } = require('node:crypto');
const RunStore = require('./store.cjs');
const Conversations = require('./conversations.cjs');
const createWorkspace = require('./workspace.cjs');
const { presentProfile, assertLoginIdentity } = require('./account-state.cjs');
const { existsSync, readFileSync, writeFileSync, mkdirSync, renameSync, readdirSync } = require('node:fs');
const { join, dirname } = require('node:path');
const { pathToFileURL } = require('node:url');

const previewService=require('./preview.cjs');
require('electron').protocol.registerSchemesAsPrivileged([{scheme:previewService.scheme,privileges:{standard:true,secure:true}}]);
app.setName('Rivytt');
const root = join(__dirname, '..');
const startPage = pathToFileURL(join(__dirname, 'welcome.html')).href;
const workspacePage = pathToFileURL(join(__dirname, 'renderer', 'index.html')).href;
const workspaceSmoke = Boolean(process.env.RIVYTT_DESKTOP_SMOKE && process.env.RIVYTT_WORKSPACE_SMOKE === '1');
let tray,attention='Rivytt';
function showWindow(){
  if(window&&!window.isDestroyed()){
    if(window.isMinimized())window.restore();
    window.show();window.focus();
  }
}
function keepRunning(){
  if(!tray){
    const icon=nativeImage.createFromPath(join(__dirname,'renderer','rivytt-glass.png'));
    if(icon.isEmpty())return;
    tray=new Tray(icon.resize({width:32,height:32}));
    tray.setToolTip(attention);
    tray.on('click',showWindow);
    tray.setContextMenu(Menu.buildFromTemplate([
      {label:'Open Rivytt',click:showWindow},
      {label:'Quit Rivytt…',click:()=>{
        if(dialog.showMessageBoxSync({type:'question',message:'Quit Rivytt and interrupt active tools?',buttons:['Quit','Cancel'],defaultId:1,cancelId:1})===0)app.quit();
      }}
    ]));
  }
  window.hide();
}
let core,window, runtime, origin, quitting = false, switching = false;
let selectedRepository, selectedPolicy, selectedDraft, operationBusy = false;
let runStore, login, activeSelection, conversations, activeOperation;
const selections = new Map();
const chatHosts=new Map();
const ownedChatHelpers=new Set();
let operationQuarantined=false;
let operationKind;
const operationWaiters=new Set();
const passiveOperations=new Set(['repository','chat-capabilities','context-index','context-suggest','context-preview','context-citation','context-approve','context-execution-approve']);
function retireChatHosts(){for(const entry of chatHosts.values()){clearTimeout(entry.timer);if(entry.child.connected)entry.child.send({control:'close'},()=>{});entry.retiring=true;}}
const smokeFile = process.env.RIVYTT_DESKTOP_SMOKE;
const fixtureDb = process.env.RIVYTT_DESKTOP_FIXTURE_DB;
const setupSmoke = smokeFile && process.env.RIVYTT_DESKTOP_SETUP_FIXTURE
  ? JSON.parse(readFileSync(process.env.RIVYTT_DESKTOP_SETUP_FIXTURE, 'utf8')) : undefined;
if (smokeFile) app.setPath('userData', join(dirname(smokeFile), 'smoke-user-data'));
const diagnostics = require('./diagnostics.cjs')(app.getPath('userData'), {
  enabled: process.env.RIVYTT_LOCAL_DIAGNOSTICS !== '0',
});
diagnostics.lifecycle('shell-start');
const node = app.isPackaged ? join(root, 'runtime', 'node.exe') : process.env.RIVYTT_NODE_EXECUTABLE || 'C:\\Program Files\\nodejs\\node.exe';

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (window) { if (window.isMinimized()) window.restore(); window.show(); window.focus(); } });
  app.whenReady().then(start).catch(error => { dialog.showErrorBox('Rivytt could not start', error.message); app.quit(); });
}

function permitted(url) {
  try { return url === startPage || url === workspacePage || (origin && new URL(url).origin === origin); } catch { return false; }
}

async function closeRuntime() {
  const child = runtime;
  runtime = undefined;
  if (!child || child.exitCode !== null) return;
  await new Promise(resolve => {
    const timer = setTimeout(() => { child.kill(); resolve(); }, 5000);
    child.once('exit', () => { clearTimeout(timer); resolve(); });
    if (child.connected) child.send('close');
    else child.kill();
  });
}

async function open(kind, path, title, embedded = false) {
  if (embedded && runtime?.exitCode === null && activeSelection?.kind === kind && activeSelection?.path === path) return;
  if (switching) return;
  switching = true;
  try {
    if (!existsSync(node)) throw new Error('Node.js 26 was not found. Set RIVYTT_NODE_EXECUTABLE or use the portable app.');
    // Validate the new selection before closing the previous runtime.
    const child = spawn(node, [join(__dirname, 'runtime.mjs'), kind, path], {
      cwd: root, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe', 'ipc'], env: {
        ...process.env, ELECTRON_RUN_AS_NODE: undefined, NODE_OPTIONS: undefined,
      } });
    let diagnostics = '';
    child.stderr.on('data', data => { diagnostics = (diagnostics + data).slice(-4096); });
    const address = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { child.kill(); reject(new Error('The selected runtime did not start within 20 seconds.')); }, 20000);
      child.once('error', error => { clearTimeout(timer); reject(error); });
      child.once('exit', () => { clearTimeout(timer); reject(new Error(diagnostics || 'The selected runtime could not open.')); });
      child.once('message', message => {
        clearTimeout(timer);
        if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(message?.url ?? '')) { child.kill(); reject(new Error('Invalid runtime address')); }
        else resolve(message.url);
      });
    });
    await closeRuntime();
    runtime = child;
    origin = address;
    child.on('message',message=>{
      if(child===runtime&&message?.changed&&!window.isDestroyed())window.webContents.send('desktop:conversation-changed','!runtime');
    });
    child.once('exit', () => {
      if (runtime !== child || quitting) return;
      runtime = undefined;
      origin = undefined;
      void window.loadFile(join(__dirname, smokeFile && !workspaceSmoke ? 'welcome.html' : 'renderer/index.html'));
      dialog.showErrorBox('Runtime stopped', 'Reopen the database or Git run from the File menu. Active workers retain their durable state.');
    });
    if (!embedded) await window.loadURL(address);
    activeSelection = { kind, path };
    runStore.remember(kind, path, title);
    const settings = join(app.getPath('userData'), 'last-selection.json');
    const temporary = settings + '.tmp';
    writeFileSync(temporary, JSON.stringify({ kind, path }));
    renameSync(temporary, settings);
    window.setTitle('Rivytt');
  } finally { switching = false; }
}

async function choose(kind) {
  try {
    const result = kind === 'db' ? await dialog.showOpenDialog(window, {
      title: 'Open Rivytt scheduler database', properties: ['openFile'],
      filters: [{ name: 'SQLite database', extensions: ['sqlite', 'db'] }],
    }) : await dialog.showOpenDialog(window, { title: 'Open Rivytt Git run directory', properties: ['openDirectory'] });
    if (!result.canceled) await open(kind, result.filePaths[0]);
    return !result.canceled;
  } catch (error) { dialog.showErrorBox('Could not open run', error.message); return false; }
}

async function operation(message,options={}) {
  while(operationBusy&&(passiveOperations.has(message.action)||passiveOperations.has(operationKind))){
    if(operationWaiters.size>=32)throw new Error('Too many pending connection checks');
    await new Promise((resolve,reject)=>{
      const entry={capability:passiveOperations.has(message.action),resolve:()=>{options.signal?.removeEventListener('abort',abort);resolve();}};
      const abort=()=>{operationWaiters.delete(entry);reject(new Error('Request interrupted before provider dispatch'));};
      operationWaiters.add(entry);options.signal?.addEventListener('abort',abort,{once:true});if(options.signal?.aborted)abort();
    });
  }
  if(options.signal?.aborted)throw new Error('Request interrupted before provider dispatch');
  if(operationQuarantined)throw new Error('Provider shutdown could not be confirmed. Restart Rivytt before another operation.');
  if (operationBusy) throw new Error('Another desktop operation is still running');
  operationBusy = true;
  operationKind=message.action;
  const started=performance.now(),stages=[];
  const persistent=['chat','chat-capabilities'].includes(message.action)&&Boolean(message.sessionId&&message.profile);
  const hostKey=persistent?createHash('sha256').update(JSON.stringify({session:message.sessionId,profile:message.profile})).digest('hex'):undefined;
  try {
    if (persistent) {
      try {
        await require('./session-retirement.cjs')(chatHosts, message.sessionId, hostKey);
        if (!chatHosts.has(hostKey) && chatHosts.size >= 4) {
          await require('./session-retirement.cjs')(chatHosts, chatHosts.values().next().value.sessionId);
        }
      }
      catch (error) { if (error.quarantined) operationQuarantined = true; throw error; }
      if (operationQuarantined) throw new Error('Previous provider shutdown could not be confirmed. Restart Rivytt.');
    }
    return await new Promise((resolve, reject) => {
      let entry=hostKey?chatHosts.get(hostKey):undefined;
      if(entry&&(entry.child.exitCode!==null||!entry.child.connected)){clearTimeout(entry.timer);chatHosts.delete(hostKey);entry=undefined;}
      if(entry)clearTimeout(entry.timer);
      const child = entry?.child||spawn(node, [join(__dirname, 'operation.mjs')], { cwd: root, windowsHide: true,
        stdio: ['ignore', 'ignore', 'ignore', 'ipc'], env: { ...process.env, RIVYTT_CHECK_LEASES:join(app.getPath("userData"),"check-leases"), NODE_OPTIONS: undefined, ELECTRON_RUN_AS_NODE: undefined } });
      if(hostKey&&!entry){
        child.on('error',()=>{});
        ownedChatHelpers.add(child);child.once('exit',()=>ownedChatHelpers.delete(child));
        child.on('message',response=>{if(response?.retired&&response.quarantined)operationQuarantined=true;});
        entry={child,sessionId:message.sessionId};chatHosts.set(hostKey,entry);
        child.once('exit',()=>{if(chatHosts.get(hostKey)?.child===child){clearTimeout(chatHosts.get(hostKey).timer);chatHosts.delete(hostKey);}});
      }
      let settled = false;
      activeOperation = child;
      let stopTimer;
      const abort=()=>{
        if(settled)return;
        if(child.connected)child.send({control:'cancel',traceId:message.traceId},()=>{});
        stopTimer=setTimeout(()=>{
          if(settled)return;
          if(process.platform==='win32'){
            const killer=spawn(join(process.env.SystemRoot||'C:\\Windows','System32','taskkill.exe'),['/PID',String(child.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});
            killer.once('error',()=>{operationQuarantined=true;child.kill();});
            killer.once('exit',code=>{if(code!==0)operationQuarantined=true;});
          }else child.kill();
        },message.action==='check-review'||message.action==='check-run'||message.repair||message.partner||message.template?8500:3000);
      };
      options.signal?.addEventListener('abort',abort,{once:true});
      const finish = (error, result) => {
        if (settled) return;
        settled = true;
        if (activeOperation === child) activeOperation = undefined;
        clearTimeout(timer);
        clearTimeout(stopTimer);options.signal?.removeEventListener('abort',abort);
        child.removeListener('message',onMessage);child.removeListener('error',onError);child.removeListener('close',onClose);
        if (error) {if(entry)entry.retiring=true;if(child.connected)child.send({control:'close'},()=>{});else child.kill();reject(error); }
        else {
          if(entry){entry.timer=setTimeout(()=>{entry.retiring=true;if(child.connected)child.send({control:'close'},()=>{});},5*60*1000);entry.timer.unref();}
          resolve(result);
        }
      };
      const timer = setTimeout(() => {operationQuarantined=true;finish(new Error('Desktop operation exceeded its deadline. Restart Rivytt before another operation.'));}, 240000);
      const onError=error=>finish(error),onClose=(code,signal)=>finish(new Error('Desktop operation stopped before recording a result (exit '+code+', signal '+signal+')'));
      const onMessage=response=>{
        if(response.retired){finish(new Error(response.quarantined?'Provider shutdown could not be confirmed. Restart Rivytt.':'Provider connection was closed. No automatic retry.'));return;}
        if(persistent&&response.traceId!==message.traceId)return;
        if(response.quarantined)operationQuarantined=true;
        if(response.interaction&&message.template==='vite'&&!settled){
          const {id,bundle}=response.interaction;
          void previewService.previewApp(BrowserWindow,bundle,true).catch(()=>false).then(ok=>{
            if(child.connected&&!settled)child.send({control:'interaction',id,ok},()=>{});
          });
          return;
        }
        if(response.repair){if(!options.signal?.aborted)options.onProgress?.({repair:response.repair});return;}
        if(response.session){if(!options.signal?.aborted)options.onProgress?.({session:response.session});return;}
        if(typeof response.snapshot==='string'){
          if(response.snapshot.length<=12000&&!options.signal?.aborted)options.onProgress?.({text:response.snapshot});
          return;
        }
        if(typeof response.timing==='string'){
          if(stages.length<16&&/^(worker-ready|context-ready|auth-start|auth-ready|provider-start|provider-first-frame|provider-first-text|provider-complete|response-validated)$/.test(response.timing))stages.push({stage:response.timing,ms:performance.now()-started});
          options.onProgress?.({stage:response.timing});
          return;
        }
        finish(response.error ? Object.assign(new Error(response.error),{contextInvalid:response.contextInvalid===true}) : undefined, response.result);
      };
      child.once('error',onError);child.once('close',onClose);child.on('message',onMessage);
      child.send({...message,persistent,timingEnabled:true});
      if(options.signal?.aborted)abort();
    });
  } finally {
    operationBusy = false;
    operationKind=undefined;
    const waiting=[...operationWaiters].sort((a,b)=>Number(a.capability)-Number(b.capability));operationWaiters.clear();for(const entry of waiting)entry.resolve();
    if(['chat','draft'].includes(message.action)){
      const file=join(app.getPath('userData'),'operation-timing.json');
      try{
        let rows=[];try{rows=JSON.parse(readFileSync(file,'utf8'));}catch{/* First trace. */}
        if(!Array.isArray(rows))rows=[];
        rows.push({version:1,traceId:/^[\da-f-]{36}$/i.test(message.traceId||'')?message.traceId:undefined,operation:message.action,at:Date.now(),stages,totalMs:performance.now()-started});
        writeFileSync(file+'.tmp',JSON.stringify(rows.slice(-100)),{mode:0o600});renameSync(file+'.tmp',file);
      }catch{/* Timing must never fail an operation. */}
    }
  }
}

function registerDesktopActions() {
  const profileFile = join(app.getPath('userData'), 'profiles.json');
  let profiles = {};
  try { profiles = JSON.parse(readFileSync(profileFile, 'utf8')); } catch { /* Start with an empty local registry. */ }
  const showProfiles = () => Object.entries(profiles).map(([id, value]) => presentProfile(id, value, app.getPath('userData')));
  const saveProfiles = () => {
    retireChatHosts();
    writeFileSync(profileFile + '.tmp', JSON.stringify(profiles, null, 2));
    renameSync(profileFile + '.tmp', profileFile);
  };
  const rememberProfile = verified => {
    const provider=verified.provider||'codex';
    const existing = Object.keys(profiles).find(key => profiles[key].account === verified.account&&(profiles[key].provider||'codex')===provider);
    if (!existing && Object.keys(profiles).length >= 8) throw new Error('At most eight profiles can be registered');
    const id = existing || 'login-' + randomUUID().slice(0, 8);
    profiles[id] = { ...verified, provider, name: profiles[id]?.name || (provider==='antigravity'?'Google · '+verified.email:'ChatGPT account ' + (Object.keys(profiles).length + (existing ? 0 : 1))), verifiedAt: Date.now() };
    saveProfiles();
    return showProfiles();
  };
  const handle = (name, action) => ipcMain.handle('desktop:' + name, async event => {
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame
      || ![startPage, workspacePage].includes(event.senderFrame.url)) throw new Error('Return to Home before managing projects or accounts');
    return action();
  });
  const withInput = (name, action) => ipcMain.handle('desktop:' + name, async (event, input) => {
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame
      || ![startPage, workspacePage].includes(event.senderFrame.url)) throw new Error('Return to Home before managing projects or accounts');
    if (JSON.stringify(input).length > 128 * 1024) throw new Error('Desktop input exceeds 128 KiB');
    return action(input);
  });
  handle('application-menu', () => { Menu.getApplicationMenu()?.popup({ window }); });
  withInput('window-theme', theme => {
    if (!['dark', 'light'].includes(theme)) throw new Error('Unsupported window theme');
    const color = theme === 'dark' ? '#080808' : '#2447b3';
    window.setTitleBarOverlay({ color, symbolColor: '#ffffff', height: 40 });
    window.setBackgroundColor(color);
  });
  handle('repository', async () => {
    const result = await dialog.showOpenDialog(window, { title: 'Select the project checkout', properties: ['openDirectory'] });
    if (result.canceled) return null;
    selectedRepository = result.filePaths[0];
    selectedDraft = undefined;
    return selectedRepository;
  });
  handle('profiles', showProfiles);
  handle('connect-antigravity',async()=>rememberProfile(await operation({action:'antigravity-account'})));
  handle('begin-google-login',async()=>{
    if(['waiting','verifying'].includes(login?.state))throw new Error('Finish or cancel the current sign-in');
    if(Object.keys(profiles).length>=8)throw new Error('Remove an account before adding another');
    const home=join(app.getPath('userData'),'google-login',randomUUID());mkdirSync(home,{recursive:true});
    const config=await operation({action:'antigravity-login-config',home});
    const child=spawn(config.launcher.executable,[...config.launcher.args,'login'],{cwd:home,env:config.env,windowsHide:true,shell:false,stdio:['ignore','ignore','ignore']});
    const current=login={child,provider:'antigravity',state:'waiting',url:'',code:''};
    current.timer=setTimeout(()=>{stopLogin();current.state='expired';},10*60*1000);
    child.once('error',()=>{clearTimeout(current.timer);current.state='failed';});
    child.once('close',async code=>{
      clearTimeout(current.timer);if(current.state!=='waiting')return;if(code!==0){current.state='failed';return;}current.state='verifying';
      try{while(operationBusy&&current.state==='verifying')await new Promise(resolve=>setTimeout(resolve,250));
        if(current.state!=='verifying')return;const verified=await operation({action:'antigravity-account'});
        if(current.state==='verifying'){rememberProfile(verified);current.state='complete';}
      }catch{current.state='failed';}
    });return {state:current.state};
  });
  const workspace = createWorkspace({ core, conversations, runStore, operation, open, profiles: () => profiles,
    retireContext:id=>{for(const [key,entry]of chatHosts){if(entry.sessionId===id){clearTimeout(entry.timer);entry.retiring=true;if(entry.child.connected)entry.child.send({control:'close'},()=>{});}}},
    onChange:id=>{if(!window.isDestroyed())window.webContents.send('desktop:conversation-changed',id);},
    previewApp: bundle => previewService.previewApp(BrowserWindow,bundle),
    projects: join(app.getPath('userData'), 'projects'),
    chooseProject: async () => {
      const result = await dialog.showOpenDialog(window, { title: 'Choose a project folder', properties: ['openDirectory'] });
      return result.canceled ? null : result.filePaths[0];
    },
    confirm: async (message, detail) => (await dialog.showMessageBox(window, { type: 'question', message, detail,
      buttons: ['Confirm', 'Cancel'], defaultId: 1, cancelId: 1 })).response === 0,
    request: async (path, payload) => {
      if (!origin || !/^\/api\/(?:session|runs(?:\/[a-zA-Z0-9_?=/-]+)?)$/.test(path)) throw new Error('Invalid local runtime request');
      const address = origin;
      const sessionResponse = await fetch(address + '/api/session', { signal: AbortSignal.timeout(5000) });
      const auth = await sessionResponse.json();
      if (origin !== address) throw new Error('Workspace changed; retry the action');
      const response = await fetch(address + path, { method: payload === undefined ? 'GET' : 'POST',
        signal: AbortSignal.timeout(15000), headers: { Origin: address, 'Content-Type': 'application/json', 'X-Rivytt-Control': auth.token },
        ...(payload !== undefined && { body: JSON.stringify(payload) }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Local runtime request failed'); return result;
    } });
  withInput('workspace', input => {
    if(input?.action==='attention-summary'){
      if(input.version!==1||![input.needs,input.working].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=200))throw Error('Invalid board summary');
      attention='Rivytt · '+input.needs+' need attention · '+input.working+' working';
      tray?.setToolTip(attention);return true;
    }
    return workspace({ ...input,
    ...(workspaceSmoke && setupSmoke?.proposal && input.action === 'send' && ['plan','build'].includes(input.mode) && { proposal: setupSmoke.proposal }) });});
  handle('advanced', () => window.loadFile(join(__dirname, 'welcome.html')));
  handle('readiness', () => operation({ action: 'readiness' }));
  handle('repository-info', () => {
    if (!selectedRepository) throw new Error('Choose a project folder first');
    return operation({ action: 'repository', repository: selectedRepository });
  });
  handle('recent', () => runStore.list());
  handle('open-existing', () => choose('state'));
  handle('open-database', () => choose('db'));
  withInput('open-recent', async input => {
    const row = runStore.get(input.id);
    await open(row.kind, row.path, row.title);
    return true;
  });
  withInput('rename-profile', input => {
    if (!profiles[input.id] || typeof input.name !== 'string' || !input.name.trim() || input.name.length > 60
      || /[\x00-\x1f]/.test(input.name)) throw new Error('Use an account name between 1 and 60 characters');
    profiles[input.id].name = input.name.trim(); saveProfiles(); return showProfiles();
  });
  withInput('verify-profile', async input => {
    const profile = profiles[input.id];
    if (!profile) throw new Error('Choose an existing account');
    const verified = await operation(profile.provider==='antigravity'?{action:'antigravity-account'}:{ action: 'profile', home: profile.home, credentials: profile.credentials });
    if (profile.account !== verified.account) throw new Error('This login now belongs to another account. Add it separately.');
    profiles[input.id] = { ...profile, ...verified, verifiedAt: Date.now() }; saveProfiles(); return showProfiles();
  });
  withInput('forget-profile', async input => {
    if (!profiles[input.id]) throw new Error('Choose an existing account');
    const answer = await dialog.showMessageBox(window, { type: 'question', message: 'Remove this account from Rivytt?',
      detail: 'This removes its saved selection. Existing run policies and provider sign-ins remain available.',
      buttons: ['Remove account', 'Keep account'], defaultId: 1, cancelId: 1 });
    if (answer.response === 0) { delete profiles[input.id]; saveProfiles(); }
    return showProfiles();
  });
  withInput('begin-login', async input => {
    if (login?.state === 'waiting' || login?.state === 'verifying') throw new Error('Finish or cancel the current sign-in');
    const replacing = input?.id ? profiles[input.id] : undefined;
    if (input?.id && (!replacing || replacing.provider === 'antigravity')) throw new Error('Choose an existing ChatGPT account');
    if (!replacing && Object.keys(profiles).length >= 8) throw new Error('Remove an account before adding another');
    const config = await operation({ action: 'login-config' });
    const home = join(app.getPath('userData'), 'login-profiles', randomUUID());
    mkdirSync(home, { recursive: true });
    const child = spawn(config.launcher.executable, [...config.launcher.args,
      '-c', 'forced_login_method="chatgpt"', '-c', 'cli_auth_credentials_store="file"', 'login', '--device-auth'],
    { cwd: home, windowsHide: true, shell: false, env: { ...config.env, CODEX_HOME: home }, stdio: ['ignore', 'pipe', 'pipe'] });
    const currentLogin = login = { child, provider: 'codex', accountName: replacing?.name || '', state: 'waiting', code: '', url: '', bytes: 0 };
    let output = '';
    const observe = chunk => {
      currentLogin.bytes += chunk.length;
      if (currentLogin.bytes > 16384) { stopLogin(); currentLogin.state = 'failed'; return; }
      output = (output + chunk.toString('utf8')).replace(/\x1b\[[0-9;]*m/g, '').slice(-8192);
      const code = output.match(/\b[A-Z0-9]{4,5}-[A-Z0-9]{4,5}\b/);
      if (code) currentLogin.code = code[0];
      if (output.includes('https://auth.openai.com/codex/device')) currentLogin.url = 'https://auth.openai.com/codex/device';
    };
    child.stdout.on('data', observe); child.stderr.on('data', observe);
    currentLogin.timer = setTimeout(() => { stopLogin(); currentLogin.state = 'expired'; }, 10 * 60 * 1000);
    child.once('error', () => { clearTimeout(currentLogin.timer); currentLogin.state = 'failed'; });
    child.once('close', async code => {
      clearTimeout(currentLogin.timer);
      if (currentLogin.state !== 'waiting') return;
      if (code !== 0) { currentLogin.state = 'failed'; return; }
      currentLogin.state = 'verifying';
      try {
        while (operationBusy && currentLogin.state === 'verifying') await new Promise(resolve => setTimeout(resolve, 250));
        if (currentLogin.state !== 'verifying') return;
        const verified = await operation({ action: 'profile', home, credentials: 'file' });
        assertLoginIdentity(verified, replacing?.account);
        if (currentLogin.state === 'verifying') { rememberProfile(verified); currentLogin.state = 'complete'; }
      } catch (error) { currentLogin.error = error.message.includes('different ChatGPT account') ? error.message : 'Connection could not be verified. Your saved account was not changed. Retry sign-in.'; currentLogin.state = 'failed'; }
    });
    return { state: currentLogin.state };
  });
  handle('login-status', () => ({ state: login?.state || 'idle', provider:login?.provider||'codex', accountName:login?.accountName||'', error:login?.error||'', code: login?.code || '', url: login?.url || '' }));
  handle('cancel-login', () => { stopLogin(); return true; });
  handle('login-browser', async () => {
    if (login?.state !== 'waiting' || login.url !== 'https://auth.openai.com/codex/device') throw new Error('Wait for the sign-in link');
    await shell.openExternal(login.url); return true;
  });
  withInput('backup', async input => {
    const row = runStore.get(input.id);
    const chosen = await dialog.showOpenDialog(window, { title: 'Choose where to save the backup', properties: ['openDirectory'] });
    if (chosen.canceled) return null;
    return operation({ action: 'backup', kind: row.kind, path: row.path,
      destination: join(chosen.filePaths[0], 'Rivytt-backup-' + randomUUID().slice(0, 8)) });
  });
  withInput('export', async input => {
    const row = runStore.get(input.id);
    if (row.kind !== 'state') throw new Error('Only published project runs have an exportable source snapshot');
    const result = await dialog.showSaveDialog(window, { title: 'Export verified project snapshot', defaultPath: 'Rivytt-result.zip',
      filters: [{ name: 'ZIP archive', extensions: ['zip'] }] });
    if (result.canceled) return null;
    if (existsSync(result.filePath)) throw new Error('Choose a new file. Existing exports are never overwritten.');
    return operation({ action: 'export', path: row.path, destination: result.filePath });
  });
  handle('restore', async () => {
    const chosen = await dialog.showOpenDialog(window, { title: 'Choose a Rivytt backup folder', properties: ['openDirectory'] });
    if (chosen.canceled) return null;
    const path = chosen.filePaths[0];
    const verified = await operation({ action: 'verify-backup', path });
    if(verified.kind==='scheduler'){
      const choice=await dialog.showMessageBox(window,{type:'question',message:'Where should this scheduler backup be restored?',
        detail:'Only completed, passing schedules may be restored separately. Active work and Git publication stay bound to the original location.',
        buttons:['Choose a new folder','Original location','Cancel'],defaultId:2,cancelId:2});
      if(choice.response===2)return null;
      if(choice.response===0){
        const target=await dialog.showOpenDialog(window,{title:'Choose a folder for the restored schedule',properties:['openDirectory']});
        if(target.canceled)return null;
        const destination=join(target.filePaths[0],'Rivytt-restored-'+randomUUID()+'.sqlite');
        await operation({action:'restore',path,destination,copyCompleted:true});
        runStore.remember('db',destination,'Restored schedule');
        return {restored:true};
      }
    }
    if (existsSync(verified.original)) throw new Error('The original run still exists. Restore only replaces missing state; no files were changed.');
    const approval = await dialog.showMessageBox(window, { type: 'question', message: 'Restore this verified backup?',
      detail: verified.files + ' files will return to ' + verified.original + '. Git publication will require fresh approval.',
      buttons: ['Restore backup', 'Cancel'], defaultId: 1, cancelId: 1 });
    if (approval.response !== 0) return null;
    await operation({ action: 'restore', path, destination: verified.original });
    const kind = verified.kind === 'git' ? 'state' : 'db';
    runStore.remember(kind, verified.original, 'Restored run');
    return { restored: true };
  });
  handle('import-profiles', async () => {
    const candidates = [
      { home: process.env.CODEX_HOME || join(app.getPath('home'), '.codex'), credentials: 'auto' },
      { home: join(process.env.LOCALAPPDATA || app.getPath('userData'), 'Rivytt', 'codex-fixture-secondary'), credentials: 'file' },
    ];
    for (const candidate of candidates) {
      if (!existsSync(candidate.home)) continue;
      const verified = await operation({ action: 'profile', ...candidate });
      rememberProfile(verified);
    }
    const temp = profileFile + '.tmp';
    writeFileSync(temp, JSON.stringify(profiles, null, 2));
    renameSync(temp, profileFile);
    return showProfiles();
  });
  handle('add-profile', async () => {
    const result = await dialog.showOpenDialog(window, { title: 'Select a signed-in Codex home directory', properties: ['openDirectory'],
      defaultPath: process.env.CODEX_HOME || join(app.getPath('home'), '.codex') });
    if (result.canceled) return null;
    const choice = await dialog.showMessageBox(window, { type: 'question', title: 'Codex credential storage',
      message: 'Which credential store does this signed-in profile use?', buttons: ['File', 'Automatic / OS credential store', 'Cancel'], cancelId: 2 });
    if (choice.response === 2) return null;
    const verified = await operation({ action: 'profile', home: result.filePaths[0], credentials: choice.response === 0 ? 'file' : 'auto' });
    rememberProfile(verified);
    const temp = profileFile + '.tmp';
    writeFileSync(temp, JSON.stringify(profiles, null, 2));
    renameSync(temp, profileFile);
    return showProfiles();
  });
  withInput('draft', async input => {
    if (!selectedRepository) throw new Error('Select a repository first');
    if (typeof input.goal !== 'string' || !input.goal.trim() || input.goal.length > 4096) throw new Error('Enter a request up to 4096 characters');
    if (!input.proposal && !profiles[input.profile]) throw new Error('Choose a verified login or import a proposal');
    selectedDraft = undefined;
    const projects = join(app.getPath('userData'), 'projects');
    const result = await operation({ action: 'draft', repository: selectedRepository, goal: input.goal, scope: input.scope,
      selection: input.selection, proposal: input.proposal, profile: profiles[input.profile], projects });
    selectedDraft = result.plan ? result : undefined;
    return { base: result.base, plan: result.plan, intents: result.intents, questions: result.questions };
  });
  handle('submit-draft', async () => {
    if (!selectedDraft) throw new Error('Create and review a valid draft first');
    const confirmation = await dialog.showMessageBox(window, { type: 'question', title: 'Create isolated run',
      message: 'Approve this draft and create its private Git run?', detail: 'Creation runs the approved baseline checks in a private copy. Choose Start work afterward to execute the plan.',
      buttons: ['Create run', 'Cancel'], cancelId: 1, defaultId: 1 });
    if (confirmation.response !== 0) return null;
    const title = selectedDraft.request;
    const result = await operation({ action: 'submit-draft', file: selectedDraft.file, directory: selectedDraft.directory });
    selectedDraft = undefined;
    await open('state', result.directory, title);
    return { runId: result.runId };
  });
  handle('policy', async () => {
    const result = await dialog.showOpenDialog(window, { title: 'Choose the trusted scheduler policy', properties: ['openFile'], filters: [{ name: 'Policy JSON', extensions: ['json'] }] });
    if (result.canceled) return null;
    selectedPolicy = result.filePaths[0];
    return selectedPolicy;
  });
  withInput('submit-schedule', async input => {
    if (!selectedPolicy || !input.plan || !Array.isArray(input.plan.tasks)) throw new Error('Choose a policy and supply a task graph');
    const result = await dialog.showSaveDialog(window, { title: 'Create scheduler database', defaultPath: join(app.getPath('userData'), 'jobs.sqlite'),
      filters: [{ name: 'SQLite database', extensions: ['sqlite'] }] });
    if (result.canceled) return null;
    if (existsSync(result.filePath)) throw new Error('Choose a new database path');
    const confirmation = await dialog.showMessageBox(window, { type: 'question', title: 'Approve scheduler plan',
      message: 'Create a run with ' + input.plan.tasks.length + ' tasks using the selected policy?',
      detail: 'Review the exact tasks, checks, profile assignments and trusted commands before continuing.',
      buttons: ['Create run', 'Cancel'], cancelId: 1, defaultId: 1 });
    if (confirmation.response !== 0) return null;
    const resultRun = await operation({ action: 'submit-schedule', database: result.filePath, policyFile: selectedPolicy, plan: input.plan, profiles });
    await open('db', result.filePath);
    return { runId: resultRun.runId };
  });
}

async function start() {
  mkdirSync(app.getPath('userData'), { recursive: true });
  core=require('./core-supervisor.cjs')(node,app.getPath('userData'),paused=>{
    if(window&&!window.isDestroyed())window.webContents.send('desktop:conversation-changed',paused?'!core-paused':'!core-restarting');
  });
  runStore = new RunStore(join(app.getPath('userData'), 'recent-runs.json'));
  conversations = new Conversations(join(app.getPath('userData'), 'conversations-v1.json'));
  for (const row of conversations.rows.filter(item => item.pendingSubmission && !item.run)) {
    const path = row.pendingSubmission.path;
    try {
      const recovered = await operation({ action: 'run-info', path });
      if (row.pendingSubmission.planHash && (recovered.planHash !== row.pendingSubmission.planHash || recovered.base !== row.pendingSubmission.base)) throw new Error('Recovered submission does not match the approved plan');
      const remembered = runStore.remember('state', path, row.title);
      row.run = { kind: 'state', path, runId: recovered.runId, historyId: remembered.id };
      if (row.pendingSubmission.folderDirectory) row.folderRun = row.pendingSubmission.folderDirectory;
      conversations.message(row, 'system', 'Recovered the approved private run after an interrupted submission. Choose Start work to continue.', 'run');
    } catch {
      row.draft = undefined; row.revision++;
      conversations.message(row, 'system', 'Private run creation was interrupted before a valid submission. Prepare a fresh plan; your checkout is preserved.', 'notice');
    }
    delete row.pendingSubmission; conversations.save();
  }
  ipcMain.handle('desktop:home', async event => {
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame || !permitted(event.senderFrame.url)) throw new Error('Invalid desktop caller');
    selectedDraft = undefined;
    await window.loadFile(join(__dirname, smokeFile && !workspaceSmoke ? 'welcome.html' : 'renderer/index.html'));
  });
  registerDesktopActions();
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.on('will-download', event => event.preventDefault());
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    const localFiles = ['welcome.html', 'setup.js', 'setup.css'].map(name => pathToFileURL(join(__dirname, name)).href);
    const collect = directory => { if (existsSync(directory)) for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name); if (entry.isDirectory()) collect(path); else localFiles.push(pathToFileURL(path).href);
    } };
    collect(join(__dirname, 'renderer'));
    callback({ cancel: !(localFiles.includes(details.url) || (origin && details.url.startsWith(origin + '/'))) });
  });
  window = new BrowserWindow({ title: 'Rivytt', width: 1400, height: 950, minWidth: 760, minHeight: 600,
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#080808', symbolColor: '#ffffff', height: 40 },
    autoHideMenuBar: true,
    backgroundColor: '#1b339a', show: !smokeFile, webPreferences: {
      nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true, webviewTag: false,
      backgroundThrottling: !smokeFile,
      offscreen: workspaceSmoke,
      preload: join(__dirname, 'preload.cjs'),
    } });
  diagnostics.lifecycle('shell-ready');
  ipcMain.on('desktop:renderer-error', (event, input) => {
    if (event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame &&
        [workspacePage, startPage].includes(event.senderFrame.url)) diagnostics.renderer(input);
  });
  window.webContents.on('did-finish-load', () => diagnostics.lifecycle('renderer-ready'));
  window.webContents.on('render-process-gone', () => diagnostics.lifecycle('renderer-gone'));
  window.on('unresponsive', () => diagnostics.lifecycle('renderer-unresponsive'));
  window.webContents.setWindowOpenHandler(({url}) => {
    if (window.webContents.getURL() === workspacePage && /^https?:\/\//i.test(url)) {
      void shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => { if (!permitted(url)) event.preventDefault(); });
  window.webContents.on('will-redirect', (event, url) => { if (!permitted(url)) event.preventDefault(); });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'File', submenu: [
      { label: 'Conversation workspace', accelerator: 'CmdOrCtrl+N', click: () => void window.loadFile(join(__dirname, 'renderer/index.html')) },
      { label: 'Advanced setup…', accelerator: 'CmdOrCtrl+Shift+N', click: () => { selectedDraft = undefined; void window.loadFile(join(__dirname, 'welcome.html')); } },
      { label:'Export diagnostic summary…',click:async()=>{
        const result=await dialog.showSaveDialog(window,{title:'Save version and event counts only',defaultPath:'rivytt-diagnostics.json'});
        if(result.canceled||!result.filePath)return;
        try{
          const summary={...diagnostics.summary(),rivytt:app.getVersion(),electron:process.versions.electron,platform:process.platform,arch:process.arch};
          writeFileSync(result.filePath,JSON.stringify(summary,null,2),{flag:'wx',mode:0o600});
        }catch{dialog.showErrorBox('Export unavailable','Choose a new filename in a writable folder. Existing files are preserved.');}
      }},
      { label: 'Show local diagnostics', click: () => shell.showItemInFolder(join(app.getPath('userData'), 'desktop-lifecycle.jsonl')) },
      { label: 'Open scheduler database…', accelerator: 'CmdOrCtrl+O', click: () => void choose('db') },
      { label: 'Open Git run…', accelerator: 'CmdOrCtrl+Shift+O', click: () => void choose('state') },
      { type: 'separator' },
      { label: 'Quit Rivytt', accelerator: 'CmdOrCtrl+Q', click: () => app.quit() },
    ] },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'togglefullscreen' }] },
  ]));
  window.setMenuBarVisibility(false);
  window.on('show',()=>{tray?.destroy();tray=undefined;});
  window.on('close',event=>{
    if(quitting||smokeFile||(!operationBusy&&!runtime))return;
    const index=dialog.showMessageBoxSync(window,{type:'question',message:'Keep Rivytt running?',
      detail:'Keep work running in the background and reopen from the Rivytt shortcut. Quitting interrupts active tools. Uncertain operations need inspection.',
      buttons:['Keep running','Quit Rivytt','Cancel'],defaultId:0,cancelId:2});
    if(index!==1){event.preventDefault();if(index===0)keepRunning();}
  });
  window.on('closed', () => app.quit());
  await window.loadFile(join(__dirname, smokeFile && !workspaceSmoke ? 'welcome.html' : 'renderer/index.html'));
  if(smokeFile&&workspaceSmoke&&setupSmoke?.ux){await require('./ux-smoke.cjs')({window,smokeFile,setupSmoke,conversations,app,dialog});return;}
  if(smokeFile&&workspaceSmoke&&setupSmoke?.repairDemo){await require('./repair-smoke.cjs')({window,smokeFile,app,dialog,kind:setupSmoke.kind,id:setupSmoke.id});return;}
  if(smokeFile&&workspaceSmoke&&setupSmoke?.restrictedCheck){await require('./check-smoke.cjs')({window,smokeFile,app,positive:setupSmoke.positive,core,trayCheck:()=>{keepRunning();if(!tray)throw Error('Missing background controls');showWindow();},recovery:setupSmoke.recovery,task:conversations.rows[0]?.id});return;}
  if(smokeFile&&workspaceSmoke&&setupSmoke?.p03){await require('./p03-smoke.cjs')({window,smokeFile,setupSmoke,conversations,app});return;}
  if(smokeFile&&workspaceSmoke&&setupSmoke?.p02){await require('./p02-smoke.cjs')({window,smokeFile,setupSmoke,conversations,app,chatHosts});return;}
  if (smokeFile && workspaceSmoke) { await require('./workspace-smoke.cjs')({ window, dialog, smokeFile, setupSmoke, conversations, closeRuntime, app }); return; }
  if (smokeFile) {
    try {
      const captureWarnings = [];
      const snapshot = async suffix => {
        let timer;
        try {
          const image = await Promise.race([window.webContents.capturePage(), new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('Hidden-window capture exceeded five seconds')), 5000);
          })]);
          writeFileSync(smokeFile + suffix, image.toPNG());
        } catch (error) { captureWarnings.push({ view: suffix, reason: error.message }); }
        finally { clearTimeout(timer); }
      };
      const evaluate = code => window.webContents.executeJavaScript(code);
      const waitFor = async expression => {
        for (let attempt = 0; attempt < 180; attempt++) {
          if (await evaluate(expression)) return;
          await new Promise(resolve => setTimeout(resolve, 250));
        }
        throw new Error('Guided interface did not reach its expected state: ' + expression);
      };
      if (setupSmoke?.guided) {
        await waitFor('document.querySelector("#new-task") && !document.querySelector("[data-view=home]").hidden');
        await snapshot('.home.png');
        window.setSize(800, 900);
        await new Promise(resolve => setTimeout(resolve, 200));
        if (await evaluate('document.documentElement.scrollWidth > innerWidth')) throw new Error('Narrow layout overflows');
        await snapshot('.narrow.png');
        window.setSize(1400, 950);
      }
      if (setupSmoke) {
        if (setupSmoke.importProfiles) {
          const imported = await window.webContents.executeJavaScript('window.rivyttDesktop.importProfiles()');
          if (imported.length !== 2) throw new Error('Expected both distinct login profiles');
        }
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [setupSmoke.repository] });
        dialog.showMessageBox = async () => ({ response: 0 });
        if (setupSmoke.guided) {
          const accounts = await evaluate('window.rivyttDesktop.profiles()');
          if (accounts.length) {
            await evaluate('window.rivyttDesktop.renameProfile(' + JSON.stringify(accounts[0].id) + ', "Fixture primary")');
            if (!(await evaluate('window.rivyttDesktop.profiles()')).some(row => row.name === 'Fixture primary')) throw new Error('Account rename was not persisted');
          }
          await evaluate('document.querySelector("#new-task").click(); document.querySelector("#project-next").click(); true');
          if (!(await evaluate('document.querySelector("#status").classList.contains("error")'))) throw new Error('Missing project was not explained');
          await evaluate('document.querySelector("#repository").click(); true');
          await waitFor('!document.querySelector("#repository").disabled');
          await evaluate('document.querySelector("#project-next").click(); document.querySelector("#files-next").click(); true');
          if (!(await evaluate('document.querySelector("#status").classList.contains("error")'))) throw new Error('Empty scope was not explained');
          await evaluate(`for (const group of ['write-files','check-files']) for (const label of document.getElementById(group).querySelectorAll('label')) {
            if (group === 'check-files' || ['api.mjs','web.mjs'].includes(label.textContent)) label.querySelector('input').click();
          }
          document.getElementById('new-files').value = 'notes.txt';
          document.getElementById('files-next').click();
          document.getElementById('goal').value = 'Update the item count and label.'; true`);
          await evaluate('document.getElementById("proposal").value = ' + JSON.stringify(JSON.stringify(setupSmoke.proposal)) + '; document.getElementById("draft").click(); true');
          await waitFor('!document.querySelector("#draft").disabled');
          if (!(await evaluate('!document.querySelector("[data-step=\\"3\\"]").hidden && document.querySelectorAll(".plan-task").length === 3'))) throw new Error('Guided preview did not render three tasks');
          await new Promise(resolve => setTimeout(resolve, 400));
          await snapshot('.plan.png');
          await evaluate('document.querySelector("#submit-draft").click(); true');
        } else {
          await evaluate('window.rivyttDesktop.chooseRepository()');
          const created = await evaluate('window.rivyttDesktop.draft(' + JSON.stringify({
            goal: 'Update the item count and label.', scope: setupSmoke.scope, proposal: setupSmoke.proposal,
          }) + ')');
          if (!created.plan || created.plan.tasks.length !== 3) throw new Error('Desktop draft validation failed');
          await evaluate('void window.rivyttDesktop.submitDraft(); true');
        }
      } else {
        if (!fixtureDb) throw new Error('Smoke run requires a fixture database');
        await open('db', fixtureDb);
      }
      let result;
      for (let attempt = 0; attempt < 180; attempt++) {
        try {
          result = await window.webContents.executeJavaScript("({title:document.title,nodes:document.querySelectorAll('.node').length,hasNode:typeof require!=='undefined'})");
          if (result.nodes === 3) break;
        } catch { /* The project workflow navigates to its newly created run. */ }
        await new Promise(resolve => setTimeout(resolve, 250));
      }
      if (!result || result.hasNode || result.nodes !== 3) throw new Error('Desktop renderer verification failed');
      const guarded = await window.webContents.executeJavaScript('window.rivyttDesktop.profiles().then(() => false, () => true)');
      if (!guarded) throw new Error('Desktop management IPC allowed a dashboard caller');
      const preferences = window.webContents.getLastWebPreferences();
      if (!preferences.sandbox || !preferences.contextIsolation || preferences.nodeIntegration || permitted('https://example.com')) {
        throw new Error('Desktop isolation verification failed');
      }
      await snapshot('.png');
      if (setupSmoke?.guided) {
        if (!(await evaluate('document.querySelectorAll(".task-row").length === 3 && document.querySelector("#next-action").textContent.length > 20'))) throw new Error('Plain-language run overview missing');
        if (setupSmoke.execute) {
          await evaluate('document.querySelector("[data-action=start]").click(); true');
          await waitFor('document.querySelectorAll(".task-row .done").length === 3 && !document.querySelector("[data-action=start]").disabled');
          for (const task of ['api', 'web', 'notes']) {
            await evaluate('document.querySelector("[data-task=' + task + ']").click(); document.querySelector("#inspection button").click(); true');
            await waitFor('document.querySelector("#inspection textarea") !== null');
            await evaluate(`document.querySelector('#inspection input').value = 'Independent native fixture';
              document.querySelector('#inspection textarea').value = 'Checked the exact fixture diff against the item count and label requirements.';
              [...document.querySelectorAll('#inspection button')].find(button => button.textContent === 'Approve review').click(); true`);
            await waitFor('document.querySelector("#inspection textarea") === null');
          }
          await evaluate('document.querySelector("[data-action=start]").click(); true');
          await waitFor('[...document.querySelectorAll("#approval-content button")].some(button => button.textContent === "Approve private publication") && !document.querySelector("[data-action=start]").disabled');
          await evaluate('[...document.querySelectorAll("#approval-content button")].find(button => button.textContent === "Approve private publication").click(); true');
          await waitFor('document.querySelector("#notice").textContent === "Publication approval recorded." && !document.querySelector("[data-action=start]").disabled');
          await evaluate('document.querySelector("[data-action=start]").click(); true');
          await waitFor('document.querySelector("#next-title").textContent === "Work verified"');
          await new Promise(resolve => setTimeout(resolve, 400));
          await snapshot('.published.png');
        }
        await evaluate('document.querySelector("#desktop-home").click(); true');
        await waitFor('document.querySelector("#recent .run-row") !== null');
        const rows = await evaluate('window.rivyttDesktop.recent()');
        if (!rows.some(row => row.title === 'Update the item count and label.')) throw new Error('Created project missing from history');
        await evaluate('void window.rivyttDesktop.openRecent(' + JSON.stringify(rows[0].id) + '); true');
        await waitFor('document.querySelectorAll(".task-row").length === 3');
      }
      writeFileSync(smokeFile, JSON.stringify({ passed: true, packaged: app.isPackaged, isolationVerified: true, ipcGuarded: guarded,
        projectCreation: Boolean(setupSmoke), guidedSetup: Boolean(setupSmoke?.guided), historyReopened: Boolean(setupSmoke?.guided),
        reviewedAndPublished: Boolean(setupSmoke?.execute),
        captureWarnings,
        nativeMenus: Menu.getApplicationMenu().items.map(item => item.label), ...result }, null, 2));
    } catch (error) {
      writeFileSync(smokeFile, JSON.stringify({ passed: false, reason: error.message }));
      process.exitCode = 1;
    } finally { await closeRuntime(); app.exit(process.exitCode || 0); }
    return;
  }
  // Start at Home. Recent runs remain explicit selections, including after an interrupted session.
  /* Leave the welcome screen available for a fresh selection. */
}

function stopLogin() {
  if (!login) return;
  clearTimeout(login.timer);
  if (['waiting', 'verifying'].includes(login.state)) {
    login.state = 'cancelled';
    if (login.child?.pid && login.child.exitCode === null) {
      if (process.platform === 'win32') spawnSync(join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe'),
        ['/PID', String(login.child.pid), '/T', '/F'], { windowsHide: true, timeout: 5000, stdio: 'ignore' });
      else login.child.kill();
    }
  }
}

app.on('before-quit', event => {
  if (quitting) return;
  diagnostics.lifecycle('shell-quit');
  event.preventDefault();
  quitting = true;
  tray?.destroy();tray=undefined;
  core?.close();
  stopLogin();
  for(const entry of chatHosts.values())clearTimeout(entry.timer);
  for(const child of ownedChatHelpers){
    if(child.pid&&child.exitCode===null){
      if(process.platform==='win32')spawnSync(join(process.env.SystemRoot||'C:\\Windows','System32','taskkill.exe'),['/PID',String(child.pid),'/T','/F'],{windowsHide:true,timeout:5000,stdio:'ignore'});
      else child.kill();
    }
  }
  chatHosts.clear();
  if (activeOperation?.pid && activeOperation.exitCode === null) {
    if (process.platform === 'win32') spawnSync(join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe'),
      ['/PID', String(activeOperation.pid), '/T', '/F'], { windowsHide: true, timeout: 5000, stdio: 'ignore' });
    else activeOperation.kill();
  }
  void closeRuntime().finally(() => app.quit());
});
