import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {once} from 'node:events';

const version='2025-06-18';
const name='repository_counts';
const schema={type:'object',properties:{},additionalProperties:false};
const tool={name,description:'Read counts for the current approved snapshot',inputSchema:schema,annotations:{readOnlyHint:true}};

function validate(value){
 if(!value||Object.keys(value).sort().join(',')!=='checks,excluded,files'||
    !Object.values(value).every(n=>Number.isSafeInteger(n)&&n>=0)||value.checks>value.files)
   throw Error('Invalid metadata receipt');
 return value;
}

// Fixed local server. It receives only three counters, never a path, command or credential.
export function metadataServer(counts){
 validate(counts);
 let phase=0;
 return request=>{
   const {method,params,id}=request;
   if(request.jsonrpc!=='2.0'||JSON.stringify(request).length>2048)throw Error('Invalid MCP request');
   if(phase===1&&method==='notifications/initialized'&&id===undefined){phase++;return;}
   if(!Number.isSafeInteger(id))throw Error('Expected MCP request ID');
   const reply=result=>({jsonrpc:'2.0',id,result});
   if(phase===0&&method==='initialize'&&params?.protocolVersion===version){
     phase++;
     return reply({protocolVersion:version,capabilities:{tools:{}},serverInfo:{name:'rivytt-metadata',version:'1.0.0'}});
   }
   if(phase===2&&method==='tools/list')return reply({tools:[tool]});
   if(phase===2&&method==='tools/call'&&params?.name===name&&Object.keys(params).sort().join(',')==='arguments,name'&&
      JSON.stringify(params.arguments)==='{}'){
     phase++;
     return reply({content:[{type:'text',text:JSON.stringify(counts)}],structuredContent:counts});
   }
   throw Error('Tool unavailable');
 };
}

export async function readMetadata(counts,signal){
 validate(counts);
 signal.throwIfAborted();
 const child=spawn(process.execPath,['--permission','--max-old-space-size=32',import.meta.filename,'--serve'],{
   windowsHide:true,stdio:['pipe','pipe','ignore'],env:{SystemRoot:process.env.SystemRoot||''}});
 const closed=once(child,'close');
 const stop=()=>child.kill();
 const timer=setTimeout(stop,4000);
 signal.addEventListener('abort',stop,{once:true});
 child.stdin.on('error',stop);
 let bytes=0;
 child.stdout.on('data',chunk=>{if((bytes+=chunk.length)>8192)stop();});
 const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
 const send=value=>child.stdin.write(JSON.stringify(value)+'\n');
 async function call(id,method,params){
   send({jsonrpc:'2.0',id,method,params});
   const response=JSON.parse((await lines.next()).value);
   if(response.id!==id||response.jsonrpc!=='2.0'||response.error)throw Error('Unexpected tool response');
   return response.result;
 }
 try{
   send(counts);
   const hello=await call(1,'initialize',{protocolVersion:version,capabilities:{},clientInfo:{name:'rivytt',version:'1.0.0'}});
   if(hello.protocolVersion!==version||hello.serverInfo?.version!=='1.0.0')throw Error('Tool version changed');
   send({jsonrpc:'2.0',method:'notifications/initialized'});
   if(JSON.stringify((await call(2,'tools/list',{})).tools)!==JSON.stringify([tool]))throw Error('Tool schema changed');
   const report=validate((await call(3,'tools/call',{name,arguments:{}})).structuredContent);
   child.stdin.end();
   if((await closed)[0]!==0||bytes>8192||JSON.stringify(report)!==JSON.stringify(counts))throw Error('Metadata mismatch');
   signal.throwIfAborted();
   return report;
 }finally{
   clearTimeout(timer);
   signal.removeEventListener('abort',stop);
   if(child.exitCode===null)stop();
   await closed.catch(()=>{});
 }
}
if(import.meta.main&&process.argv[2]==='--serve'){
 let handle;
 for await(const line of createInterface({input:process.stdin})){
   if(line.length>2048)throw Error('Frame too large');
   if(!handle){handle=metadataServer(JSON.parse(line));continue;}
   const response=handle(JSON.parse(line));
   if(response)process.stdout.write(JSON.stringify(response)+'\n');
 }
}
