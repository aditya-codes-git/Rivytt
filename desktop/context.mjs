import {runtimeFor} from './runtime-adapters.mjs';
import {readdirSync,lstatSync,realpathSync,openSync,fstatSync,readSync,closeSync} from 'node:fs';
import {open} from 'node:fs/promises';
import {setImmediate as yieldDiscovery} from 'node:timers/promises';
import {resolve,join,relative,isAbsolute,dirname} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import ignore from 'ignore';
import {spawnSync} from 'node:child_process';
import {findGit} from '../src/git/repository.ts';
import {operatorEnvironment} from '../src/security.ts';
import {safeText,sensitivePath} from '../src/security.ts';
import {gitPath,pathKey} from '../src/git/plan.ts';

const digest=value=>createHash('sha256').update(value).digest('hex');
function ignoredBy(rules,path,directory){let ignored=false;for(const rule of rules){const result=rule.matcher.test((rule.base?path.slice(rule.base.length+1):path)+(directory?'/':''));if(result.ignored)ignored=true;else if(result.unignored)ignored=false;}return ignored;}
const skipped=new Set(['.git','node_modules','vendor','dist','build','coverage','.desktop','.next','.cache','.venv','__pycache__']);
export const contextLimits={fileBytes:1048576,rangeBytes:8192,totalBytes:65536,ranges:24,entries:20000,searchFiles:64,searchBytes:8388608};
function inside(root,path){const r=relative(root,path);return !isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+(process.platform==='win32'?'\\':'/'));}
function checkedPath(root,path){
  gitPath(path);if(sensitivePath(path))throw Error('Credential paths are excluded');
  let current=root;
  for(const part of path.split('/')){current=join(current,part);const stat=lstatSync(current);if(stat.isSymbolicLink()||!inside(root,realpathSync(current)))throw Error('Linked paths are excluded');}
  return current;
}
function sourceIdentity(root,path,limit){
  const full=checkedPath(root,path),before=lstatSync(full,{bigint:true});
  if(!before.isFile()||before.nlink!==1n||before.size>BigInt(limit))throw Error('File is linked, unsupported or exceeds '+limit+' bytes');
  return {full,before};
}
function readText(root,path,limit=contextLimits.fileBytes){
  const {full,before}=sourceIdentity(root,path,limit);
  const fd=openSync(full,'r');
  try{return readChecked(root,path,full,before,fd,limit);}
  finally{closeSync(fd);}
}

// Concurrent cold opens keep slow storage off the discovery worker event loop.
// Reuse the same handle, path, byte and content checks as manual previews.
async function readForIndex(root,path){
  const limit=contextLimits.fileBytes;
  const {full,before}=sourceIdentity(root,path,limit);
  const file=await open(full,'r');
  try{return readChecked(root,path,full,before,file.fd,limit);}
  finally{await file.close();}
}

function readChecked(root,path,full,before,fd,limit){
  const opened=fstatSync(fd,{bigint:true});
  if(opened.ino!==before.ino||opened.dev!==before.dev||opened.size!==before.size||opened.nlink!==1n)
    throw Error('File changed before reading');
  const buffer=Buffer.alloc(Number(opened.size)+1);
  let count=0;
  while(count<buffer.length){
    const read=readSync(fd,buffer,count,buffer.length-count,count);
    if(!read)break;
    count+=read;
  }
  const bytes=buffer.subarray(0,count),after=fstatSync(fd,{bigint:true});
  if(after.size!==opened.size||after.mtimeNs!==opened.mtimeNs||count!==Number(opened.size)||bytes.length>limit)
    throw Error('File changed while reading');
  checkedPath(root,path);
  const current=lstatSync(full,{bigint:true});
  if(current.ino!==before.ino||current.dev!==before.dev||current.nlink!==1n)throw Error('File identity changed');
  const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
  if(!safeText(text))throw Error('Credential-like or binary content is excluded');
  return {text,fileHash:digest(bytes),bytes:bytes.length};
}

// Discovery reads names and ignore rules. Source bodies are read only for explicit local suggestions or previews.
function scanContext(project,excluded,proposed){
  const root=realpathSync(resolve(project)),entries=[],keys=new Map(),policies=[],denied=new Set(excluded.map(path=>pathKey(gitPath(path))));
  const missing=new Set(proposed.map(path=>pathKey(gitPath(path))));
  if(missing.size!==proposed.length)throw Error('Duplicate new path');
  let visited=0,omitted=0;const collisions=new Set();
  function* walk(prefix,rules,depth){
    if(depth>32)throw Error('Context directory depth exceeds 32');
    const directory=prefix?checkedPath(root,prefix):root;
    const children=readdirSync(directory,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name));
    const local=[];
    for(const name of ['.gitignore','.ignore','.rivyttignore']){
      const entry=children.find(entry=>entry.name===name);if(!entry||!entry.isFile())continue;
      const path=prefix?prefix+'/'+name:name;
      try{const file=readText(root,path,65536);local.push(file.text);policies.push([path,file.fileHash]);}catch{throw Error('Ignore rules could not be read safely. Context discovery stopped.');}
    }
    const next=local.length?[...rules,{base:prefix,matcher:ignore().add(local.join('\n'))}]:rules;
    for(const path of proposed){
      const slash=path.lastIndexOf('/');
      if(path.slice(0,slash+1)!==(prefix?prefix+'/':''))continue;
      const key=pathKey(path),name=path.slice(slash+1);
      if(!safeText(path)||sensitivePath(path)||denied.has(key)||ignoredBy(next,path,false)||
        skipped.has(name.toLowerCase())||name.toLowerCase().startsWith('.rivytt-')||
        children.some(child=>pathKey(child.name)===pathKey(name)))throw Error('New path exists or is excluded. Review again.');
      missing.delete(key);
    }
    for(const child of children){
      if(++visited>contextLimits.entries)throw Error('Context inventory exceeds 20000 entries');
      const path=prefix?prefix+'/'+child.name:child.name;
      try{gitPath(path);if(!safeText(path))throw Error('Sensitive path');}catch{omitted++;continue;}
      if(child.isSymbolicLink()||sensitivePath(path)||skipped.has(child.name.toLowerCase())||child.name.toLowerCase().startsWith('.rivytt-')||denied.has(pathKey(path))||ignoredBy(next,path,child.isDirectory())){omitted++;continue;}
      if(child.isDirectory()){yield* walk(path,next,depth+1);continue;}
      if(!child.isFile()){omitted++;continue;}
      yield path;
    }
  };
  const started=performance.now();
  return {root,paths:walk('',[],0),add(path,stat){
    if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||stat.size>contextLimits.fileBytes){omitted++;return;}
    const key=pathKey(path);if(keys.has(key)){collisions.add(key);omitted++;return;}keys.set(key,path);
    entries.push({path,bytes:stat.size,modifiedAt:stat.mtimeMs});
  },finish(){
    if(missing.size)throw Error('New repair files require an existing eligible parent directory.');
    const files=entries.filter(entry=>!collisions.has(pathKey(entry.path)));
    const policyHash=digest(JSON.stringify({policies,excluded:[...denied].sort(),version:1}));
    return {root,files,policyHash,omitted:omitted+collisions.size,visited,durationMs:performance.now()-started,limits:contextLimits};
  }};
}

export function contextIndex(project,excluded=[],proposed=[]){
  const scan=scanContext(project,excluded,proposed);
  for(const path of scan.paths)scan.add(path,lstatSync(join(scan.root,path)));
  return scan.finish();
}

export async function browseContext(project,excluded=[],signal,versions){
  const scan=scanContext(project,excluded,[]);
  // Discovery runs in its own host. Small synchronous batches avoid queuing
  // thousands of metadata calls while still yielding to cancellation IPC.
  let inspected=0;
  signal.throwIfAborted();
  for(const path of scan.paths){
    const stat=lstatSync(join(scan.root,path));
    scan.add(path,stat);
    if(versions)versions.set(path,[stat.dev,stat.ino,stat.size,stat.ctimeMs,stat.mtimeMs,stat.birthtimeMs].join(':'));
    if(++inspected%64===0)await yieldDiscovery(undefined,{signal});
  }
  signal.throwIfAborted();
  return scan.finish();
}

const factLifetimeMs=7*24*60*60*1000;
function branchFingerprint(root){
  let directory=root;
  while(!lstatSync(join(directory,'.git'),{throwIfNoEntry:false})){
    const parent=dirname(directory);
    if(parent===directory)return 'folder';
    directory=parent;
  }
  const git=args=>spawnSync(findGit(),args,{cwd:directory,env:operatorEnvironment(),encoding:'utf8',
    timeout:3000,maxBuffer:4096,windowsHide:true});
  const symbolic=git(['symbolic-ref','--quiet','HEAD']);
  if(symbolic.status===0)return digest(directory+'\n'+symbolic.stdout.trim());
  const detached=git(['rev-parse','--verify','HEAD']);
  if(detached.status!==0)throw Error('Could not verify the current Git branch.');
  return digest(directory+'\n'+detached.stdout.trim());
}

function rangeFrom(index,selection,id,loaded){
  const {path,startLine,endLine}=selection;
  if(!index.files.some(entry=>entry.path===path))throw Error('Source is excluded, missing or uses different spelling');
  const file=loaded||readText(index.root,path),lines=file.text.split('\n');
  if(!Number.isInteger(startLine)||!Number.isInteger(endLine)||startLine<1||endLine<startLine||endLine>lines.length)throw Error('Choose a valid line range');
  const text=lines.slice(startLine-1,endLine).join('\n');if(Buffer.byteLength(text)>contextLimits.rangeBytes)throw Error('Selected range exceeds 8 KiB. Choose fewer lines.');
  return {id,path,startLine,endLine,fileHash:file.fileHash,rangeHash:digest(text),bytes:Buffer.byteLength(text),fileBytes:file.bytes,totalLines:lines.length,text,reason:String(selection.reason||'Selected manually').slice(0,180)};
}
export function previewRange(project,selection,excluded=[]){const index=contextIndex(project,excluded);if(!index.files.some(entry=>entry.path===selection?.path))throw Error('Source is excluded or uses different spelling');const file=readText(index.root,selection.path);if(selection.wholeFile&&file.bytes>8192)throw Error('Whole-file discussion is limited to 8 KiB per file');const startLine=selection.wholeFile?1:selection.startLine??1,endLine=selection.wholeFile?file.text.split('\n').length:selection.endLine??Math.min(file.text.split('\n').length,startLine+39);return {...rangeFrom(index,{...selection,startLine,endLine},'preview',file),policyHash:index.policyHash};}
export function workingSourceHash(project,path){return readText(realpathSync(resolve(project)),path).fileHash;}

export async function indexedSuggestions(project,query,excluded=[],recipient,signal=new AbortController().signal,previous){
  if(previous&&previous.recipient?.id===recipient?.id&&previous.recipient?.generation===recipient?.generation&&
    JSON.stringify(previous.excluded)===JSON.stringify(excluded)){
    signal.throwIfAborted();
    try{
      const {sources}=validateContext(project,previous,recipient);
      if(sources.length)return {ranges:sources,binding:{branch:previous.branch,policyHash:previous.policyHash}};
    }catch{
      // Use current, filtered source for a changed file or branch. Old ranges are never resent.
      query=String(query)+' '+previous.ranges.slice(0,3).map(range=>range.path).join(' ');
    }
  }
  const started=performance.now(),versions=new Map(),index=await browseContext(project,excluded,signal,versions);
  const branch=branchFingerprint(index.root);
  const scope=digest(JSON.stringify([index.root,branch,index.policyHash,recipient?.id,recipient?.generation||randomUUID()]));
  const {rankSources}=await import('./source-index.mjs');
  const graph=await rankSources(index,scope,query,readForIndex,signal,contextLimits.searchBytes,versions);
  const result=rankRanges(index,query,graph.ranks,graph.nodes);
  if(branch!==branchFingerprint(index.root))throw Error('Branch changed during lookup. Try again.');
  return {...result,binding:{branch,policyHash:index.policyHash},indexStats:graph.stats,durationMs:Math.round(performance.now()-started)};
}

export function suggestRanges(project,query,excluded=[]){
  return rankRanges(contextIndex(project,excluded),query);
}
export function asksForProjectOverview(query){
  return /\b(?:this|current|open(?:ed)?|selected) (?:project|codebase|repository|repo|app|folder|directory|workspace)\b/i.test(query)&&
    /\b(?:what|overview|summari[sz]e|explain|describe|purpose|how (?:does|it works?)|contents|list)\b/i.test(query);
}
function rankRanges(index,query,ranks,nodes){
  const words=[...new Set(String(query).toLowerCase().match(/[a-z][a-z0-9_]{2,}/g)||[])].filter(word=>!['the','and','with','where','does','this','happens','please'].includes(word)).slice(0,24);
  const folderOverview=asksForProjectOverview(query);
  const overview=folderOverview||/\b(project|codebase|repository|app)\b/i.test(query)&&/\b(about|overview|summari[sz]e|explain|purpose|what)\b/i.test(query);
  const overviewRank=path=>/(^|\/)readme(?:\.[^/]*)?$/i.test(path)?24:/(^|\/)(package\.json|pyproject\.toml|pom\.xml|cargo\.toml|go\.mod)$/i.test(path)?20:/(^|\/)(main|app|index)\.[^/]+$/i.test(path)?12:0;
  const manifest=path=>/(^|\/)(package\.json|pyproject\.toml|pom\.xml|cargo\.toml|go\.mod)$/i.test(path);
  const pathInQuery=path=>String(query).toLowerCase().includes(path.toLowerCase());
  const diagnosticPaths=index.files.filter(entry=>pathInQuery(entry.path)).slice(0,12).map(entry=>entry.path);
  const relatedPaths=new Set(diagnosticPaths.flatMap(path=>{
    const parents=path.split('/').slice(0,-1);
    return parents.map((_,i)=>parents.slice(0,i+1).join('/')+'/');
  }));
  const recentCutoff=Date.now()-86400000;
  const candidates=index.files.filter(entry=>/\.(?:[cm]?[jt]sx?|py|rs|go|css|html|md|json|toml|xml|mod)$/i.test(entry.path)).map(entry=>{
    const match=ranks?.get(entry.path),reasons=[...(match?.reasons||[])];
    let score=(match?.score||0)+words.reduce((n,word)=>n+(entry.path.toLowerCase().includes(word)?8:0),0);
    if(overview&&overviewRank(entry.path)){score+=overviewRank(entry.path);reasons.push('Project overview');}
    else if(folderOverview){score+=entry.path.includes('/')?1:2;reasons.push('Project source');}
    if(diagnosticPaths.includes(entry.path)){score+=40;reasons.push('Path named in question');}
    if(manifest(entry.path)&&relatedPaths.has(entry.path.slice(0,entry.path.lastIndexOf('/')+1))){
      score+=18;reasons.push('Package dependencies for named path');
    }
    if(entry.modifiedAt>=recentCutoff){reasons.push('Recently edited');}
    return {...entry,score,reasons,line:match?.line,symbol:match?.reasons[0]?.startsWith("Symbol")};
  }).sort((a,b)=>b.score-a.score||Number(b.modifiedAt>=recentCutoff)-Number(a.modifiedAt>=recentCutoff)||a.path.localeCompare(b.path)).slice(0,contextLimits.searchFiles);
  const ranges=[];let searchedBytes=0,skippedFiles=0;
  for(const entry of candidates){
    if(searchedBytes+entry.bytes>contextLimits.searchBytes){skippedFiles++;continue;}searchedBytes+=entry.bytes;
    try{
      const file=readText(index.root,entry.path),lines=file.text.split('\n');
      const node=nodes?.get(entry.path);
      if(node&&file.fileHash!==node.hash){node.version=undefined;throw Error('Index changed during lookup');}
      let best=0,score=entry.score;
      lines.forEach((line,i)=>{const value=words.reduce((n,word)=>n+(line.toLowerCase().includes(word)?1:0),0);if(value>best){best=value;score=entry.score+value;if(!entry.symbol)entry.line=i;}});
      if(!score)continue;
      const startLine=Math.max(1,(entry.line||0)-8),endLine=Math.min(lines.length,startLine+39);
      ranges.push({...rangeFrom(index,{path:entry.path,startLine,endLine,reason:[...entry.reasons,...(best?['Query matched near line '+((entry.line||0)+1)]:[])].join(' · ')||'Query matched the path'},'suggestion',file),score:score+Number(entry.modifiedAt>=recentCutoff)});
    }catch{skippedFiles++;}
  }
  ranges.sort((a,b)=>b.score-a.score||a.path.localeCompare(b.path));
  return {ranges:ranges.slice(0,6),totalFiles:index.files.length,omitted:index.omitted,unsearched:Math.max(0,index.files.length-candidates.length)+skippedFiles,searchedBytes,durationMs:index.durationMs};
}

export function approveContext(project,input,recipient,revision){
  if(!recipient?.generation||!recipient?.id)throw Error('Choose an account before approval');
  if(!Array.isArray(input.ranges)||input.ranges.length>contextLimits.ranges)throw Error('Choose at most 24 ranges');
  const excluded=[...new Set(input.excluded||[])];if(excluded.length>200)throw Error('Too many explicit exclusions');
  const index=contextIndex(project,excluded),seen=new Set(),ranges=input.ranges.map((item,i)=>{
    const range=rangeFrom(index,item,'S'+(i+1)),key=range.path+':'+range.startLine+':'+range.endLine;
    if(input.wholeFiles&&(range.startLine!==1||range.endLine!==range.totalLines||range.fileBytes>8192))throw Error('Whole-file mode requires complete files up to 8 KiB');
    if(seen.has(key))throw Error('Duplicate source range');seen.add(key);
    if(item.fileHash!==range.fileHash||item.rangeHash!==range.rangeHash)throw Error('Source changed after preview. Review it again.');
    const {text,...reference}=range;return reference;
  });
  const bytes=ranges.reduce((n,range)=>n+range.bytes,0);if(bytes>contextLimits.totalBytes)throw Error('Source budget exceeds 64 KiB');
  const note=String(input.note||'');if(Buffer.byteLength(note)>2048||!safeText(note))throw Error('Context note exceeds 2 KiB or contains sensitive data');
  const approvedAt=Date.now();
  if(note.trim()&&!ranges.length)throw Error('Choose an approved source for the project note.');
  const manifest={version:2,id:randomUUID(),revision,root:index.root,recipient,ranges,excluded,policyHash:index.policyHash,
    branch:branchFingerprint(index.root),bytes,mode:input.wholeFiles?'whole':'ranges',approvedAt,
    ...(note.trim()&&{fact:{hash:digest(note),provenance:'User-reviewed project note',expiresAt:approvedAt+factLifetimeMs}})};
  return {...manifest,hash:digest(JSON.stringify(manifest)),...(manifest.fact&&{note})};
}
export function validateContext(project,manifest,recipient,citation=false){
  try{
  if(!manifest||![1,2].includes(manifest.version)||manifest.recipient?.generation!==recipient?.generation||manifest.recipient?.id!==recipient?.id)throw Error('Context needs approval for the selected account');
  const {hash,...body}=manifest;
  if(manifest.version===2)delete body.note;
  if(digest(JSON.stringify(body))!==hash)throw Error('Context approval changed');
  if(!citation&&manifest.version===1)throw Error('Review this context again to bind it to the current branch.');
  if(manifest.version===2&&branchFingerprint(manifest.root)!==manifest.branch)throw Error('Git branch changed. Review context again.');
  if(!citation&&manifest.fact&&(typeof manifest.note!=='string'||digest(manifest.note)!==manifest.fact.hash||Date.now()>=manifest.fact.expiresAt))
    throw Error('Project note is expired or changed. Review context again.');
  const index=contextIndex(project,manifest.excluded);
  if(index.root!==manifest.root||index.policyHash!==manifest.policyHash)throw Error('Context policy changed. Review and approve again.');
  const sources=manifest.ranges.map(item=>{
    const range=rangeFrom(index,item,item.id);
    if(range.fileHash!==item.fileHash||range.rangeHash!==item.rangeHash)throw Error('Source changed after approval. Review and approve again.');
    return range;
  });
  return {sources,note:!citation&&manifest.fact?{text:manifest.note,provenance:manifest.fact.provenance,sourceIds:sources.map(source=>source.id),expiresAt:manifest.fact.expiresAt}:undefined,bytes:manifest.bytes,manifestId:manifest.id,revision:manifest.revision};
  }catch(error){error.contextInvalid=true;throw error;}
}
export function citationSource(project,manifest,id,excluded=[]){
  const source=manifest?.ranges.find(range=>range.id===id);
  if(!source||excluded.some(path=>pathKey(source.path)===pathKey(path)||pathKey(source.path).startsWith(pathKey(path)+'/')))throw Error('Citation is not an approved source');
  const packet=validateContext(project,manifest,manifest.recipient,true);return packet.sources.find(range=>range.id===id);
}

export function checkSnapshot(project,paths,check,excluded=[]){
  const names=[check,...paths];
  if((!runtimeFor(check)&&!/\.(test|spec)\.[cm]?js$/i.test(check))||new Set(names).size!==names.length||names.length>25)
    throw Error('Choose one supported test and up to 24 distinct inputs');
  const index=contextIndex(project,excluded);
  let total=0;
  return names.map(path=>{
    if(!index.files.some(file=>file.path===path))throw Error('Check input unavailable or excluded');
    const {text,bytes,fileHash}=readText(index.root,path,8192);
    if((total+=bytes)>65536)throw Error('Check inputs exceed 64 KiB');
    return {path,text,fileHash};
  });
}


export function workspaceSources(index,paths,limit){
  const allowed=new Set(index.files.map(file=>file.path));
  return paths.map(path=>{
    if(!allowed.has(path))throw Error('Workspace file is missing or excluded.');
    return {path,text:readText(index.root,path,limit).text};
  });
}
