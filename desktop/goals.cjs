const {createHash}=require('node:crypto');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const handoffs=require('./handoff.cjs');
const {slotsOf,partsOf,isAuto}=require('./worker-graph.cjs');
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const policyVersion=1;
const expandedWorkers=process.env.RIVYTT_EXPANDED_WORKERS!=='0';
const buildRequest=/^(?:please )?(?:build|create|develop|make|implement|scaffold)\b/;

function intentText(raw){
  let text=raw.toLowerCase().normalize('NFKC').replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim()
    .replace(/^(?:can|could|would) you (?:please )?(?=build\b|create\b|make\b|implement\b|fix\b|add\b|update\b)/,'');
  // Product requirements in app briefs. Keep refusals and file operations intact.
  if(buildRequest.test(text)){
    text=text.replace(/\bwithout (?:any|an?) account or (?:an? )?api keys?(?=[.,!]|$)/g,'')
      .replace(/\bwithout (?:an? )?api keys?(?: or (?:an? )?external account)?(?=[.,!]|$)/g,'')
      .replace(/\bwithout (?:installing anything|installing (?:any )?(?:packages|dependencies)|(?:any )?(?:package installs|external dependencies))(?=[.!?](?: |$)|$)/g,'')
      .replace(/\bedit, delete, complete, and reopen tasks(?=[.!?](?: |$)|$)/g,'manage task entries')
      .replace(/\b(?:delete|remove) (?:completed |individual )?(?:to-do items|todo items|tasks)(?=[.!?](?: |$)|$)/g,'manage task entries')
      .replace(/\bedit and delete expenses(?=[.!](?: |$)|$)/g,'edit expense entries')
      .replace(/\badd, edit, and delete expenses(?= with (?:an? )?amount\b)/g,'manage expense entries');
  }
  return text;
}
function classify(raw){
  const text=intentText(raw);
  // A constraint on the implementation is separate from a request to avoid edits.
  const intent=text.replace(/\b(?:don't|dont|do not|never) (?:introduce|include|use) (?![^.!?]*\b(?:providers?|models?|cloud|external services?|network|chatgpt|codex|antigravity|ai)\b)[^.!?]*/g,'')
    .replace(/\bwithout (?:adding |introducing )?(?:new )?(?:dependencies|packages|libraries|frameworks)\b/g,'');
  const forbidden=/\b(?:no (?:file |code )?(?:edits?|changes?|writes?|code|coding|implementation)|(?:don't|dont|do not|never|without|avoid|stop|not yet|no need to)\b|read[ -]only|(?:discuss|explain|analysis|review|plan|advice|suggestions?) only|just (?:tell|explain|discuss|review))\b/.test(intent);
  const local=/\b(?:offline only|local[- ]only|no (?:cloud|providers?|models?|ai|network)|(?:don't|do not|dont|never) (?:(?:send|share|upload)\b|use (?:the )?(?:cloud|network|(?:external )?providers?|(?:external )?models?|chatgpt|codex|antigravity|ai)\b))/.test(text);
  const thenAct=/^(?:please )?(?:review|inspect|analyse|analyze|check|test|plan)\b.*(?:\band (?:then )?|\bthen )(?:please )?(?:build|create|implement|fix|repair|add|update|change|refactor)\b/.test(text);
  const plan=!thenAct&&/^(?:please )?(?:(?:give|show|write|make|create|prepare) (?:me )?(?:an? |the )?(?:implementation |migration |project |step-by-step )?)?(?:plan(?:ning)?|roadmap|architecture|propose|design document|outline|strategy|steps to)\b/.test(text);
  const question=!thenAct&&/^(?:please )?(?:what|which|how|why|when|where|is|does|explain|discuss|review|summari[sz]e|describe|tell me|compare|show me|inspect|analyse|analyze|can you explain|check (?:what|how)|list (?:the )?(?:files|contents))\b/.test(text);
  const destructive=/\b(?:delet\w*|remove|wipe|drop|purge|destroy|reset|overwrite|discard|uninstall|deploy|publish|push|commit|merge|force|clean up|credentials?|secrets?)\b/.test(text);
  const change=/\b(?:build|make|create|add|implement|repair|fix|update|change|write|replace|modify|refactor|rename|generate|develop|correct|scaffold)\b/.test(intent);
  const blocked=reason=>({intent:'blocked',reason,criterion:'Clarify the request before dispatch.'});
  if(local)return blocked('This request restricts disclosure. Auto cannot send it to a subscription.');
  if(destructive&&!forbidden&&!plan&&(!question||change))return blocked('Specify the exact target and review destructive or external actions separately.');
  if(plan&&!question)return {intent:'plan',criterion:'Return an ordered plan with validation steps. No edits.'};
  if(forbidden||question||!change&&text.endsWith('?'))return {intent:'ask',criterion:'Answer from available evidence. No edits.'};
  if(!change||/^(?:fix|change|make|update|do|build|add) (?:it|this|that|stuff)(?: better)?[.!]?$/.test(text))
    return blocked('What should change, and how should the result behave?');
  return {intent:'change',criterion:'Prepare a private candidate. Independent checks and review required before application.'};
}

const isRepair=text=>/\b(fix|repair|debug|correct|failing|broken)\b/i.test(text);
function providerConstraint(text){
  // Product requirements such as "sign in with Google" are not permission
  // to send the prompt or source to another account.
  const named=text.match(/\b(?:use|via|with|using|send to|only)\s+(?:only\s+)?(antigravity|chatgpt|codex)\b(?!\s+(?:login|sign[ -]?in|auth\w*|oauth|api|integration|button|sdk|extension)\b)|\b(antigravity|google|chatgpt|codex)\s+only\b|\b(?:use only|only use|send to)\s+(google)\b(?!\s+(?:login|sign[ -]?in|auth\w*|oauth|api|maps|drive|cloud|calendar)\b)/i);
  if(!named)return;
  const both=/\b(?:codex|chatgpt)\s+(?:and|\+)\s+(?:google|antigravity)\b|\b(?:google|antigravity)\s+(?:and|\+)\s+(?:codex|chatgpt)\b/i;
  if(both.test(text)&&!/\bonly\b/i.test(text))return;
  return /^(google|antigravity)$/i.test(named[1]||named[2]||named[3])?'antigravity':'codex';
}
function requestsFilteredCsv(text){
  const [request,...requirements]=text.toLowerCase().trim().split(/[.!]\s+|[.!]$/).filter(Boolean);
  return /^(?:please )?(?:add|implement|create) (?:an? )?(?:(?:filtered )?csv export(?: (?:to|for) (?:this|the) (?:app|tracker))?|export csv button for (?:the )?(?:currently )?filtered expenses)$/.test(request)&&
    requirements.every(line=>/^(?:include date, category, and amount|keep (?:all )?existing data and behavio[u]?r|verify that the export respects the active filters)$/.test(line));
}
function savedFolderRun(row){
  const {run,delivery,folderRun}=row;
  if(delivery?.state!=='complete'||!delivery.commit||!folderRun||run?.path!==join(folderRun,'run'))return;
  try{
    const saved=JSON.parse(readFileSync(join(folderRun,'folder-apply.json'),'utf8'));
    if(saved.state==='complete'&&saved.commit===delivery.commit)return run.runId;
  }catch{/* An unavailable receipt cannot authorize continuation. */}
}
function resolveGoal(row,input,profiles,recipientFor){
  const expenses=/\bexpenses?\b/i.test(input.text)&&/\b(minimum|filter|at least)\b/i.test(input.text);
  const classifyText=expenses?input.text.replace(/\b(?:don't|don’t|do not) change my original files[.!]?\s*$/i,''):input.text;
  const incident=expenses&&/^when i\b[^?]*[.!] (?:please )?(?:fix|repair|correct) (?:it|this|the)\b/i.test(classifyText);
  const classified=classify(incident?'Repair '+classifyText:classifyText);
  const handoffBuild=input.deliver&&row.project&&handoffs.reference.test(input.text.trim())&&
    (classified.intent==='change'||classified.reason==='What should change, and how should the result behave?');
  const result=handoffBuild?{intent:'change',criterion:'Build the agreed requirements in the current folder and verify the result.'}:classified;
  const block=reason=>({...result,reason});
  if(result.reason)return result;
  if(row.importedScheduler)return block('Open a local project to work on its files.');
  const edit=result.intent==='change';
  const continuing=edit&&input.deliver?(savedFolderRun(row)||(
    !row.folderRun&&row.run?.kind==='state'&&row.delivery?.state==='complete'&&row.delivery.commit?row.run.runId:undefined
  )):undefined;
  const selection=continuing?{readPaths:[],writePaths:[],newPaths:[],checks:[]}:row.selection;
  const grant=edit?(continuing?undefined:row.executionGrant):row.contextGrant;
  const all=Object.keys(profiles).filter(key=>profiles[key]?.account&&['codex','antigravity'].includes(profiles[key].provider||'codex'));
  const provider=providerConstraint(input.text);
  const eligible=provider?all.filter(k=>(profiles[k].provider||'codex')===provider):all;
  const profile=input.pin||(provider&&!eligible.includes(input.lead)?undefined:input.lead)||grant?.recipient?.id||eligible[0];
  if(provider&&!eligible.includes(profile))return block('Requested provider unavailable or conflicts with the selected account.');
  if(!all.includes(profile))return block('Connect the selected Google or ChatGPT account, or choose another account.');
  const recipient=recipientFor(profile,profiles[profile]);
  if(grant&&(grant.recipient.id!==profile||grant.recipient.generation!==recipient.generation))
    return block('Account changed. Review the project context for this recipient.');
  const follow=edit&&input.deliver&&row.run&&row.delivery?.state==='complete'&&row.delivery.starter&&
    row.draft?.appContract?.kind==='ledger'&&row.draft.appContract.generation===recipient.generation&&
    row.draft.appContract.recipient===profile&&row.draft.checkedScope===row.contextRevision&&!row.contextExcluded?.length&&
    !row.executionGrant&&!row.contextGrant&&requestsFilteredCsv(input.text);
  if(edit&&row.run&&!follow&&!continuing)return block(row.folderRun&&row.delivery?.state==='complete'?
    'Apply the current result before editing it again.':
    'This run is still private or incomplete. Finish it before continuing.');
  if(edit&&selection.allowDelete)return block('Clear deletion permission in Context before sending this request.');
  if(edit&&grant&&(!selection.checks.length||!(selection.writePaths.length||selection.newPaths.length)))
    return block('Approve editable files and an independent check in Context.');
  const mode=edit?(grant?'plan':'build'):'ask';
  const paths=edit?[...(selection.readPaths||[]),...selection.writePaths,...selection.newPaths,...selection.checks]:
    [...new Set(grant?.ranges.map(r=>r.path)||[])];
  const scope=hash([policyVersion,row.project,profile,recipient.generation,mode,grant||null,edit?selection:null,row.contextExcluded||[],row.contextRevision||0,row.threadEpoch||'',...(continuing?[continuing]:[])]);
  return {...result,...(follow&&{follow:row.draft.appContract.revision}),...(continuing&&{continuing}),profile,account:recipient.name,mode,scope,paths,recipient,
    checks:edit?(grant?selection.checks:isRepair(input.text)?['Find a matching test and verify twice.']:['Browser starter structure and syntax']):[],
    constraint:edit?'Private proposal only. Apply separately.':'Read only. No tools or file changes.'};
}

function goalLedger(db){
  db.exec("CREATE TABLE IF NOT EXISTS goals_v1 (task TEXT NOT NULL,id TEXT NOT NULL,digest TEXT NOT NULL,revision INTEGER NOT NULL,summary TEXT NOT NULL,state TEXT NOT NULL,PRIMARY KEY(task,id),UNIQUE(task,revision)) STRICT; CREATE TABLE IF NOT EXISTS goal_grants_v1 (project TEXT PRIMARY KEY,scope TEXT NOT NULL,expires INTEGER NOT NULL,remaining INTEGER NOT NULL) STRICT");
  return ({op,task,project,scope,id,digest,summary,decision,state})=>{
    const get=()=>db.prepare('SELECT * FROM goals_v1 WHERE task=? AND id=?').get(task,id);
    const rule=()=>db.prepare('SELECT remaining,expires FROM goal_grants_v1 WHERE project=? AND scope=? AND expires>? AND remaining>0').get(project,scope,Date.now());
    if(op==='goal-reserve-local'){
      db.prepare("INSERT INTO goals_v1 SELECT ?,?,?,coalesce(max(revision),0)+1,?,'reserved' FROM goals_v1 WHERE task=?")
        .run(task,id,'repository-report',JSON.stringify(summary),task);
      return true;
    }
    if(op==='goal-existing'){
      const prior=get();
      return prior?prior.digest===digest?'duplicate':'conflict':null;
    }
    if(op==='goal-status')return get()?.state??null;
    if(op==='goal-history')return db.prepare("SELECT revision,json_remove(summary,'$.teamGrant') AS summary,state FROM goals_v1 WHERE task=? ORDER BY revision DESC LIMIT 12").all(task).map(r=>({...JSON.parse(r.summary),revision:r.revision,state:r.state}));
    if(op==='goal-permissions'){
      const grant=db.prepare('SELECT scope,remaining,expires FROM goal_grants_v1 WHERE project=? AND remaining>0 AND expires>?').get(project,Date.now());
      if(!grant)return null;
      const receipt=db.prepare("SELECT summary FROM goals_v1 WHERE json_extract(summary,'$.scope')=? ORDER BY rowid DESC LIMIT 1").get(grant.scope);
      if(!receipt)return null;
      const summary=JSON.parse(receipt.summary);
      return {remaining:grant.remaining,expires:grant.expires,recipient:summary.teamNames?.join(' + ')||summary.account,intent:summary.intent,paths:summary.paths??null};
    }
    if(op==='goal-revoke')return db.prepare('DELETE FROM goal_grants_v1 WHERE project=?').run(project).changes;
    if(op==='goal-rule')return rule()||null;
    if(op==='goal-delivered'){
      if(!['complete','attention','stopped'].includes(state))throw Error('Invalid delivery state');
      return db.prepare("UPDATE goals_v1 SET state=? WHERE task=? AND id=? AND state IN ('reserved','running','uncertain') AND json_extract(summary,'$.delivery')='private-checks-v1'").run(state,task,id).changes;
    }
    if(op==='goal-finish')return db.prepare("UPDATE goals_v1 SET state=? WHERE task=? AND id=? AND state='reserved'").run(state,task,id).changes;
    if(op!=='goal-reserve')throw Error('Unknown goal command');
    db.exec('BEGIN IMMEDIATE');
    try{
      const prior=get();
      if(prior){db.exec('COMMIT');return prior.digest===digest?'duplicate':'conflict';}
      if(decision==='remember')db.prepare('INSERT OR REPLACE INTO goal_grants_v1 VALUES(?,?,?,5)').run(project,scope,Date.now()+3600000);
      if(decision==='remember'||decision==='reuse'){
        if(!rule()){db.exec('ROLLBACK');return 'expired';}
        db.prepare('UPDATE goal_grants_v1 SET remaining=remaining-1 WHERE project=? AND scope=?').run(project,scope);
      }else if(!['once','blocked'].includes(decision))throw Error('Missing decision');
      db.prepare('INSERT INTO goals_v1 SELECT ?,?,?,coalesce(max(revision),0)+1,?,? FROM goals_v1 WHERE task=?')
        .run(task,id,digest,JSON.stringify(summary),decision==='blocked'?'blocked':'reserved',task);
      db.exec('COMMIT');return 'new';
    }catch(error){db.exec('ROLLBACK');throw error;}
  };
}
function coordinator({core,profiles,approveGoal,operation,confirm,askInChat},recipientFor){
  const active=new Set(),epochs=new Map();
  const resolve=(row,input)=>resolveGoal(row,input,profiles(),recipientFor);
  return async (currentRow,input,dispatch,queueGuard)=>{
    let row=currentRow;
    const project=hash(row.project),task=row.id;
    const automatic=!queueGuard&&['full','bypass'].includes(input.permissionMode);
    const prompt=async(title,detail)=>{
      if(input.permissionMode==='bypass'||input.permissionMode==='full'&&!/download|install/i.test(title))return true;
      return input.deliver&&askInChat?(await askInChat(row,title,detail))==='once':confirm(title,detail);
    };
    const allow=automatic?async()=> 'once':input.deliver&&askInChat?(...args)=>askInChat(currentRow,...args):approveGoal;
    const call=(op,data={})=>core.goal({op,task,project,...data});
    if(input.action==='goal-history')return call('goal-history');
    if(input.action==='goal-permissions')return call('goal-permissions');
    if(input.action==='goal-revoke'){
      epochs.set(project,(epochs.get(project)||0)+1);
      return call('goal-revoke');
    }
    const {safeText}=await import('../src/security.ts');
    if(!input.text.trim()||!safeText(input.text))throw Error('Enter a request without credentials.');
    const epoch=epochs.get(project),goal=resolve(row,input);
    const {recipient,scope:base,...brief}=goal;
    const handoff=recipient&&input.deliver&&handoffs.prepareHandoff(currentRow,recipient,goal.intent,input.text,safeText);
    if(!brief.reason&&(handoff?.reason||goal.intent==='change'&&handoffs.reference.test(input.text.trim())&&!handoff))
      brief.reason=handoff?.reason||(handoffs.enabled?'No eligible discussion is available for this build. Describe the app requirements in this chat.':
        'Project handoff is disabled. Describe the requirements in the current prompt.');
    if(goal.continuing)row={...currentRow,run:undefined,draft:undefined,executionGrant:undefined,leadCheckpoint:undefined,
      selection:{readPaths:[],writePaths:[],newPaths:[],checks:[],allowDelete:false}};
    let scope=base;
    const requirement=intentText(input.text);
    const contract=brief.intent==='change'&&input.deliver&&goal.mode==='build'&&require('./app-contract.cjs').select(input.text);
    const freshApp=buildRequest.test(requirement)&&/\bfrom scratch\b/.test(requirement);
    const expenseGoal=!handoff&&!contract&&!(freshApp&&/\b(category|categories|date range)\b/.test(requirement))&&!brief.reason&&brief.intent==='change'&&/\bexpenses?\b/i.test(input.text)&&/\b(minimum|filter|at least)\b/i.test(input.text);
    if(expenseGoal){
      brief.criterion='Check expense rows, inclusive minimum, visible label and totals on mobile and desktop.';
      brief.checks=['Offline Node API','Browser boundary cases'];
    }
    if(!handoff&&!contract&&!freshApp&&!expenseGoal&&!brief.reason&&brief.intent==='change'&&isRepair(input.text)){
      try{goal.flow=require('./browser-flow.cjs').compile(input.text);}
      catch(error){return {...brief,reason:error.message};}
      if(goal.flow){
        goal.text=input.text.trim();
        brief.criterion=goal.flow.target?'Discover a local flow for '+goal.flow.target+' and compare mobile with desktop.':'Replay '+goal.flow.steps.length+' browser steps on mobile and desktop. Expect '+goal.flow.expected+'.';
        brief.checks=['Fresh mobile and desktop previews','Independent project test before delivery'];
        brief.paths=['Local preview inputs reviewed before sharing'];
        scope=goal.scope=hash([base,goal.flow]);
      }
    }
    if(input.action==='goal-preview')return brief;
    if(active.has(task))throw Error('A goal is already being reviewed.');
    active.add(task);
    const id=input.requestId,digest=hash([input.text,input.pin,...(input.lead?['lead',input.lead]:[]),...(input.deliver?['delivery-v1',input.policy,input.model,input.effort,input.permissionMode]:[])]);
    const check=()=>{
      queueGuard?.();
      if(goal.graph?.route.owners.some((key,i)=>!profiles()[key]||goal.graph.identities[i]!==recipientFor(key,profiles()[key]).generation||goal.graph.capabilities[i]!==hash([profiles()[key].capabilities,profiles()[key].available])))throw Error('Worker changed. Review the assignments again.');
      if(goal.handoff&&handoffs.prepareHandoff(currentRow,recipient,goal.intent,input.text,safeText)?.digest!==handoff.digest)
        throw Error('The discussion changed. Review the handoff again.');
      if(epochs.get(project)!==epoch||resolve(currentRow,input).scope!==base)throw Error('Goal scope changed. Review again.');
    };
    try{
      queueGuard?.();
      const prior=await call('goal-existing',{id,digest});
      if(prior==='duplicate')return {reason:'Goal already recorded. Check history before sending another request.'};
      if(prior==='conflict')throw Error('Goal ID was already used for different inputs.');
      if(input.lead&&(!input.deliver||input.pin))throw Error('Choose one lead or one exclusive account.');
      if((input.model||input.effort)&&(!(input.pin||input.lead)||input.effort&&!input.model))throw Error('Choose an available agent model first.');
      // A provider explicitly requested in the prompt may differ from the composer.
      if(input.lead&&input.lead!==goal.profile)input={...input,model:undefined,effort:undefined};
      const repository=row.project,excluded=row.contextExcluded||[];
      if(!brief.reason&&brief.intent==='change'&&!isAuto(row.leadCheckpoint)&&row.leadCheckpoint)
        brief.reason='Resume the saved split first, or start a new task.';
      const defaultModel=profiles()[goal.profile]?.provider==='antigravity'?'gemini-4-hydrogen':'gpt-6.2-sol';
      const usesDefault=input.model===defaultModel&&input.effort==='medium';
      if(input.model&&!usesDefault&&goal.flow)return {reason:'Visual repair uses the workflow model. Select the default model or start a separate chat.'};
      if(goal.flow&&!brief.reason){
        if(queueGuard)return {reason:'Move this browser repair to the composer to review and run it.'};
        check();
        const summary={intent:brief.intent,account:brief.account,criterion:brief.criterion,checks:brief.checks,
          objective:input.text.trim().slice(0,180),requestId:id,at:Date.now(),scope,budget:1};
        // Reserve the request ID before probing. Disclosure still requires the visual-fix prompt.
        const status=await call('goal-reserve',{scope,id,digest,summary,decision:'once'});
        if(status!=='new')return {reason:'Browser goal already recorded. Check history.'};
        let state='interrupted';
        try{
          const conversation=await dispatch({action:'dev',version:1,id:task,requestId:id,op:'fix',profile:goal.profile,
            ...(goal.flow.expected&&{expected:goal.flow.expected})},goal,check);
          state=conversation?'complete':'blocked';
          return conversation?{conversation,profile:goal.profile}:{reason:'Correction cancelled.'};
        }finally{await call('goal-finish',{id,state});}
      }
      const info=!brief.reason&&brief.intent==='change'?await operation({action:'repository',repository}):null;
      if(goal.continuing&&!currentRow.folderRun&&
        (info?.kind!=='git'||info.dirty||info.base!==currentRow.delivery.commit)){
        brief.reason='Integrate the current verified result into a clean checkout before continuing this chat.';
      }
      if(info&&!brief.reason&&expenseGoal){
        if(row.leadCheckpoint||row.draft||row.privateCopy||row.executionGrant||row.pendingGoal||/\b(react|vite|postgres|auth\w*|cloud|database|payments?|python|deploy|sync|android|ios)\b/i.test(input.text)){
          brief.reason='Use a fresh task with the local expense starter, or review the stack and scope manually.';
        }else{
          const match=await operation({action:'node-discovery',repository,goal:input.text,recipient,excluded,selection:row.selection});
          if(!match?.recipe?.web||!match.recipe.filter)brief.reason='The local expense profile requires the approved starter or an empty folder.';
          else{
            goal.expenses=true;goal.proposed=match;
            goal.mode=brief.mode='node';
            brief.paths=match.recipe.blank?[]:match.selection.writePaths;
            scope=goal.scope=hash([base,match.grant,match.recipe]);
          }
        }
      }
      if(info&&!brief.reason&&!expenseGoal&&!handoff&&(isAuto(row.leadCheckpoint)||input.deliver&&info.checks?.length>=2||info.checks?.some((await import('./auto-graph.mjs')).integrationCheck))){
        const mapped=await operation({action:'auto-graph',repository,goal:input.text.trim(),recipient,excluded,allowUnitSuite:!!input.deliver});
        if(mapped){
          const {capacityAccounts}=await import('./auto-graph.mjs');
          const {planTeam,modelLabel}=await import('./team-route.mjs');
          const {prepareLead}=await import('./lead.mjs');
          const {parts,grant,selection}=mapped;
          if(row.executionGrant&&hash(row.selection)!==hash(selection))
            return {...brief,reason:'The proposed tasks differ from your approved scope. Review Context or start a new task.'};
          const prior=isAuto(row.leadCheckpoint)?row.leadCheckpoint:undefined;
          if(!expandedWorkers&&prior?.version===2)
            return {...brief,reason:'Expanded workers are disabled. Restart with expanded workers enabled to resume saved work.'};
          const all=structuredClone(profiles()),primary=all[goal.profile];
          const pinned=!!input.pin||!!providerConstraint(input.text)||!!row.executionGrant&&!prior||
            /\b(?:single|one|selected) (?:agent|account|provider|worker)(?: only)?\b/i.test(input.text);
          const v2=expandedWorkers&&(!prior||prior.version===2);
          if((!v2||!input.deliver)&&parts.length>require('./agent-steps.cjs').workerIds.length)
            return {...brief,reason:'This legacy run supports up to six modules. Start a new project chat to split a larger goal.'};
          const slots=slotsOf(prepareLead(input.text.trim(),parts,grant,primary,primary,prior,[],v2?{version:2}:undefined).checkpoint);
          const capacity=capacityAccounts(prior,input.text.trim(),grant.splitBase);
          let route,plan;
          try{({route,plan}=await planTeam({parts,profiles:all,primary:goal.profile,pinned,history:row.routeHistory,slots,
            options:{capacity,observations:row.routeSamples||[],teams:row.teamSamples||[],...((!v2||!input.deliver)&&{accountLimit:2})},input,
            catalog:profile=>operation({action:'chat-capabilities',profile,traceId:id})}));}
          catch(error){if(!capacity.size)throw error;return {...brief,reason:pinned?
            'The pinned account reported capacity loss. Wait for its cooldown or explicitly choose another account.':
            'No qualified alternative is available within the account and call limits. The verified work is saved.'};}
          const workers=route.owners.map(key=>structuredClone(all[key]));
          if(plan&&v2)plan.version=2;
          const lead=prepareLead(input.text.trim(),parts,grant,primary,primary,prior,workers,plan);
          const lines=parts.map(({path,after,check,request},i)=>{
            const reads=after.map(j=>parts[j].path);
            const who=slots[i]?'Local recheck only · '+slots[i].name:workers[i].name+
              (plan?' ('+(workers[i].provider==='antigravity'?'Antigravity':'Codex')+') · '+modelLabel(plan.workers[i]):' ('+route.owners[i]+')');
            if(plan)return [path+' · '+who,'Check '+check+(reads.length?' · Receives '+reads.join(', '):'')].join('\n');
            return [path+' · '+who+' · '+route.reasons[i],request,
              'Check '+check+(reads.length?' · Receive verified edits from '+reads.join(', '):'')].join('\n');
          });
          if(plan)lines.push((selection.checks.length===parts.length?'Rerun module tests together. No separate integration test.':'Final check · '+selection.checks.at(-1))+(prior?' Earlier attempts may have used quota.':''));
          else lines.push('Integrate only after '+selection.checks.at(-1)+' passes. '+slots.filter(s=>!s).length+' initial requests for this approval. Previously interrupted requests may have consumed quota. No history or test bodies shared.');
          if(capacity.size)lines.push('Resume after capacity loss. The unavailable account is excluded. Approve these exact recipients and files before any new call.');
          const reviewer=plan&&all[plan.reviewer.key];
          if(plan)lines.push('Review combined edits with '+reviewer.name+' · '+modelLabel(plan.reviewer)+'. Share the goal and resulting source for '+selection.writePaths.join(', ')+'. Up to '+plan.budget+' calls total including corrections and review.');
          const identities=route.owners.map(key=>recipientFor(key,all[key]).generation);
          goal.graph={lead,workers,route,lines,plan,checks:selection.checks,identities,
            capabilities:workers.map(w=>hash([w.capabilities,w.available]))};
          if(plan){
            const names=[...new Set([...workers.filter((_,i)=>!slots[i]),reviewer].map(p=>p.name))];
            goal.graph.names=names;
            goal.graph.overview=names.join(' + ')+' · Up to '+plan.budget+' requests\n'+
              'Share this goal and scoped files for private edits and review. Tests stay local. Your folder stays unchanged.';
          }
          goal.proposed={grant,selection};
          brief.mode=goal.mode='plan';
          brief.paths=selection.writePaths;
          brief.checks=selection.checks;
          if(!plan&&parts.some(part=>part.runtime))lines.push('Run frozen baseline and integration checks locally. At most one repair request may go to the same approved account after a failing check.');
          brief.criterion='Verify each task privately, then rerun all checks together.';
          // Remember only the exact source snapshot, per-file recipients, read
          // edges, models and budget. Each request still gets a new plan digest.
          scope=goal.scope=plan?hash([base,grant,identities,route.owners,parts.map(p=>p.after),plan]):hash([base,lead.approval,route]);
        }else if(isAuto(row.leadCheckpoint)||row.executionGrant?.splitBase){
          brief.reason='Restate all modules to revise the graph, or start a new task.';
        }
      }
      if(!brief.reason&&!goal.expenses&&!goal.graph&&(brief.mode==='build'||(brief.mode==='plan'&&isRepair(input.text)))){
        if(goal.follow){
          goal.appContract='ledger-csv';
          scope=goal.scope=hash([base,'ledger-csv',goal.follow]);
          brief.checks=['Existing behavior','Filtered CSV contents at 390 and 1100 px'];
          brief.criterion='Verify the export privately and save only against the unchanged generated app.';
        }else if(info.empty){
          if(contract){goal.appContract=contract;brief.checks=['Frozen browser interactions at 390 and 1100 px','Offline syntax and structure'];brief.criterion='Verify behavior before saving. One automatic correction allowed.';}
          const stack=requirement.replace(/\bat \d{2,4} ?px mobile width\b/g,'').replace(/\b(?:work on|on|for) mobile\b/g,'').replace(/\bdesktop and mobile\b/g,'');
          const template=buildRequest.test(stack)&&(/\bvite\b.*\b(?:to-do|todo|task list)\b|\b(?:to-do|todo|task list)\b.*\bvite\b/.test(stack)?'vite':
            /\bnode(?:\.js)?\b.*\b(?:json endpoint|http server)\b/.test(stack)?'http':undefined);
          if(template){
            goal.mode=brief.mode=template;
            goal.appContract=undefined;
            brief.checks=[template==='vite'?'Build and task persistence':'HTTP response and health endpoint'];
            scope=goal.scope=hash([base,template]);
          }else if(!contract&&!handoff?.buildsPrior&&!/\b(web|browser|html|website|landing page|portfolio|app|page|game)\b/i.test(input.text)||
             /\b(database|backend|server|api|react|vite|next\.?js|python|postgres|payment|native|ios|android|mobile app|full[- ]?stack|auth\w*)\b/i.test(stack))
            brief.reason='This starter needs a standalone HTML, CSS and JavaScript app. Describe the app without a backend or framework.';
        }else if(info.discussionOnly||info.dirty&&!isRepair(input.text)||!info.checks?.length){
          brief.reason='Use a clean project snapshot with an independent check, or choose files and a check in Context.';
        }else if(info.checks.includes('checks/rivytt-browser.test.mjs')&&!row.executionGrant){
          const match=await operation({action:'browser-edit-discovery',repository,recipient,excluded});
          if(!match){
            brief.reason='The browser check or app files changed. Choose the files and an independent check in Context.';
          }else{
            goal.proposed=match;
            goal.mode=brief.mode='plan';
            brief.checks=match.selection.checks;
            brief.paths=[...match.selection.writePaths,...match.selection.readPaths];
            brief.criterion='Verify offline structure and syntax against the existing check. Review the new behavior before applying.';
            scope=goal.scope=hash([base,match.grant]);
          }
        }else if(isRepair(input.text)){
          const match=await operation({action:'agent-discovery',repository,goal:input.text,recipient,excluded});
          if(row.executionGrant&&hash(row.selection)!==hash(match?.selection||null)){
            brief.reason='The detected repair differs from your selection. Review Context or start a new task.';
          }else if(!match){
            brief.reason='No unique supported Node, Python or Go test. Name the failing test and the file to fix.';
          }else{
            goal.agent=true;goal.proposed=match;
            goal.mode=brief.mode='plan';
            brief.paths=[...match.selection.readPaths,...match.selection.writePaths];
            brief.checks=match.selection.checks;
            brief.criterion=(match.runtime||'Node')+' · Reproduce the failure and pass the frozen test twice. Review remaining requirements manually.';
            scope=goal.scope=hash([base,'agent-v1',match.grant]);
          }
        }else{
          const {selection}=await operation({action:'context-suggestion',repository,goal:input.text,excluded});
          if(!selection.checks.length||!selection.writePaths.length||selection.allowDelete||
            selection.writePaths.some(path=>!selection.checks.some(test=>test.replace(/\.(test|spec)\.[cm]?js$/,'')===path.replace(/\.[^.]+$/,'')))){
            brief.reason='No clear source and test match. Name the file and its independent check, or select them in Context.';
          }else{
            const grant=await operation({action:'context-execution-approve',repository,selection,recipient});
            goal.proposed={selection,grant};
            goal.mode=brief.mode='plan';
            brief.checks=selection.checks;
            brief.paths=[...selection.writePaths,...selection.readPaths,...selection.checks];
            scope=goal.scope=hash([base,grant]);
          }
        }
      }
      if(!brief.reason&&brief.mode==='ask'&&repository){
        const {asksForProjectOverview}=await import('./context.mjs');
        const overview=asksForProjectOverview(input.text);
        const namesSource=/\b[\w-]+\.(?:[cm]?[jt]sx?|py|go|rs|css|html|md|json|toml)\b/i.test(input.text);
        const followUp=!namesSource&&/\b(?:it|that|those|them|these|this|what about|and how|and what)\b/i.test(input.text);
        const last=row.messages?.findLast(message=>message.role==='assistant'&&message.status==='complete');
        const previous=followUp&&!overview&&last?.contextKey?.startsWith('goal:')&&
          last.contextKey.endsWith(':'+String(row.threadEpoch||''))&&last.contextReceipt?.revision===(row.contextRevision||0)+1
          ?last.contextReceipt:undefined;
        if((overview||namesSource||previous)&&row.contextRequired&&!row.contextGrant?.ranges.length){
          brief.reason='Approve project sources in Context before asking about this folder. No model request made.';
        }else if(!row.contextGrant&&!row.contextRequired&&(overview||namesSource||previous||
          /\b(project|repository|codebase|reach(?:es)?|flows?|filter|files?|function|module|this app)\b/i.test(input.text))){
          const suggestion=await operation({action:'context-suggest',repository,recipient:goal.recipient,query:input.text,excluded,previous});
          const ranges=suggestion.ranges.slice(0,3);
          if(ranges.length){
            brief.paths=ranges.map(r=>r.path+' L'+r.startLine+'–'+r.endLine);
            scope=goal.scope=hash([base,suggestion.binding,ranges.map(r=>[r.path,r.fileHash,r.rangeHash])]);
            goal.ranges=ranges;
            goal.contextBinding=suggestion.binding;
          }else if(overview||namesSource||previous){
            brief.reason='No eligible project sources found. The folder may be empty or its files excluded. No model request made.';
          }
        }
      }
      if(input.model&&!usesDefault&&goal.graph&&!goal.graph.plan)brief.reason='Choose a model through the project composer.';
      let decision='blocked';
      if(!brief.reason){
        if(handoff){
          const workspace=info||await operation({action:'repository',repository});
          if(!workspace.base||workspace.dirty)return {reason:'Use a verified clean project to hand off this discussion.'};
          const commit=savedFolderRun(currentRow)&&currentRow.delivery.commit;
          const checkpoint=/^[a-f0-9]{40,64}$/.test(commit||'')?commit:undefined;
          goal.handoff={binding:handoffs.binding(workspace),items:handoff.items,bytes:handoff.bytes,...(checkpoint&&{checkpoint})};
          goal.handoffSources=[...new Set(brief.paths)];
          scope=goal.scope=hash([scope,'handoff-v1',handoff.digest,goal.handoff.binding,checkpoint]);
        }
        check();
        const trusted=input.deliver&&input.policy==='trusted'&&!goal.graph&&!goal.expenses&&!goal.proposed?.prepare;
        const cross=goal.graph?.route.owners.some((key,i)=>key!==goal.profile&&!slotsOf(goal.graph.lead.checkpoint)[i]);
        const canRemember=input.policy!=='ask'&&(goal.mode==='ask'||trusted||!!goal.graph?.plan||!!goal.handoff);
        if(trusted)scope=hash([scope,'trusted',goal.mode]);
        const rule=canRemember&&await call('goal-rule',{scope});
        goal.deliver=input.deliver===true&&brief.intent==='change';
        if(goal.deliver)brief.constraint='Run checks and integrate privately. Save new offline apps only into empty folders.';
        const details=[row.project,brief.constraint,brief.criterion,
          goal.expenses?'Offline Node expense starter. Share your request, test name and scoped module sources. Up to 3 calls including prior edits. Run independent Docker checks and local previews. No original changes.':goal.agent?'Up to 3 model calls per goal. The agent can read and search only the listed sources. Includes earlier candidate edits and pass/fail counts. Test body and output stay local. Run in offline Docker for up to 210 seconds: '+brief.checks.join(', '):'Shares the request, project name and same-scope history.',
          brief.paths.length?'Share these sources: '+brief.paths.join(', '):'No project files.',
          goal.proposed?'Private edit targets: '+[...goal.proposed.selection.writePaths,...goal.proposed.selection.newPaths].join(', '):'',
          row.contextGrant?.note&&goal.mode==='ask'?'Includes the approved note.':'',
          canRemember&&'A saved decision applies only to this project, account, scope and route. Revoke it in Auto.'].filter(Boolean).join('\n');
        // Send authorizes the chosen recipient for the prompt. New disclosures still require consent.
        const promptOnly=input.deliver&&!goal.ranges&&!goal.graph&&!goal.proposed&&!brief.paths.length&&
          !(goal.mode==='ask'?row.contextGrant:row.executionGrant);
        const scoped=input.deliver&&!goal.ranges&&!goal.graph&&!goal.proposed&&
          (goal.mode==='ask'?!!row.contextGrant:!!row.executionGrant);
        decision=goal.handoff?rule?'reuse':await askInChat(row,'Share earlier requirements with '+goal.account+'?',
          [details,...(goal.handoff.checkpoint?['Last verified save: '+goal.handoff.checkpoint]:[]),
            'Earlier user messages to share:',...handoff.items.map(item=>item.text)].join('\n\n'),canRemember,'Continue in this folder with the selected account.'):
          input.policy!=='ask'&&!queueGuard?.changedGrant&&(promptOnly||scoped||goal.agent&&row.executionGrant&&hash(row.executionGrant)===hash(goal.proposed?.grant))?'once':
          queueGuard&&!rule?await askInChat(row,'Review queued message for '+goal.account+'?',details,canRemember):
          goal.expenses?(await prompt('Allow change with '+goal.account+'?',details)?'once':'cancel'):
          goal.graph?.plan&&rule?'reuse':
          goal.graph?.plan&&askInChat&&(cross||!automatic)?
            await askInChat(row,cross?'Share this task with the team?':'Allow private edits and review?',
              [row.project,...goal.graph.lines].join('\n\n'),canRemember,goal.graph.overview):
          goal.graph?(await prompt('Approve private assignments once?', [row.project,...goal.graph.lines].join('\n\n'))?'once':'cancel'):
          rule&&input.policy!=='ask'?'reuse':goal.ranges&&!automatic&&input.deliver&&askInChat?
            await askInChat(row,'Share project sources with '+goal.account+'?',details,canRemember):
            await allow('Allow '+goal.intent+' with '+goal.account+'?',details,canRemember);
        if(!canRemember&&decision==='remember')decision='once';
        if(!['once','remember','reuse'].includes(decision))return {reason:'Canceled. Nothing sent.'};
        check();
        if(goal.handoff){
          if(handoffs.binding(await operation({action:'repository',repository}))!==goal.handoff.binding)
            return {reason:'The project changed after handoff approval. Review again.'};
          check();
        }
      }
      const summary={...(input.permissionMode&&{permissionMode:input.permissionMode}),...(goal.deliver&&{delivery:'private-checks-v1'}),intent:brief.intent,reason:brief.reason,account:brief.account,criterion:brief.criterion,
        constraint:brief.constraint,checks:brief.checks,paths:brief.paths,requestId:id,objective:input.text.trim().slice(0,180),
        at:Date.now(),...(goal.graph&&{assignments:goal.graph.lines}),budget:goal.graph?.plan?.budget??(goal.graph?slotsOf(goal.graph.lead.checkpoint).filter(slot=>!slot).length+(partsOf(goal.graph.lead.checkpoint).some(part=>part.runtime)?1:0):goal.agent?3:goal.appContract?2:decision==='remember'?5:1),scope};
      if(goal.graph?.plan){
        summary.teamNames=goal.graph.names;
        summary.teamGrant=require('./agent-steps.cjs').teamGrant(goal.graph.plan,goal.graph.workers,goal.graph.lead.checkpoint);
      }
      const reserved=await call('goal-reserve',{scope,id,digest,summary,decision});
      if(reserved==='duplicate')return {reason:'Goal already recorded. Check history before sending another request.'};
      if(reserved!=='new')throw Error('Goal ID or approval expired. Review again.');
      if(brief.reason)return brief;
      let state='uncertain';
      try{
        if(goal.proposed?.prepare){
          if(!await prompt('Download the pinned six 1.17.0 Python wheel?', 'Fetch 11,050 bytes from files.pythonhosted.org. No project data is uploaded. SHA-256 verification is required. Tests stay offline.')){
            state='blocked';return {reason:'Dependency download declined. No model request made.'};
          }
          check();
          await operation({action:'prepare-wheel'});
        }
        if(goal.ranges){
          goal.manifest=await operation({action:'context-approve',repository,input:{ranges:goal.ranges,excluded},recipient,revision:(row.contextRevision||0)+1});
          if(goal.contextBinding&&(goal.manifest.branch!==goal.contextBinding.branch||goal.manifest.policyHash!==goal.contextBinding.policyHash))
            throw Error('Project branch or source policy changed. Review the new scope.');
        }
        check();
        const conversation=await dispatch({action:'send',model:input.model,effort:input.effort,version:1,id:task,requestId:id,profile:goal.profile,
          mode:goal.mode,text:input.text.trim()},goal,check);
        state=conversation.delivery?.id===id?conversation.delivery.state:conversation.turn?.id===id?conversation.turn.status:'blocked';
        if(goal.agent&&state==='complete'&&currentRow.pendingGoal)state='needs scope review';
        return {conversation,profile:goal.profile};
      }finally{await call('goal-finish',{id,state});}
    }finally{active.delete(task);}
  };
}
module.exports={classify,resolveGoal,goalLedger,hash,coordinator,savedFolderRun};
