const {readdirSync}=require('node:fs');
const {setTimeout:delay}=require('node:timers/promises');
const {hash}=require('./goals.cjs');
const {workerIds}=require('./agent-steps.cjs');
const {partsOf,slotsOf,taskId}=require('./worker-graph.cjs');

function scope(row){
  return hash([row.id,row.project,row.revision,row.contextRevision,row.draft?.hash,row.draft?.plan,row.draft?.base,row.draft?.directory,
    ...(row.draft?.team?[row.draft.team]:[])]);
}

function canSaveFolder(draft){
  const edits=draft?.plan?.tasks?.flatMap(task=>task.edits||[])||[];
  return Boolean(draft?.folderDirectory&&edits.length&&edits.every(({path,after})=>
    typeof after==='string'&&!path.split('/').some(part=>part.startsWith('.'))&&
    !/\.(?:test|spec)\.[^.]+$/i.test(path)&&/\.(?:[cm]?[jt]sx?|css|html|md|py|go|rs)$/i.test(path)));
}
function describeResult(draft){
  const files=new Set(),changes=[];
  for(const task of draft?.plan?.tasks||[]){
    const edits=task.edits||[];
    for(const edit of edits)files.add(edit.path);
    const heading=text=>typeof text==='string'?/<h1(?:\s[^>]*)?>([^<>]{1,90})<\/h1>/i.exec(text)?.[1]?.trim():undefined;
    const page=edits.find(edit=>edit.path==='index.html');
    const before=heading(page?.before),after=heading(page?.after);
    const goal=draft.intents?.[task.id]?.goal;
    if(before&&after&&before!==after)changes.push('Changed the main heading from “'+before+'” to “'+after+'”.');
    else if(typeof goal==='string'&&goal.trim())changes.push(goal.trim().replace(/\s+/g,' ').slice(0,150));
  }
  return {changes:[...new Set(changes)].slice(0,3),files:[...files].slice(0,6),totalFiles:files.size,
    checks:[...new Set(draft?.plan?.finalChecks||[])].slice(0,6)};
}
function resultText(draft){
  const result=describeResult(draft);
  const changes=result.changes.join(' ');
  const files=result.files.length?'Files: '+result.files.join(', ')+(result.totalFiles>result.files.length?' and '+(result.totalFiles-result.files.length)+' more':'')+'.':'';
  const checks=result.checks.map(path=>path==='checks/rivytt-browser.test.mjs'?'offline structure and JavaScript syntax':path);
  return [changes,files,checks.length?'Verified: '+checks.join(', ')+'.':''].filter(Boolean).join('\n');
}

// Bind the final plan to the last durable review, including the actual text.
// An earlier pass or a review of a superseded proposal cannot authorize delivery.
function teamReceipt(result,graph,record){
  const {plan,reviewProof:proof}=result;
  const expected=graph.plan.reviewer;
  const steps=record?.steps||[];
  const reviews=steps.filter(step=>step.kind==='review');
  const last=reviews.at(-1)?.outcome;
  const parts=partsOf(graph.lead.checkpoint),v2=graph.plan.version===2;
  const retained=v2?slotsOf(graph.lead.checkpoint):[];
  const attemptsFor=i=>steps.filter(step=>v2?step.taskId===taskId(parts[i]):step.n===workerIds[i]||step.n===workerIds[i]+4);
  const validWorkers=graph.plan.workers.every((setting,i)=>{
    const attempts=attemptsFor(i);
    if(!setting)return attempts.length===0;
    return attempts.some(step=>step.kind==='worker')&&attempts.every(({outcome})=>
      outcome?.status==='verified'&&outcome.provider===(graph.workers[i].provider||'codex')&&
      outcome.model===setting.model&&outcome.effort===setting.effort);
  });
  const paths=parts.map(p=>p.path);
  const edits=plan?.tasks.flatMap(task=>task.edits);
  const files=edits&&paths.map(path=>edits.find(edit=>edit.path===path)).filter(Boolean).map(edit=>({path:edit.path,text:edit.after}));
  if(!files||!proof||proof.version!==1||record?.state!=='reserved'||steps.length>graph.plan.budget||
     !reviews.length||reviews.length!==proof.rounds||reviews.length>expected.rounds||
     !validWorkers||steps.some(step=>!step.finished)||last?.status!=='verified'||last.model!==expected.model||
     last.effort!==expected.effort||last.provider!==(graph.workers[expected.index].provider||'codex')||
     proof.model!==last.model||proof.provider!==last.provider||proof.effort!==last.effort||
     last.artifact!==proof.candidate||hash(files)!==last.artifact||
     edits.length!==paths.length||hash(files.map(file=>file.path))!==hash(paths)||proof.checks!==graph.checks.length||
     ![paths.length,paths.length+1].includes(proof.checks)||
     hash(plan.finalChecks)!==hash(graph.checks)||
     !Array.isArray(proof.corrected)||proof.corrected.some(path=>!paths.includes(path))||
     Boolean(proof.corrected.length)!==(reviews.length===2))throw Error('Combined review does not match the final changes.');
  return {candidate:last.artifact,reviewer:last.model,effort:last.effort,provider:last.provider,
    modules:files.map(({path},i)=>{
      const setting=graph.plan.workers[i];
      const assignment=setting?{provider:graph.workers[i].provider||'codex',...setting}:retained[i]?.assignment;
      return {path,check:graph.checks[i],...assignment,
        ...(v2&&{taskId:taskId(parts[i])}),repaired:!!retained[i]?.repaired||attemptsFor(i).some(step=>step.kind==='repair-worker')};
    }),
    moduleChecksOnly:proof.checks===files.length,
    ...(proof.checks>files.length&&{integration:graph.checks.at(-1)}),
    files:files.length,checks:proof.checks,calls:steps.length,corrected:proof.corrected,
    repairs:steps.filter(step=>step.kind==='repair-worker').length,
    accounts:new Set(graph.workers.filter((_,i)=>graph.plan.workers[i]).map(p=>p.account)).size};
}

async function checkPreview(services,edits,extra=[]){
  const files=Object.fromEntries(edits.map(edit=>[edit.path,edit.after]));
  const {starterPaths}=await import('./bootstrap.mjs');
  const required=starterPaths.concat(require('./app-assets.cjs').assets(extra));
  if(edits.length!==required.length||required.some(path=>!files[path]))throw Error('Unexpected starter files.');
  delete files['README.md'];
  for(const width of [1100,390]){
    let error=false;
    const preview=await services.previewApp(files,undefined,level=>{if(level==='Browser error')error=true;},undefined,true,{width,height:800});
    try{
      const visible=await preview.webContents.executeJavaScriptInIsolatedWorld(999,[{code:
        '!!document.body && (document.body.innerText.trim().length>0 || !!document.querySelector("canvas,svg,img")) && document.documentElement.scrollWidth<=innerWidth+2'}]);
      if(!visible||error)throw Error('Preview failed at '+width+'px. Check for script errors, blank output or horizontal overflow.');
    }finally{if(!preview.isDestroyed())preview.destroy();}
  }
}

// Durable intent is stored with the draft. The scheduler journal owns actual progress.
// Never replay a provider turn or infer authorization from a previous manual task.
function controller({services,runtime,view,invoke,notify}){
  const active=new Set();
  function begin(row,id,savePolicy){
    if(!row.draft?.plan||row.importedScheduler||row.delivery?.state==='running')throw Error('Select a local draft.');
    row.delivery={id,scope:scope(row),state:'running',stage:'Preparing private workspace',
      ...(row.draft.team&&{team:row.draft.team}),
      ...(savePolicy&&canSaveFolder(row.draft)&&{savePolicy}),
      starter:!!(row.draft.browserApp&&!row.draft.template&&row.draft.folderDirectory)};
  }
  const save=row=>{services.conversations.save();notify(row.id);};
  async function run(row){
    const d=row.delivery;
    if(active.has(row.id)||d?.state!=='running')return;
    active.add(row.id);
    function guard(){
      if(d.stop||row.delivery!==d||scope(row)!==d.scope||!row.draft?.plan||
        row.run&&(row.run.path!==require('node:path').join(row.draft.directory,'run')||row.run.kind!=='state'))
        throw Error('Delivery stopped or the draft changed.');
    }
    function stage(text){guard();if(d.stage!==text){d.stage=text;save(row);}}
    const command=(action,data={})=>{guard();return invoke({action,id:row.id,...data},guard);};
    try{
      guard();
      if(!row.run)await command('approve-plan',{revision:row.revision});
      const tasks=row.draft.plan.tasks;
      if(!tasks.length)throw Error('No tasks in this plan.');
      const deadline=Date.now()+300000;
      let starts=0;
      for(;;){
        guard();
        const s=await runtime(row,'');
        guard();
        if(!s.git||s.git.cancelled||s.cancelledAt!=null||s.pausedAt!=null||s.git.staleBase||
          ['failed','cancelled','unresolved','blocked'].includes(s.state)||s.git.verdict==='failed')
          throw Error('Private run stopped. Check the recorded results.');
        if(s.git.published){
          if(s.state!=='passed'||s.git.verdict!=='passed')throw Error('Missing verification evidence.');
          if(s.git.published!==d.commit)throw Error('Unexpected publication. Review the saved run.');
          const applied=view(row).folderApplication;
          const verifiedFollowUp=row.draft.appContract?.kind==='ledger-csv'&&Boolean(row.draft.appContract.baseline);
          if(!applied&&(d.savePolicy||d.starter&&(verifiedFollowUp||readdirSync(row.project).length===0))){
            // Applying a follow-up revalidates the full folder snapshot and exact commit.
            stage('Saving verified changes');
            const result=await command('folder-apply',{commit:d.commit});
            if(result?.saveConflict){
              d.stage='Verified preview ready. Your folder changed during checks, so Rivytt kept your edits.';
              d.saveConflict=true;
              d.state='complete';
              return;
            }
          }
          const record=view(row).folderApplication;
          if(record&&(record.state!=='complete'||record.commit!==d.commit))throw Error('Check the folder backup before continuing.');
          d.stage=record?'Saved to your project':'Ready in a private workspace';
          d.state='complete';return;
        }
        if(Date.now()>deadline)throw Error('Local checks timed out.');
        if(s.coordinator){await delay(350);continue;}
        if(s.state==='passed'){
          stage('Checking changes');
          for(const task of tasks){
            const path='/review/'+task.id;
            const p=await runtime(row,path);
            if(p.receipt){
              // Never supersede a recorded rejection.
              if(p.receipt.verdict!=='approved')throw Error('A reviewer rejected this change.');
            }
            if(p.previewRedacted||!p.diff||p.task!==task.id||!/^([a-f0-9]{40}|[a-f0-9]{64})$/.test(p.commit)||
               !s.tasks.some(t=>t.id===task.id&&t.state==='passed'))throw Error('Incomplete review evidence.');
            const proof=await services.operation({action:'delivery-review',path:row.run.path,runId:row.run.runId,task,commit:p.commit});
            if(!proof.verified)throw Error('Candidate verification failed.');
            guard();
            if(!p.receipt)await runtime(row,path,{task:task.id,commit:p.commit,packetHash:p.packetHash,reviewer:'Rivytt automated policy v1',
              notes:'Independent checks passed. Verified exact file set, contents and modes against the planned edits. No deletions.',verdict:'approved'});
          }
          const gate=s.git.approval;
          if(gate){
            if(gate.last?.decision==='rejected'||s.git.verdict!=='passed'||gate.commit!==s.git.candidate||d.commit&&d.commit!==gate.commit)
              throw Error('Private publication gate changed.');
            if(d.starter&&d.commit!==gate.commit){
              stage('Testing desktop and mobile previews');
              if(tasks.length!==1)throw Error('Unexpected starter plan.');
              const contract=row.draft.appContract;
              if(contract){
                const app=require('./app-contract.cjs');
                const files={...contract.baseline,...Object.fromEntries(tasks[0].edits.map(e=>[e.path,e.after]))};
                if(app.fingerprint(files)!==contract.revision)throw Error('Stale app evidence.');
                const proof=await app.verify(services,files,contract.kind);
                if(proof.revision!==contract.revision)throw Error('Integrated browser check failed: '+proof.failure);
              }else await checkPreview(services,tasks[0].edits,row.draft.assets);
            }
            guard();d.commit=gate.commit;save(row);
            if(!gate.current)await command('control',{control:'approve',commit:d.commit});
          }
        }
        if(++starts>4)throw Error('No further progress. Check the private run.');
        stage(s.state==='passed'?'Integrating verified changes':'Running independent checks');
        await command('control',{control:'start'});
        await delay(300);
      }
    }catch(error){
      d.state=d.stop?'stopped':'attention';
      d.stage=d.stop?'Stopped':error.message.slice(0,240);
      if(d.stop&&row.run)await runtime(row,'/control/cancel',{}).catch(()=>{d.stage='Stop requested. Check run status.';});
    }finally{
      if(d.state==='complete'&&row.delivery===d&&row.draft?.finalReply){
        const reply=row.messages.findLast(message=>message.deliveryRunId===d.id);
        if(reply){
          reply.text=row.draft.finalReply;
          reply.kind='text';
          delete reply.plan;
          delete reply.deliveryRunId;
          const review=row.draft.reviewProof;
          if(review){
            reply.provider=review.provider;
            reply.model=review.model;
            delete reply.accountName;
          }
          d.providerReply=true;
        }
      }
      active.delete(row.id);save(row);
    }
  }
  // Only one embedded scheduler is active at a time. Queue local work independently of renderer IPC.
  let tail=Promise.resolve();
  function enqueue(row){
    tail=tail.then(async()=>{
      const d=row.delivery;
      await run(row);
      if(d&&d===row.delivery&&d.state!=='running')
        await services.core?.goal({op:'goal-delivered',task:row.id,id:d.id,state:d.state});
    }).catch(()=>{ /* Stored delivery and journal survive a Core disconnect. */ });
    return tail;
  }
  return {begin,enqueue,stop(row){row.delivery.stop=true;save(row);}};
}
module.exports={controller,checkPreview,teamReceipt,canSaveFolder,resultText};
