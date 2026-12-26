import { projectRepository } from './folder.mjs';
import { emptyProject } from './bootstrap.mjs';
import {contextIndex,workingSourceHash,checkSnapshot} from './context.mjs';
import {gitLocation} from './source-control.mjs';
import {createHash} from 'node:crypto';

export function inspectProject(path) {
  const location=gitLocation(path);
  if(!location.git||location.unborn){
    const index=contextIndex(location.root);
    if(index.files.length>5000)return {root:index.root,base:'',branch:null,dirty:false,kind:'folder',git:location.git,unborn:location.unborn,files:index.files.slice(0,2000).map(entry=>entry.path),checks:[],total:index.files.length,empty:false,truncated:true,discussionOnly:true};
  }
  const repo = projectRepository(path);
  const checks = [...repo.files.keys()].filter(file => /(?:\.(?:test|spec)\.[cm]?js$|(?:^|\/)(?:check|test)[^/]*\.[cm]?js$)/i.test(file));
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

export function suggestContext(path, request) {
  const repo = projectRepository(path), info = inspectProject(path);
  const words = [...new Set(String(request).toLowerCase().match(/[a-z][a-z0-9]{2,}/g) ?? [])]
    .filter(word => !['the','and','with','this','that','from','into','please'].includes(word));
  const candidates = info.files.filter(file => /\.(?:[cm]?js|tsx?|jsx|css|html)$/.test(file)).slice(0, 100)
    .map(file => ({ file, score: words.reduce((score,word) => score + (file.toLowerCase().includes(word) ? 4 : 0), 0) }))
    .sort((left,right) => right.score-left.score).slice(0, 8);
  const readable = [];
  for (const candidate of candidates) {
    try { const text = repo.read(candidate.file).text.toLowerCase();
      readable.push({ ...candidate, score: candidate.score + words.reduce((score,word) => score + (text.includes(word) ? 1 : 0), 0) });
    } catch { /* Oversized, binary and sensitive content is never proposed as context. */ }
  }
  readable.sort((left,right) => right.score-left.score);
  return { readPaths: [], writePaths: readable.slice(0, 4).map(item => item.file), newPaths: [], checks: info.checks.slice(0, 16), allowDelete: false };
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
