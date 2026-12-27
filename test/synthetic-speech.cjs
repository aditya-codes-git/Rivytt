module.exports=async function speak(run){
     // Generate the fixed test WAV in memory. No microphone or audio file.
     const wav=require('node:child_process').execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
       "Add-Type -AssemblyName System.Speech; $m=New-Object System.IO.MemoryStream; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SetOutputToWaveStream($m); $s.Speak('Explain how the expense filter works in the project. Do not edit any files.'); $s.SetOutputToNull(); [Convert]::ToBase64String($m.ToArray())"
     ],{windowsHide:true,encoding:'utf8',maxBuffer:2000000}).trim();
     await run('window.ctx=new AudioContext();navigator.mediaDevices.getUserMedia=async()=>{const dest=ctx.createMediaStreamDestination(),source=ctx.createBufferSource();source.buffer=await ctx.decodeAudioData(Uint8Array.from(atob('+JSON.stringify(wav)+'),x=>x.charCodeAt(0)).buffer);source.connect(dest);await ctx.resume();source.start(.2+ctx.currentTime);source.onended=()=>setTimeout(()=>window.dispatchEvent(new KeyboardEvent("keyup",{code:"Space"})),200);return dest.stream;};true');
};
