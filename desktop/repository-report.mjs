import {lstatSync,realpathSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {contextIndex} from './context.mjs';

function identity(path){
  if(realpathSync(path)!==path)throw Error('Project path changed. Review again.');
  const stat=lstatSync(path,{bigint:true});
  if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('Choose an eligible project folder.');
  return createHash('sha256').update([path,stat.dev,stat.ino,stat.birthtimeNs].join('\0')).digest('hex');
}

const seal=(key,policy)=>createHash('sha256').update(key+policy).digest('hex');
export function reportBinding(project,excluded=[]){
  const key=identity(project),index=contextIndex(project,excluded);
  if(identity(project)!==key)throw Error('Project identity changed during review.');
  return seal(key,index.policyHash);
}

export function repositoryReport(project,binding,excluded=[]){
  const key=identity(project),index=contextIndex(project,excluded);
  if(identity(project)!==key||seal(key,index.policyHash)!==binding)throw Error('Project identity or exclusions changed.');

  return {
    files:index.files.length,
    checks:index.files.filter(file=>/\.(test|spec)\.[cm]?[jt]sx?$/i.test(file.path)).length,
    excluded:index.omitted
  };
}
