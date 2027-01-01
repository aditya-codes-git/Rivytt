import {runtimeFor,python,dependency,cachedWheel} from './runtime-adapters.mjs';
import {posix} from 'node:path';
import { projectRepository } from './folder.mjs';
import {emptyProject,starterCheck,starterPaths,starterSeeds} from './bootstrap.mjs';
import {suggestRanges,previewRange,contextIndex,workingSourceHash,checkSnapshot} from './context.mjs';
import {gitLocation} from './source-control.mjs';
import {createHash} from 'node:crypto';

export function inspectProject(path) {
  const location=gitLocation(path);
  let repo;
  if(!location.git||location.unborn){
    const index=contextIndex(location.root);
    const browse=()=>({root:index.root,base:'',branch:null,dirty:false,kind:'folder',git:location.git,unborn:location.unborn,files:[],checks:[],total:index.files.length,empty:false,truncated:true,discussionOnly:true});
    if(index.files.length>5000)return browse();
    try{repo=projectRepository(path);}
    catch(error){if(error.code==='FOLDER_SNAPSHOT_LIMIT')return browse();throw error;}
  }
  else repo=projectRepository(path);
  const checks = [...repo.files.keys()].filter(file => runtimeFor(file)||/(?:\.(?:test|spec)\.[cm]?js$|(?:^|\/)(?:checks?|tests?)(?:[._-][^/]*)?\.[cm]?js$)/i.test(file));
  const files = [...repo.files.keys()].filter(file => !checks.includes(file)).slice(0, 2000);
  return { root: repo.root, base: repo.base, branch: repo.branch, dirty: repo.dirty, kind: repo.kind, git: repo.git, unborn: repo.unborn,
    files, checks: checks.slice(0, 80), omitted: repo.overview.omitted,
    total: repo.files.size, empty: repo.kind === 'folder' && emptyProject(repo.root), truncated: files.length + checks.length < repo.files.size };
}

// Execution keeps its existing whole-file, committed/snapshot limits. Approval pins exactly those inputs.
export function executionContextGrant(project,selection,recipient){
  const repo=projectRepository(project),paths=[...new Set([...selection.readPaths,...selection.writePaths])];
  const index=contextIndex(project),sources=paths.map(path=>{
    if(!index.files.some(entry=>entry.path===path))throw Error('Selected execution source is excluded');
    const source=repo.read(path);return {path,hash:createHash('sha256').update(source.text).digest('hex'),ownerHash:workingSourceHash(project,path)};
  });
  return {version:1,recipient,base:repo.base,policyHash:index.policyHash,sources,selectionHash:createHash('sha256').update(JSON.stringify(selection)).digest('hex')};
}
export function validateExecutionContext(project,selection,grant,recipient){
  if(!grant||grant.version!==1||grant.recipient?.id!==recipient?.id||grant.recipient?.generation!==recipient?.generation||grant.recipient?.id!==recipient?.id)throw Error('Approve execution context for the selected account');
  const current=executionContextGrant(project,selection,recipient);
  if(grant.splitBase){
    const inputs=checkSnapshot(project,[...selection.checks.slice(1),...selection.writePaths],selection.checks[0]);
    current.splitBase=createHash('sha256').update(JSON.stringify(inputs)).digest('hex');
  }
  if(grant.inferredCheckHash){
    const [check]=checkSnapshot(project,selection.writePaths,selection.checks[0]);
    current.inferredCheckHash=check.fileHash;
  }
  const {recipient:oldRecipient,...previous}=grant,{recipient:newRecipient,...present}=current;
  if(JSON.stringify(present)!==JSON.stringify(previous))throw Error('Execution context changed. Review and approve again.');
}

export function guidedScope(selection) {
  const strings = (value, name) => {
    if (!Array.isArray(value) || value.some(path => typeof path !== 'string')) throw new Error('Choose valid ' + name);
    return [...new Set(value)];
  };
  const reads = strings(selection.readPaths, 'source files');
  const writes = strings(selection.writePaths, 'files to change');
  const checks = strings(selection.checks, 'verification checks');
  const created = strings(selection.newPaths ?? [], 'new files');
  return { readPaths: [...new Set([...reads, ...writes])], writePaths: [...new Set([...writes, ...created])],
    checks, finalChecks: checks, maxParallel: 2, allowDelete: selection.allowDelete === true };
}

export function suggestContext(project,goal,excluded=[]){
  const info=inspectProject(project);
  const ranked=suggestRanges(project,goal,excluded);
  const index=contextIndex(project,excluded);
  const eligible=new Set(index.files.filter(entry=>entry.bytes<=8192).map(entry=>entry.path));
  const files=new Set(info.files.filter(path=>eligible.has(path)));
  const checks=info.checks.filter(path=>eligible.has(path));
  const sources=ranked.ranges.filter(r=>files.has(r.path)&&/\.(?:[cm]?[jt]sx?|css|html)$/i.test(r.path));
  const terms=new Set(goal.toLowerCase().match(/[\w-]+/g)||[]);
  const paths=new Set(goal.toLowerCase().match(/[\w./-]+/g)?.map(term=>term.replace(/[.]+$/,''))||[]);
  const targets=sources.filter(r=>{
    const stem=r.path.split('/').pop().replace(/\.[^.]+$/,'').toLowerCase();
    return terms.has(stem)||paths.has(r.path.toLowerCase())||paths.has(stem);
  });
  const writes=(targets.length?targets:sources.slice(0,1)).slice(0,4);
  const writePaths=writes.map(r=>r.path),reads=new Set(),references=[];
  for(const {path,text} of writes){
    for(const [,spec] of text.matchAll(/(?:\brequire\s*\(\s*|\bfrom\s+|\bimport\s*)['"]([.][.\w/-]*)['"]/g)){
      const candidate=posix.normalize(posix.join(posix.dirname(path),spec));
      const match=['','.js','.ts','.mjs','.cjs','.tsx','/index.js','/index.ts'].map(s=>candidate+s).find(p=>files.has(p));
      if(!match||reads.size>=8||references.length>=12)continue;
      if(!writePaths.includes(match))reads.add(match);
      references.push(path+' imports '+match);
    }
  }
  const selected=checks.filter(check=>writePaths.some(path=>check.replace(/\.(test|spec)\.[cm]?js$/,'')===path.replace(/\.[^.]+$/,'')));
  const manifests=[];
  for(const path of [...files].filter(p=>/(^|\/)package\.json$/.test(p)).slice(0,8)){
    try{
      const content=JSON.parse(previewRange(project,{path,wholeFile:true},excluded).text);
      const scripts=['test','build','dev'].filter(name=>typeof content.scripts?.[name]==='string');
      manifests.push(path+' · '+(scripts.join(', ')||'no standard scripts'));
    }catch{ /* Never execute scripts or include invalid manifests. */ }
  }
  const entries=ranked.ranges.map(r=>r.path+' · '+r.reason);
  return {selection:{readPaths:[...reads],writePaths,newPaths:[],checks:selected,allowDelete:false},
    discovery:{entries,references,omitted:ranked.omitted,unsearched:ranked.unsearched,dirty:info.dirty,
      manifests}};
}

// A generated offline app has one frozen check for the whole application.
export function discoverBrowserEdit(project,recipient,excluded=[]){
  const selection={readPaths:['README.md'],writePaths:starterPaths.filter(path=>path!=='README.md'),
    checks:[starterCheck],newPaths:[],allowDelete:false};
  try{
    const [test,...files]=checkSnapshot(project,starterPaths,starterCheck,excluded);
    if(test.text.replace(/\r\n/g,'\n')!==starterSeeds[starterCheck].replace(/\r\n/g,'\n'))return null;
    const grant=executionContextGrant(project,selection,recipient);
    if(files.some(file=>!grant.sources.some(source=>source.path===file.path&&source.ownerHash===file.fileHash&&
      source.hash===createHash('sha256').update(file.text).digest('hex'))))return null;
    return {selection,grant:{...grant,inferredCheckHash:test.fileHash},browser:true};
  }catch{return null;}
}

// Keep automatic repair narrower than manual selection. Never execute an import to infer scope.
export function discoverRepair(project,goal,recipient,excluded=[]){
  const info=inspectProject(project);
  if(info.empty||info.truncated||info.dirty||info.discussionOnly||!info.checks.length)return null;
  const terms=new Set(goal.toLowerCase().match(/[a-z0-9_-]+/g)||[]);
  const candidates=info.checks.filter(path=>/\.(test|spec)\.[cm]?js$/.test(path));
  const matches=candidates.filter(path=>{
    const name=path.split('/').pop().replace(/\.(test|spec)\.[cm]?js$/,'');
    return info.checks.length===1||terms.has(name.toLowerCase());
  });
  if(matches.length!==1)return null;
  const check=matches[0],base=check.replace(/\.(test|spec)\.[cm]?js$/,'');
  if(!/^[a-zA-Z0-9_./-]+$/.test(base))return null;
  const files=info.files.filter(path=>['.js','.mjs','.cjs'].some(ext=>path===base+ext));
  if(files.length!==1)return null;
  const path=files[0],selection={readPaths:[],writePaths:[path],checks:[check],newPaths:[],allowDelete:false};
  try{
    const [test,source]=checkSnapshot(project,[path],check,excluded);
    const imports=[...test.text.matchAll(/(?:\brequire\s*\(\s*|\bfrom\s+|\bimport\s*)['"]([.][^'"]+)['"]/g)];
    if(imports.length!==1||imports[0][1]!=='./'+path.split('/').pop())return null;
    const grant=executionContextGrant(project,selection,recipient);
    if(grant.sources[0].ownerHash!==source.fileHash||grant.sources[0].hash!==createHash('sha256').update(source.text).digest('hex'))return null;
    return {selection,grant:{...grant,inferredCheckHash:test.fileHash}};
  }catch{
    // Excluded, changed or unreadable inputs must go through manual review.
    return null;
  }
}

// Auto may offer only a bounded, unambiguous group of direct source imports.
// The user approves the exact set. The test body stays local.
export function discoverAgent(project,goal,recipient,excluded=[]){
  const info=inspectProject(project);
  if(info.empty||info.truncated||info.discussionOnly)return null;
  const words=new Set(goal.toLowerCase().match(/[a-z0-9_-]+/g)||[]);
  const checks=info.checks.filter(p=>runtimeFor(p)||/\.(test|spec)\.[cm]?js$/.test(p));
  const matches=checks.filter(p=>checks.length===1||words.has(posix.basename(p).split('.')[0].toLowerCase().replace(/^test_|_test$/g,'')));
  if(matches.length!==1)return null;
  const check=matches[0],[test]=checkSnapshot(project,[],check,excluded);
  const adapter=runtimeFor(check);
  if(adapter){
    if(info.dirty)return null;
    const py=adapter===python;
    const writes=info.files.filter(name=>py?/^[A-Za-z]\w*\.py$/.test(name):/^[A-Za-z]\w*\.go$/.test(name));
    if(!writes.length||writes.length>4||!(py?/\bunittest\b/:/func\s+Test/).test(test.text))return null;
    if(py&&info.files.some(f=>['pyproject.toml','Pipfile','poetry.lock','uv.lock'].includes(f)))
      throw Error('Only standard library or reviewed requirements.txt projects are supported.');
    if(!py&&info.files.includes('go.sum'))throw Error('Go repair supports standard-library packages only.');
    const reads=py&&info.files.includes('requirements.txt')?['requirements.txt']:[];
    const inputs=checkSnapshot(project,[...reads,...writes],check,excluded);
    if(test.fileHash!==inputs[0].fileHash)throw Error('Test changed during discovery.');
    const wheel=dependency(inputs);
    const selection={readPaths:reads,writePaths:writes,checks:[check],newPaths:[],allowDelete:false};
    return {selection,runtime:py?'Python':'Go',prepare:wheel&&!cachedWheel(),
      grant:{...executionContextGrant(project,selection,recipient),inferredCheckHash:test.fileHash}};
  }
  if(!/['"]node:test['"]/.test(test.text))return null;
  const writes=new Set();
  for(const [,specifier] of test.text.matchAll(/(?:\brequire\s*\(\s*|\bfrom\s+|\bimport\s*)['"]([^'"]+)['"]/g)){
    if(specifier.startsWith('node:'))continue;
    if(!specifier.startsWith('.'))return null;
    const path=posix.normalize(posix.join(posix.dirname(check),specifier));
    const options=['','.js','.cjs','.mjs'].map(ext=>path+ext).filter(p=>/\.[cm]?js$/.test(p)&&info.files.includes(p));
    if(options.length!==1)return null;
    writes.add(options[0]);
  }
  if(!writes.size||writes.size>4)return null;
  const selection={readPaths:[],writePaths:[...writes],checks:[check],newPaths:[],allowDelete:false};
  const inputs=checkSnapshot(project,selection.writePaths,check,excluded);
  if(info.dirty){
    const committed=projectRepository(project);
    if(inputs.some(file=>committed.read(file.path).text!==file.text))throw Error('Repair inputs have local changes. Review the working files before running.');
  }
  const [current]=inputs;
  if(current.fileHash!==test.fileHash)throw Error('Check changed during discovery.');
  return {selection,grant:{...executionContextGrant(project,selection,recipient),inferredCheckHash:test.fileHash}};
}
