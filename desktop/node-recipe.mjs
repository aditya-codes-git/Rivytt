import {posix} from 'node:path';
import {isBuiltin} from 'node:module';
import {contextIndex} from './context.mjs';
import {projectRepository} from './folder.mjs';
import {executionContextGrant,inspectProject} from './project.mjs';
import {webSeeds,webPaths,fingerprint} from './node-web.mjs';

function permitsNode(range){
 if(range===undefined)return true;
 if(typeof range!=='string')return false;
 const m=/^(>=|\^|~)?(\d+)(?:\.(\d+|x))?(?:\.(\d+|x))?$/.exec(range);
 if(!m)return false;
 const [,op,major,minor,patch]=m;
 if(+major!==24)return op==='>='&&+major<24;
 if(minor&&minor!=='x'&&+minor!==24)return ['>=','^'].includes(op)&&+minor<24;
 return !patch||patch==='x'||+patch===0;
}
function inspectLock(files){
 const root=JSON.parse(files['package.json']),lock=JSON.parse(files['package-lock.json']);
 if(lock.lockfileVersion!==3||!lock.packages?.['']||lock.dependencies)throw Error('Use a matching npm lockfile v3.');
 const packages=Object.keys(files).filter(p=>p.endsWith('package.json'));
 if(packages.length>9)throw Error('Choose a smaller workspace (up to eight packages).');
 const links=new Set();
 for(const path of packages){
  const manifest=JSON.parse(files[path]),dir=path.slice(0,-12).replace(/\/$/,''),entry=lock.packages[dir];
  if(!entry||typeof manifest.name!=='string'||manifest.name!==entry.name||manifest.version!==entry.version)throw Error('Manifest and lockfile disagree: '+path);
  if(!permitsNode(manifest.engines?.node)||manifest.packageManager&&!/^npm@\d+\.\d+\.\d+$/.test(manifest.packageManager))
    throw Error('Unsupported toolchain. This offline recipe runs Node 24.24.0 and npm lockfiles.');
  if(Object.keys(manifest.scripts||{}).some(k=>/^(preinstall|install|postinstall|prepublish|preprepare|prepare|postprepare)$/i.test(k))||entry.hasInstallScript)
    throw Error('Install lifecycle scripts are unavailable in the offline Node recipe.');
  for(const source of [manifest,entry])for(const key of ['dependencies','optionalDependencies','devDependencies','peerDependencies'])
    if(Object.keys(source[key]||{}).length)throw Error('External packages require a qualified cache. No download or install permitted.');
  if(dir){
   if(!Array.isArray(root.workspaces)||!root.workspaces.some(w=>w===dir||w===posix.dirname(dir)+'/*'))throw Error('Unlisted workspace: '+dir);
   const alias='node_modules/'+manifest.name;
   if(lock.packages[alias]?.link===true&&lock.packages[alias].resolved===dir)links.add(alias);
  }
 }
 if(Object.keys(lock.packages).some(k=>k&&!Object.hasOwn(files,k+'/package.json')&&!links.has(k)))throw Error('Unapproved package or remote dependency in lockfile.');
}

export function nodePlan(repository,goal,recipient,excluded=[],manual){
 const info=inspectProject(repository);
 if(info.dirty||info.truncated||info.discussionOnly)throw Error('Use a clean, complete project snapshot. Commit or restore local changes first.');
 const repo=projectRepository(repository);
 const index=contextIndex(repository,excluded),eligible=new Set(index.files.map(f=>f.path));
 const read=path=>{
  if(!eligible.has(path)||!repo.files.has(path))throw Error('Required input unavailable, linked or excluded: '+path);
  return repo.read(path).text;
 };
 const manifests=[...repo.files.keys()].filter(p=>p.endsWith('/package.json'));
 if(manifests.length>8)throw Error('Choose a smaller workspace (up to eight packages).');
 const blank=info.empty,meta=blank?webSeeds:Object.fromEntries(['package.json','package-lock.json',...manifests].map(p=>[p,read(p)]));
 inspectLock(meta);
 const web=blank||Object.keys(webSeeds).every(p=>eligible.has(p)&&repo.files.has(p)&&read(p)===webSeeds[p]);
 const filter=web&&/\b(filter|minimum|min amount|at least)\b/i.test(goal);
 const terms=new Set(goal.toLowerCase().match(/[\w-]+/g)||[]);
 const matches=path=>terms.has(posix.basename(path).replace(/(?:\.(?:test|spec))?\.[cm]?js$/,'').toLowerCase());
 const tests=info.checks.filter(p=>/\.(test|spec)\.[cm]?js$/.test(p));
 const choices=manual?.checks?.length?manual.checks:tests.length===1?tests:tests.filter(matches);
 const check=web?'checks/web.test.cjs':choices[0];
 if(!web&&(choices.length!==1||!tests.includes(check)))throw Error('Select one matching Node test in Context or name its module in the request.');
 const sources=new Set(),imports=[];
 function walk(path,depth){
  if(sources.has(path))return;
  if(depth>5||sources.size>=12)throw Error('Import scope exceeds 12 files or five levels. Choose a narrower test.');
  const text=read(path);sources.add(path);
  for(const [,spec] of text.matchAll(/(?:\brequire\s*\(\s*|\bfrom\s+|\bimport\s*(?:\(\s*)?)['"]([^'"]+)['"]/g)){
   if(isBuiltin(spec))continue;
   if(!/^\.\.?\/[\w./-]+$/.test(spec))throw Error('Only Node built-ins and relative workspace imports are supported.');
   const target=posix.join(posix.dirname(path),spec);
   const file=['','.js','.cjs','.mjs','/index.js','/index.cjs'].map(ext=>target+ext).find(p=>repo.files.has(p));
   if(!file||!eligible.has(file)||file.startsWith('../')||!(/\.[cm]?js$/.test(file)))throw Error('An imported module is missing or excluded. Review the local scope.');
   if(imports.length>=48)throw Error('Too many imports for the offline recipe.');
   imports.push([path,file]);walk(file,depth+1);
  }
 }
 if(!blank)walk(check,0);
 sources.delete(check);
 const all=[...sources],named=all.filter(matches);
 const writes=blank?[]:web?webPaths:manual?.writePaths?.length?manual.writePaths:named.length?named:all.length===1?all:[];
 if(!blank&&(!writes.length||writes.some(p=>!sources.has(p)||!info.files.includes(p))||writes.length>4))throw Error('Name the modules to edit or select up to four imported source files.');
 const selection={readPaths:all.filter(p=>!writes.includes(p)),writePaths:writes,newPaths:blank?webPaths:[],checks:[check],allowDelete:false};
 const grant=executionContextGrant(repository,selection,recipient);
 const recipe={blank,web,filter,check,packages:Object.keys(meta).filter(p=>p.endsWith('package.json')),imports,
   stamp:fingerprint([repo.base,meta,blank?null:read(check),selection,index.policyHash])};
 return {recipe,selection,grant};
}
export function verifyRecipe(message,recipe){
 const current=nodePlan(message.repository,message.goal,message.recipient,message.excluded,message.selection);
 if(fingerprint(current.recipe)!==fingerprint(recipe))throw Error('Node project changed. Review the recipe again.');
}
