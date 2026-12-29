import {runtimeFor} from './runtime-adapters.mjs';
import {webBundle,webSeeds} from './node-web.mjs';
import {createHash} from 'node:crypto';
import {checkSnapshot,contextIndex} from './context.mjs';
import {validateExecutionContext} from './project.mjs';
import {compileDraft} from '../src/planner/draft.ts';
import {diagnose,runCandidate,runWebProbe} from './isolated-check.mjs';
import agentSteps from './agent-steps.cjs';
import {runAgent} from './agent-runtime.mjs';

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

// Providers propose data. Only the local broker compiles edits and runs approved tests.
export function validateRepairBase(message){
  if(message.selection.newPaths?.length)contextIndex(message.repository,message.excluded,message.selection.newPaths);
  const paths=[...new Set([...message.selection.readPaths,...message.selection.writePaths])];
  if(message.split)paths.unshift(...message.selection.checks.slice(1));
  if(hash(checkSnapshot(message.repository,paths,message.selection.checks[0],message.excluded))!==message.repairBase)
    throw Error('Repair inputs changed after preview. Review again.');
}
export async function repair({message,repo,scope,context,ask,progress,signal,recordStep}){
  const {repository,recipient,executionGrant,selection,recipe}=message;
  const startedAt=performance.now();
  let requests=0;
  if(recipe){
    const {verifyRecipe}=await import('./node-recipe.mjs');
    verifyRecipe(message,recipe);
  }
  if(!recipient||executionGrant?.recipient.id!==recipient.id||scope.checks.length!==1||
     scope.allowDelete||scope.readPaths.includes(scope.checks[0]))
    throw Error('Choose one independent test and existing files only. Disable deletion.');
  if(process.env.RIVYTT_CHECK_DOCKER==='0')throw Error('Private checks are disabled.');
  const check=scope.checks[0],events=[],seen=new Set(),failures=new Set();
  const snapshot=()=>{
    if(recipe?.blank){
      validateExecutionContext(repository,selection,executionGrant,recipient);
      return [{path:check,text:webSeeds[check]}];
    }
    if(selection.newPaths.length)contextIndex(repository,message.excluded,selection.newPaths);
    return checkSnapshot(repository,scope.readPaths,check,message.excluded);
  };
  const agent=!!message.agentTask;
  const tool=agent?agentSteps.tools(recordStep,signal):(_kind,_input,run)=>run();
  const original=await tool('inspect',executionGrant,snapshot),base=hash(original);
  for(const file of original)if(repo.read(file.path).text!==file.text)throw Error('Working files differ from the approved base.');
  function guard(){
    signal.throwIfAborted();
    if(hash(snapshot())!==base)throw Error('Working inputs changed. Review again.');
  }
  const runtime=await diagnose(signal,runtimeFor(check));
  function record(stage,details={}){
    const left=(message.providerLimit??agentSteps.limits.provider)-requests;
    const event={stage:agent?stage+' · '+left+(left===1?' call':' calls')+' left · '+Math.max(0,Math.ceil(210-(performance.now()-startedAt)/1000))+'s left':stage,at:Date.now(),requests,elapsedMs:Math.round(performance.now()-startedAt),...details};events.push(event);progress(event);
  }
  let baselineCounts,baselineCases,observation;
  async function verify(files,stage){
    guard();
    const candidate=hash(files.map(f=>[f.path,f.text]));
    const started=performance.now();
    const inputs=recipe?.filter?[{...files[0],text:files[0].text+"\nrequire('node:test')('minimum is available',()=>assert.equal(require('../ui.cjs').minimum,true));\n"},...files.slice(1)]:files;
    let result=await tool('check',{candidate,checkHash:original[0].fileHash,environment:runtime.environment},
      ()=>runCandidate(inputs,check,runtime,signal,agent),
      r=>({candidate,checkHash:original[0].fileHash,environment:runtime.environment,status:r.status,counts:r.counts}));
    if(agent){
      if(result.cases){
        const ids=hash(result.cases.map(r=>r[0]).sort());
        baselineCases??=ids;
        if(ids!==baselineCases)throw Error('Independent test identities changed.');
      }
      baselineCounts??=result.counts;
      if(result.counts.tests!==baselineCounts.tests)throw Error('Independent test count changed.');
      observation={tests:result.counts.tests,failed:result.counts.fail};
    }
    if(result.status==='exited'&&recipe?.web&&stage!=='Baseline'){
      const entries=Object.fromEntries(files.map(f=>[f.path,f.text]));
      webBundle(entries);
      const probe=Object.entries({...webSeeds,...entries}).map(([path,text])=>({path,text}));
      result=await runWebProbe(probe,recipe.filter,runtime,signal);
      record('Browser assets and loopback API',{status:result.status});
    }
    guard();
    record(agent?stage+' · '+result.counts.pass+'/'+result.counts.tests+' passed':stage,{candidate,checkHash:original[0].fileHash,environment:runtime.environment,
      status:result.status,outputHash:hash(result.output),ms:Math.round(performance.now()-started)});
    return result;
  }
  const names=scope.readPaths.filter(path=>context.sources.some(s=>s.path===path&&
    message.goal.toLowerCase().split(/\W+/).some(term=>term.length>=4&&s.text.toLowerCase().includes(term))));
  record('Searched '+scope.readPaths.length+' approved files');
  if(!recipe?.blank){
    const baseline=await verify(original,'Baseline');
    if(baseline.status!=='failed'&&!(recipe&&baseline.status==='exited'))throw Error('The selected test did not fail. No provider request made.');
  }
  const contract=recipe?.web?'Provide both ui.cjs and api.cjs as plain CommonJS modules, below 5 KiB combined. No imports, I/O or side effects. ui.cjs exports {title:string,minimum:boolean}. The browser displays a minimum amount field when minimum is true. api.cjs exports (rows,min)=>array where rows have id, name and integer cents. Preserve input order and all fields. '+(recipe.filter?'Enable minimum. Include rows with cents greater than or EQUAL to min.':'Return all rows. Keep minimum false unless requested.'):'';

  async function evaluate(proposal,run){
    const draft=await run('apply',{base,proposal},()=>compileDraft(repo,message.goal,scope,proposal,message.profile.provider==='antigravity'?'antigravity-google':'codex-chatgpt'));
    const finish=()=>({done:true,value:{draft,events,base:recipe?.blank?undefined:base}});
    if(!draft.plan&&draft.questions.length){
      record('Scope review needed');
      return finish();
    }
    if(!draft.plan||draft.plan.tasks.length!==1)throw Error('Repair requires exactly one task.');
    const edits=draft.plan.tasks[0].edits;
    const files=original.map(file=>{
      const edit=edits.find(item=>item.path===file.path);
      if(!edit)return file;
      if(file.path===check||edit.before!==file.text||typeof edit.after!=='string')throw Error('Protected or stale edit.');
      return {...file,text:edit.after};
    });
    for(const edit of edits){
      if(edit.before!==null)continue;
      if(!selection.newPaths.includes(edit.path)||typeof edit.after!=='string')throw Error('Unapproved new file');
      files.push({path:edit.path,text:edit.after});
    }
    if(files.length!==original.length+edits.filter(edit=>edit.before===null).length||
      edits.some(edit=>!files.some(file=>file.path===edit.path)))throw Error('Incomplete candidate');
    const candidate=hash(files.map(f=>[f.path,f.text]));
    if(seen.has(candidate)||hash(files)===base)throw Error('No progress. Repeated or unchanged candidate.');
    seen.add(candidate);
    const outcome=await verify(files,'Candidate '+seen.size);
    if(outcome.status==='exited'){
      if((await verify(files,'Fresh check')).status!=='exited')throw Error('Fresh verification failed.');
      validateExecutionContext(repository,selection,executionGrant,recipient);
      guard();
      return finish();
    }
    if(outcome.status!=='failed')throw Error('Private check interrupted. No automatic retry.');
    const failure=hash(agent?outcome.output.replace(/^.*duration_ms.*$/gm,''):outcome.output);
    if(failures.has(failure))throw Error('Repeated failure. Review the test before retrying.');
    failures.add(failure);
    return {done:false,feedback:{observation,previous:edits.map(({path,after})=>({path,after}))}};
  }
  if(agent){
    return runAgent({
      context:{...context,matchingPaths:names,repair:{check,instruction:'Fix the failing test. A previous candidate, if present, failed.'}},
      tool,signal,ask,observation,evaluate,providerLimit:message.providerLimit,checkpoint:message.steerable?recordStep:undefined,
      guard:()=>{guard();validateExecutionContext(repository,selection,executionGrant,recipient);},
      progress:(stage,turn)=>{requests=turn;record(stage);},
    });
  }
  let previous;
  for(let step=1;step<=3;step++){
    guard();
    validateExecutionContext(repository,selection,executionGrant,recipient);
    requests=step;record('Request '+step+' of 3');
    const request={...context,matchingPaths:names,repair:{check,previous,observation,
      instruction:(recipe?'Implement the requested change and keep independent tests passing. '+contract:'Fix the failing test.')+' Return one task with complete replacements against the original files. The previous candidate, if present, failed. Never edit tests. If another file or permission is required, return questions naming the missing path and why, with an empty tasks array.'}};
    const proposal=await ask(request,signal);
    guard();
    const result=await evaluate(proposal,tool);
    if(result.done)return result.value;
    previous=result.feedback.previous;
  }
  throw Error('Repair budget exhausted. No candidate delivered.');
}
