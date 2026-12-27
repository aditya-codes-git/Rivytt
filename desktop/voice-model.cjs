const {readFile,writeFile,rename,rm}=require('node:fs/promises');
const {join}=require('node:path');
const {createHash,randomUUID}=require('node:crypto');
const endpoint='https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.en.bin';
const digest='921e4cf8686fdd993dcd081a5da5b6c365bfde1162e72b08d75ac75289920b1f';
const limit=78000000;
function verify(data){
  if(data.length>limit||createHash('sha256').update(data).digest('hex')!==digest)
    throw Error('Speech model verification failed. Remove the local model and try again.');
  return data;
}
function modelStore(directory){
  const path=join(directory,'whisper-tiny.en.bin');
  async function load(){
    try{return verify(await readFile(path));}
    catch(error){if(error.code==='ENOENT')return null;throw error;}
  }
  async function install(){
    const signal=AbortSignal.timeout(180000);
    let url=new URL(endpoint);
    for(let i=0;i<6;i++){
      if(url.protocol!=='https:'||url.username||url.password||url.port||
        !/^(huggingface\.co|[a-z0-9.-]+\.hf\.co)$/.test(url.hostname))break;
      const response=await fetch(url,{signal,redirect:'manual',credentials:'omit'});
      if([301,302,303,307,308].includes(response.status)){
        await response.body?.cancel();
        url=new URL(response.headers.get('location'),url);continue;
      }
      if(!response.ok||!response.body||Number(response.headers.get('content-length'))>limit)break;
      const chunks=[];let bytes=0;
      for await(const chunk of response.body){
        bytes+=chunk.length;
        if(bytes>limit)throw Error('Speech model exceeded the expected size.');
        chunks.push(chunk);
      }
      const data=verify(Buffer.concat(chunks)),temp=path+'.'+randomUUID();
      try{await writeFile(temp,data,{flag:'wx'});await rename(temp,path);}
      finally{await rm(temp,{force:true});}
      return true;
    }
    throw Error('Unable to download the verified English speech model.');
  }
  return {load,install,remove:()=>rm(path,{force:true})};
}
module.exports={modelStore,verify};
