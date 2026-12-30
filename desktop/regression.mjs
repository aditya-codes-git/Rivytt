import {createHash} from 'node:crypto';
import {checkSnapshot,contextIndex,workspaceSources} from './context.mjs';
import {reportBinding} from './repository-report.mjs';
import {diagnose,runCandidate} from './isolated-check.mjs';

const digest=value=>createHash('sha256').update(value).digest('hex');
// A skill suggests form values. It cannot approve access, choose a trigger or run commands.
export function projectSkill(project,excluded){
 const [file]=workspaceSources(contextIndex(project,excluded),['rivytt.skill.json'],2048);
 const recipe=JSON.parse(file.text);
 if(!recipe||Object.keys(recipe).sort().join(',')!=='check,source,version'||recipe.version!==1||
    ![recipe.source,recipe.check].every(value=>typeof value==='string'&&value.length<=240&&
      /^[a-zA-Z0-9_-][a-zA-Z0-9_./-]*$/.test(value)&&!value.includes('..')))
   throw Error('Expected a version 1 skill with source and check paths only.');
 return {source:recipe.source,check:recipe.check};
}
export function regressionScope(project,excluded,check,source){
 if(typeof check!=='string'||typeof source!=='string'||!/[.](test|spec)[.][cm]?js$/.test(check)||
    !/[.][cm]?js$/.test(source)||/[.](test|spec)[.][cm]?js$/.test(source)||/[\x00-\x1f]/.test(check+source))
   throw Error('Select a Node test and one JavaScript source.');
 const identity=reportBinding(project,excluded);
 const [test,file]=checkSnapshot(project,[source],check,excluded);
 if(identity!==reportBinding(project,excluded))throw Error('Project changed during review.');
 return JSON.stringify({version:1,identity,check,source,testHash:test.fileHash,baseline:file.text});
}

// Only an approved, immutable check can verify a private rollback candidate.
// No command strings, project configuration, model calls or host writes.
export async function regression(project,binding,excluded,signal){
 if(process.env.RIVYTT_CHECK_DOCKER==='0')throw Error('Private checks disabled.');
 const {version,identity,check,source,testHash,baseline}=JSON.parse(binding);
 const snapshot=()=>{
   signal.throwIfAborted();
   const files=checkSnapshot(project,[source],check,excluded);
   if(version!==1||identity!==reportBinding(project,excluded)||files[0].fileHash!==testHash)
     throw Error('Regression grant expired.');
   return files;
 };
 const files=snapshot(),runtime=await diagnose(signal);
 const run=async inputs=>{
   const result=await runCandidate(inputs,check,runtime,signal,true);
   if(snapshot()[1].fileHash!==files[1].fileHash)throw Error('Source changed during verification.');
   if(result.status==='exited'&&result.counts?.pass>0)return true;
   if(result.status==='failed'&&result.counts?.fail>0)return false;
   throw Error('Incomplete regression evidence.');
 };
 if(await run(files))return {status:'passed'};
 if(files[1].text===baseline||!await run([files[0],{path:source,text:baseline}]))return {status:'failed'};
 return {status:'draft',current:files[1].fileHash,replacement:digest(baseline)};
}
