import {nextSeeds} from './next-profile.mjs';
import {terminalExec} from './isolated-check.mjs';

export const nextAsset=path=>path==='index.html'||/^_next\/static\/(?:[a-zA-Z0-9_-]+\/){1,5}[a-zA-Z0-9_.-]+\.(?:js|css)$/.test(path);
const assetLimit=280*1024;

async function exportPage(){
 const fs=require('node:fs'),{spawnSync}=require('node:child_process');
 let raw='';
 for await(const chunk of process.stdin)raw+=chunk;
 const {revision,files}=JSON.parse(raw);
 // Stage only tracked source. No owner configuration, artifacts or terminal-created files.
 const root='/tools/next-project';
 fs.rmSync(root,{recursive:true,force:true});
 fs.mkdirSync(root);
 for(const {path,text} of files){
   const target=root+'/'+path;
   fs.mkdirSync(require('node:path').dirname(target),{recursive:true});
   fs.writeFileSync(target,text,{flag:'wx'});
 }
 fs.writeFileSync(root+'/next.config.mjs',`export default {output:'export',productionBrowserSourceMaps:false,
   generateBuildId:()=>'${revision.slice(0,24)}',experimental:{cpus:1,webpackBuildWorker:false},
   webpack(config){config.cache=false;return config}};`);
 const build=spawnSync(process.execPath,['--v8-pool-size=1','--max-old-space-size=448',
   '/tools/node_modules/next/dist/bin/next','build','--webpack'],{cwd:root,encoding:'utf8',timeout:62000,maxBuffer:32768,
   env:{PATH:'/usr/local/bin:/usr/bin:/bin',HOME:root,CI:'1',NEXT_TELEMETRY_DISABLED:'1',
   RAYON_NUM_THREADS:'1',UV_THREADPOOL_SIZE:'1',TMPDIR:root}});
 if(build.status!==0){
   console.log(JSON.stringify({logs:(build.stderr||build.stdout||build.error?.message||'Next.js build stopped.').slice(-1600)}));
   return;
 }
 const output=root+'/out';
 const namesOut=fs.readdirSync(output+'/_next/static',{recursive:true,withFileTypes:true})
   .filter(entry=>entry.isFile()&&/\.(?:css|js)$/.test(entry.name))
   .map(entry=>entry.parentPath.slice(output.length+1)+'/'+entry.name).sort();
 console.log(JSON.stringify({paths:['index.html',...namesOut]}));
}

async function readAsset(){
 const fs=require('node:fs');
 let name='';
 for await(const chunk of process.stdin)name+=chunk;
 const full='/tools/next-project/out/'+name;
 if(fs.realpathSync(full)!==full)throw Error();
 const fd=fs.openSync(full,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
 try{
   const stat=fs.fstatSync(fd);
   if(!stat.isFile()||stat.nlink!==1||stat.size>286720)throw Error();
   process.stdout.write(fs.readFileSync(fd).toString('base64'));
 }finally{fs.closeSync(fd);}
}

export async function nextResponse(session,{revision,files}){
 if(session.nextExport?.revision===revision)return session.nextExport;
 if(session.nextBuilding)return {logs:'Next.js is building an offline export.'};
 session.nextBuilding=true;
 try{
   const exec=(script,stdin,deadline)=>terminalExec(session.id,['-i'],script,session.controller.signal,stdin,deadline);
   const result=JSON.parse(await exec('('+exportPage.toString()+')().catch(()=>process.exit(1))',JSON.stringify({
     revision,files:[...files,...['package.json','package-lock.json'].map(path=>({path,text:nextSeeds[path]}))]
   }),69000));
   if(result.logs)return session.nextExport={revision,logs:result.logs};
   if(!Array.isArray(result.paths)||new Set(result.paths).size!==result.paths.length||
      result.paths.length>24||result.paths.some(path=>!nextAsset(path)))throw Error('Unsupported Next.js export assets.');
   const bundle={};let total=0;
   for(const path of result.paths){
     const encoded=await exec('('+readAsset.toString()+')()',path);
     const bytes=Buffer.from(encoded,'base64');
     if(bytes.length>assetLimit||(total+=bytes.length)>1024*1024)throw Error('Next.js export exceeds the preview budget.');
     bundle[path]=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
   }
   if(!bundle['index.html'])throw Error('Next.js export is missing the index page.');
   return session.nextExport={revision,bundle,logs:'Next.js Pages export ready · no external network'};
 }finally{session.nextBuilding=false;}
}
