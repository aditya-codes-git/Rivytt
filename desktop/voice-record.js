const talk=document.querySelector('#talk'),status=document.querySelector('#status');
let live=true,stream,recorder,start,timer,engine,held=false,opening=false;
const show=text=>{status.textContent=text;};
function stop(){
  clearInterval(timer);
  stream?.getTracks().forEach(track=>track.stop());
  stream=undefined;
}
function finish(text=''){
  if(!live)return;
  live=false;stop();window.dictation.finish(text);
}
function fail(message){
  stop();held=false;talk.disabled=true;show(message);
}
function report(line){
  if(!live||!line.startsWith('remotion_final:'))return;
  try{
    const result=JSON.parse(line.slice('remotion_final:'.length));
    const text=result.transcription.map(item=>item.text).join('').trim();
    if(!text||/^\[.*\]$/.test(text)||text.length>4096)return fail('No usable transcript. Cancel and try a shorter phrase.');
    finish(text);
  }catch{fail('Could not read transcript. Cancel and try again.');}
}
async function transcribe(parts){
  if(!live)return;
  try{
    show('Transcribing on this computer…');
    const ctx=new OfflineAudioContext(1,16000,16000);
    const audio=await ctx.decodeAudioData(await new Blob(parts).arrayBuffer());
    parts.length=0;
    const pcm=audio.getChannelData(0);
    if(!live)return;
    let energy=0;
    for(const sample of pcm)energy+=sample*sample;
    if(pcm.length<5600||energy/pcm.length<0.000004)return fail('No speech detected. Cancel and try again.');
    if(pcm.length>31*16000)return fail('Recording too long. Try a shorter phrase.');
    engine.full_default('tiny.en.bin',pcm,'tiny.en','en',Math.min(4,navigator.hardwareConcurrency||1),false);
  }catch{fail('Unable to transcribe. Cancel and try again.');}
}
function release(){
  if(!held)return;
  held=false;
  if(!recorder){stop();show('Hold until recording begins.');return;}
  talk.disabled=true;
  if(recorder.state==='recording')recorder.stop();
  stop();
}
async function begin(){
  if(held||opening||talk.disabled||!live)return;
  held=true;opening=true;show('Opening microphone…');
  try{
    const media=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
    if(!held||!live){media.getTracks().forEach(track=>track.stop());return;}
    stream=media;
    const parts=[];
    recorder=new MediaRecorder(stream,{mimeType:'audio/webm;codecs=opus'});
    recorder.ondataavailable=e=>parts.push(e.data);
    recorder.onstop=()=>void transcribe(parts);
    recorder.start();start=performance.now();show('Recording · 0 s of 30 s');
    timer=setInterval(()=>{
      const seconds=Math.floor((performance.now()-start)/1000);
      show('Recording · '+seconds+' s of 30 s');
      if(seconds>=30)release();
    },200);
  }catch{fail('Microphone unavailable. Check Windows permissions or type the request.');}
  finally{opening=false;}
}
document.querySelector('#cancel').onclick=()=>finish();
window.addEventListener('blur',()=>finish());
window.addEventListener('pagehide',()=>finish());
talk.onpointerdown=e=>{if(e.button===0){talk.setPointerCapture(e.pointerId);void begin();}};
talk.onpointerup=release;
talk.onpointercancel=()=>finish();
window.onkeydown=e=>{
  if(e.key==='Escape')finish();
  if(e.code==='Space'&&document.activeElement.id!=='cancel'){e.preventDefault();if(!e.repeat)void begin();}
};
window.onkeyup=e=>{if(e.code==='Space')release();};
try{
  const {default:create}=await import('./main.js');
  engine=await create({print:report,printErr:report});
  const model=new Uint8Array(await (await fetch('./model')).arrayBuffer());
  engine.FS_createDataFile('/','tiny.en.bin',model,true,true);
  show('Ready · 30 seconds maximum');talk.disabled=false;talk.focus();
}catch{fail('Speech engine unavailable. Use Win + H in the composer.');}
