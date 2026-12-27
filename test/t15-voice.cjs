// Electron-only isolated media fixture. Synthetic device required. Never opens a real microphone.
const {app,BrowserWindow,protocol}=require('electron');
const {mkdtempSync,writeFileSync}=require('node:fs');
const {resolve,join}=require('node:path');
const assert=require('node:assert/strict');
const dir=mkdtempSync(resolve('.desktop/t15-mic-'));
console.log(dir);
app.setPath('userData',dir);
app.commandLine.appendSwitch('use-fake-device-for-media-stream');
protocol.registerSchemesAsPrivileged([{scheme:'rivytt-voice',privileges:{standard:true,secure:true,supportFetchAPI:true}}]);
const delay=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const parent=new BrowserWindow({show:false});
 const {voiceService}=require('../desktop/voice.cjs');
 const glossary=process.argv.includes('--glossary');
 const installed=glossary?await require('../desktop/voice-model.cjs').modelStore(process.env.RIVYTT_MODEL_DIR).load():null;
 if(glossary)assert.ok(installed,'Install the verified model with Voice setup before this separate trial.');
 const voice=voiceService(parent,{load:async()=>installed||Buffer.from('placeholder')});
 const watchdog=setTimeout(()=>app.exit(2),45000);
 async function open(mode='record'){
   const completion=voice.command('open');
   await delay(75);
   const child=parent.getChildWindows()[0];
   assert.ok(child);
   const run=code=>child.webContents.executeJavaScript(code,true);
   const wait=async code=>{
     for(let i=0;i<120;i++){
       if(await run('Boolean('+code+')'))return;
       await delay(60);
     }
     throw Error('Timed out '+code+' '+await run('document.querySelector("#status")?.textContent'));
   };
   await wait('document.querySelector("#talk:enabled")');
   assert.equal(await run('crossOriginIsolated && !window.rivyttDesktop && !window.require'),true);
   if(mode==='denied')await run('navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException("Denied","NotAllowedError")};true');
   if(mode==='silence')await run('window.ctx=new AudioContext();navigator.mediaDevices.getUserMedia=async()=>{const dest=ctx.createMediaStreamDestination(),source=ctx.createConstantSource();source.offset.value=0;source.connect(dest);source.start();await ctx.resume();return dest.stream;};true');
   if(mode==='speech'){
     // Generate the fixed test WAV in memory. No microphone or audio file.
     const wav=require('node:child_process').execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
       "Add-Type -AssemblyName System.Speech; $m=New-Object System.IO.MemoryStream; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SetOutputToWaveStream($m); $s.Speak('Explain how the expense filter works in the project. Do not edit any files.'); $s.SetOutputToNull(); [Convert]::ToBase64String($m.ToArray())"
     ],{windowsHide:true,encoding:'utf8',maxBuffer:2000000}).trim();
     await run('window.ctx=new AudioContext();navigator.mediaDevices.getUserMedia=async()=>{const dest=ctx.createMediaStreamDestination(),source=ctx.createBufferSource();source.buffer=await ctx.decodeAudioData(Uint8Array.from(atob('+JSON.stringify(wav)+'),x=>x.charCodeAt(0)).buffer);source.connect(dest);await ctx.resume();source.start(.2+ctx.currentTime);source.onended=()=>setTimeout(()=>window.dispatchEvent(new KeyboardEvent("keyup",{code:"Space"})),200);return dest.stream;};true');
   }
   await run('window.dispatchEvent(new KeyboardEvent("keydown",{code:"Space"}));true');
   if(mode==='denied'){
     await wait('document.querySelector("#status").textContent.includes("unavailable")');
     voice.cancel();assert.equal(await completion,'');return;
   }
   await wait('document.querySelector("#status").textContent.includes("Recording")');
   await delay(450);
   if(mode==='silence'){
     await run('window.dispatchEvent(new KeyboardEvent("keyup",{code:"Space"}));true');
     await wait('document.querySelector("#status").textContent.includes("No speech")');
     voice.cancel();assert.equal(await completion,'');return;
   }
   return {completion,child,run};
 }
 if(glossary){
   const speech=await open('speech');
   const text=await speech.completion;
   console.log('Synthetic glossary result',text);
   for(const term of ['expense','filter','project','not','edit','files'])assert.ok(text.toLowerCase().includes(term),term);
   app.exit(0);return;
 }
 await open('denied');await open('silence');
 const recording=await open();
 writeFileSync(join(dir,'recording.png'),(await recording.child.webContents.capturePage()).toPNG());
 await recording.run('document.querySelector("#cancel").click();true').catch(()=>{});
 assert.equal(await recording.completion,'');
 const next=await open();next.run('window.dispatchEvent(new Event("blur"));true').catch(()=>{});
 assert.equal(await next.completion,'');
 const swapped=await open();
 // Hold decoding in the fixture, then change tasks while processing is pending.
 await swapped.run('OfflineAudioContext.prototype.decodeAudioData=()=>new Promise(()=>{});window.dispatchEvent(new KeyboardEvent("keyup",{code:"Space"}));true');
 assert.match(await swapped.run('document.querySelector("#status").textContent'),/Transcribing/);
 voice.cancel();assert.equal(await swapped.completion,'');
 assert.equal(swapped.child.isDestroyed(),true);
 const final=await open();
 await final.run('window.dictation.finish("First transcript");window.dictation.finish("Duplicate");true').catch(()=>{});
 assert.equal(await final.completion,'First transcript');
 const last=await open();parent.destroy();
 assert.equal(await last.completion,'');
 clearTimeout(watchdog);
 console.log('WASM ready, denied, silence, cancel, blur, task change during decode, duplicate and close passed.');
 app.exit(0);
}).catch(e=>{console.error(e);app.exit(1);});
