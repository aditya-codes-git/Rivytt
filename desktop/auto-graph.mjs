import {posix} from 'node:path';
import {maxTasks} from './worker-graph.cjs';
import {createHash} from 'node:crypto';
import {checkSnapshot} from './context.mjs';
import {inspectProject} from './project.mjs';
import {runtimeFor,python,go} from './runtime-adapters.mjs';
import {pinSplit} from './delegate.mjs';

const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const words=s=>s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const roles={ui:['frontend','form','view','screen','button','interface'],service:['backend','api','server','endpoint'],auth:['login','auth','signin','authentication'],analytics:['analytics','metrics','reporting']};
const role=name=>Object.keys(roles).find(k=>words(name).some(w=>w===k||roles[k].includes(w)))||'module';
const matches=(stem,text)=>words(text).some(w=>words(stem).includes(w)||role(stem)!=='module'&&role(w)===role(stem));
export const integrationCheck=path=>/(?:^|[/.])integration\.(test|spec)\.[cm]?js$/.test(path);

// Only pair a separate test tree when the basename is unique. The frozen test
// must also import the proposed source before it can enter the graph.
function pairedFiles(files,check,names,adapter){
 const adjacent=files.filter(path=>names.some(name=>posix.join(posix.dirname(check),name)===path));
 if(adjacent.length||adapter||!/(?:^|\/)(?:tests?|__tests__)\//.test(check))return adjacent;
 return files.filter(path=>names.includes(posix.basename(path)));
}

export function validateGraph(parts,selection,allowUnitSuite=false){
 const paths=[...selection.writePaths,...selection.checks].map(path=>path.toLowerCase());
 const names=new Set(paths);
 const units=allowUnitSuite&&Array.isArray(parts)&&selection.checks.length===parts.length&&
   parts.every(p=>!p?.runtime&&/\.(?:test|spec)\.[cm]?js$/.test(p?.check)&&!integrationCheck(p.check));
 if(!Array.isArray(parts)||parts.length<2||parts.length>maxTasks||(!units&&selection.checks.length!==parts.length+1)||
   selection.writePaths.length!==parts.length||selection.allowDelete||selection.newPaths.length||selection.readPaths.length||
   names.size!==paths.length||paths.some(path=>path.split('/').slice(0,-1).some((_,i)=>names.has(path.split('/').slice(0,i+1).join('/')))))
   throw Error('Conflicting ownership or missing integration test.');
 const done=new Set();
 function visit(i,stack){
   const p=parts[i];
   if(!Number.isInteger(i)||!p||p.path!==selection.writePaths[i]||p.check!==selection.checks[i]||
     !p.request?.trim()||!Array.isArray(p.after)||new Set(p.after).size!==p.after.length)throw Error('Invalid task or prerequisite.');
   if(stack.has(i))throw Error('Dependency cycle. Review the shared interface.');
   if(done.has(i))return;
   for(const j of p.after)visit(j,new Set(stack).add(i));
   done.add(i);
 }
 parts.forEach((_,i)=>visit(i,new Set()));
}

// A conservative map. A lone target stays on the existing repair route.
export function discoverGraph(repository,goal,recipient,excluded=[],allowUnitSuite=false){
 const info=inspectProject(repository);
 if(info.dirty||info.truncated||info.discussionOnly)return null;
 const integration=info.checks.filter(integrationCheck);
 if(integration.length>1||(!integration.length&&!allowUnitSuite))return null;
 const candidates=[];
 for(const check of info.checks){
   const adapter=runtimeFor(check);
   const stem=(adapter===python?check.match(/^test_([A-Za-z]\w*)\.py$/):
     adapter===go?check.match(/^([A-Za-z]\w*)_test\.go$/):posix.basename(check).match(/^([a-zA-Z][\w-]*)\.(?:test|spec)\.[cm]?js$/))?.[1];
   if(!stem||check===integration[0])continue;
   const names=adapter===python?[stem+'.py']:adapter===go?[stem+'.go']:[stem+'.js',stem+'.cjs',stem+'.mjs'];
   const files=pairedFiles(info.files,check,names,adapter);
   if(files.length===1)candidates.push({stem,check,path:files[0],adapter});

 }
 let selected=candidates.filter(p=>matches(p.stem,goal));
 // Without a shared contract, require exact module names or an explicit whole-suite
 // request. Only use fully paired Node suites. Never skip an integration check.
 if(!integration.length){
   if(candidates.some(c=>c.adapter)||candidates.length!==info.checks.length)return null;
   const names=new Set(goal.toLowerCase().split(/[^a-z0-9_-]+/));
   selected=candidates.filter(c=>names.has(c.stem.toLowerCase()));
   if(!selected.length&&/\ball (?:the )?(?:failing |broken )?(?:tests|modules)\b/i.test(goal))selected=candidates;
 }
 // Let a named, fully covered integration flow identify the change when no
 // individual module was requested. Never widen a single named target.
 if(integration.length&&!selected.length&&candidates.length>=2&&candidates.length<=maxTasks&&candidates.every(c=>!c.adapter)){
   const [test]=checkSnapshot(repository,[],integration[0],excluded);
   const label=test.text.match(/(?:\btest|require\(['"]node:test['"]\))\s*\(\s*['"]([^'"]+)/)?.[1];
   const labelWords=words(label||'').filter(w=>w.length>=5&&!['check','works','tests','should','integration','returns','correct','handles','fails','passes'].includes(w));
   if(/\b(?:all (?:the )?(?:failing |broken )?(?:tests|modules)|(?:whole|entire) (?:project|repository))\b/i.test(goal)||
      labelWords.some(w=>words(goal).includes(w)))
     selected=candidates;
 }
 if(selected.length<2)return null;
 if(selected.length>maxTasks)throw Error('Choose up to '+maxTasks+' independently checked modules.');
 selected.sort((a,b)=>a.path.localeCompare(b.path));
 const selection={writePaths:selected.map(p=>p.path),checks:[...selected.map(p=>p.check),...integration],readPaths:[],newPaths:[],allowDelete:false};
 const snap=checkSnapshot(repository,[...selection.checks.slice(1),...selection.writePaths],selection.checks[0],excluded);
 const imports=file=>[...file.text.matchAll(/(?:\brequire\s*\(\s*|\bfrom\s+|\bimport\s*)['"]([^'"]+)['"]/g)].map(m=>m[1]).filter(p=>!p.startsWith('node:')).map(p=>{
   const target=posix.join(posix.dirname(file.path),p);
   const i=(p.startsWith('./')||p.startsWith('../'))?selected.findIndex(s=>
     s.path===target||(!s.adapter&&s.path===target+'.js')):-1;
   if(i<0)throw Error('Unapproved dependency. Review shared files in manual mode.');
   return i;
 });
 const n=selected.length;
 const mixed=selected.some(p=>p.adapter);
 if(mixed&&!selected.some(p=>!p.adapter))return null;
 const contract=integration.length?snap[n]:null;
 const covered=new Set(contract?imports(contract):[]);
 // Integration can read frozen contract declarations from selected foreign sources.
 for(const [,path] of (contract?.text||'').matchAll(/\breadFileSync\(\s*['"](?:\.\/)?([A-Za-z][\w-]*\.(?:py|go))['"]\s*,\s*['"]utf8['"]/g)){
   const index=selected.findIndex(p=>p.adapter&&p.path===path);
   if(index<0)throw Error('Integration references an unapproved source.');
   covered.add(index);
 }
 if(contract&&(!contract.text.includes('node:test')||covered.size!==n))throw Error('Integration must exercise all selected modules.');
 const clauses=goal.split(/\s+and\s+|\s+then\s+|[;\n]+/i).map(s=>s.trim()).filter(Boolean);
 const separate=clauses.length===n&&clauses.every(c=>selected.filter(p=>matches(p.stem,c)).length===1)&&
   selected.every(p=>clauses.some(c=>matches(p.stem,c)));
 const parts=selected.map(({path,check,stem,adapter},i)=>{
   const file=snap[selection.checks.length+i],test=snap[i];
   let after;
   if(adapter===python){
     const modules=[...test.text.matchAll(/^\s*(?:from|import) +([A-Za-z]\w*)/gm)].map(m=>m[1]);
     if(!modules.includes(stem)||!modules.includes('unittest'))throw Error('Each Python module needs an independent unittest check.');
     after=new Set(selected.flatMap((p,j)=>j!==i&&p.adapter===python&&
       (modules.includes(p.stem)||new RegExp('^\\s*(?:from|import) +'+p.stem+'\\b','m').test(file.text))?[j]:[]));
   }else if(adapter===go){
     if(!/\bfunc Test[A-Za-z0-9_]+\s*\(/.test(test.text))throw Error('Each Go module needs an independent Go test.');
     if(selected.filter(p=>p.adapter===go).length!==1)throw Error('Mixed graphs support one Go module.');
     after=new Set();
   }else{
     const tests=imports(test);
     if(!tests.includes(i)||!test.text.includes('node:test'))throw Error('Each module needs its own independent Node test.');
     after=new Set([...imports(file),...tests.filter(j=>j!==i)]);
   }
   const request=separate?clauses.find(c=>matches(stem,c)):goal;
   if(/\bthen\b/i.test(goal)){
     if(!separate)throw Error('Clarify the order of dependent changes.');
     for(let j=0;j<n;j++)if(clauses.findIndex(c=>matches(selected[j].stem,c))<clauses.indexOf(request))after.add(j);
   }
   return {path,check,request,role:role(stem),after:[...after].sort(),bytes:Buffer.byteLength(file.text),...(mixed&&{runtime:adapter===python?'python':adapter===go?'go':'node'}),input:hash([file.fileHash,test.fileHash,...(mixed?[contract.fileHash]:[])])};
 });
 validateGraph(parts,selection,allowUnitSuite);
 // Node loads the complete dependency chain even in an isolated unit check.
 for(const part of parts){
   const inputs=new Set(part.after);
   for(const j of inputs)for(const parent of parts[j].after)inputs.add(parent);
   part.after=[...inputs].sort((a,b)=>a-b);
 }
 const pinned=pinSplit(repository,selection,recipient,excluded);
 if(hash(snap)!==pinned.grant.splitBase)throw Error('Project changed while mapping work.');
 return {...pinned,parts};
}

export const routeIdentity=profile=>hash([profile.provider||'codex',profile.account,profile.home,profile.credentials,profile.launcher]);
export const capacityBlocked=(capacity,profile)=>capacity.has(routeIdentity(profile))||capacity.has(hash(profile.account));
export const routeMatch=(profile,part)=>hash([routeIdentity(profile),part.runtime||'node',part.role,part.request,part.input,'buffered-default']);
export const capacityAccounts=(checkpoint,goal,base,now=Date.now())=>new Set(
 checkpoint?.goal===goal&&checkpoint.base===base&&Array.isArray(checkpoint.capacity)?
   checkpoint.capacity.filter(row=>row.until>now).flatMap(row=>row.account?[row.identity,row.account]:[row.identity]):[]
);
// Compare only the same graph, approved identities and frozen inputs.
export const teamKey=(parts,accounts)=>hash(['team-v1',parts,accounts.map(routeIdentity)]);
function matched(rows,profile,part){
 if(part.after.length||!Array.isArray(rows))return;
 const samples=rows.filter(row=>row.key===routeMatch(profile,part)&&Number.isSafeInteger(row.ms)&&row.ms>=0&&Number.isSafeInteger(row.bytes)&&row.bytes>0&&typeof row.passed==='boolean');
 const passed=samples.filter(row=>row.passed).map(row=>row.ms).sort((a,b)=>a-b);
 if(samples.length<3)return;
 return {bytes:Math.ceil(samples.reduce((n,row)=>n+row.bytes,0)/samples.length),count:samples.length,rate:passed.length/samples.length,median:passed[Math.floor((passed.length-1)/2)]??null};
}

// Account IDs come from the local profile store. Never take routing hints from a proposal.
export function assign(parts,profiles,primary,pinned,history={},reuse=[],{capacity=new Set(),observations,teams=[],serial=false,accountLimit=maxTasks}={}){
 const candidates=Object.entries(profiles).filter(([key,p])=>p.account&&['antigravity','codex'].includes(p.provider||'codex')&&
   (!pinned||key===primary)&&p.available!==false&&!capacityBlocked(capacity,p));
 const owners=[],reasons=[];
 let searches=0;
 const depends=(i,j)=>parts[i].after.some(k=>k===j||depends(k,j));
 function choose(i,used,remaining){
   if(++searches>25000)throw Error('Could not resolve the assignment within the routing budget.');
   if(i===parts.length)return true;
   const p=parts[i];
   const bytes=Buffer.byteLength(p.request)+p.bytes+p.after.reduce((sum,j)=>sum+Math.max(parts[j].bytes,8192),0);
   if(reuse[i]){owners[i]=primary;reasons[i]='Recheck locally';return choose(i+1,used,remaining);}
   const eligible=[];
   for(const [key,profile] of candidates){
     const cap=profile.capabilities||{},id=profile.account;
     const budget=remaining.get(id)??cap.remainingCalls;
     if((!used.has(id)&&used.size>=(serial?1:accountLimit))||cap.patch===false||cap.roles&&!cap.roles.includes(p.role)||cap.runtimes&&!cap.runtimes.includes(p.runtime||'node')||
       cap.contextBytes<bytes||budget!==undefined&&(!Number.isInteger(budget)||budget<=0))continue;
     const parallel=owners.slice(0,i).some((k,j)=>!reuse[j]&&profiles[k].account!==id&&!depends(i,j)&&!depends(j,i));
     const complementary=parallel&&owners.slice(0,i).some((k,j)=>!reuse[j]&&!depends(i,j)&&!depends(j,i)&&
       (profiles[k].provider||'codex')!==(profile.provider||'codex'));
     const stats=observations?0:history[hash([id,p.role])]||0;
     const warm=!observations&&cap.warm===true;
     const sample=matched(observations,profile,p);
     // Prefer verified completion. Matched latency is only a bounded tie-breaker.
     const measured=sample?Math.round((sample.rate-.5)*100)-Math.min(3,Math.floor(sample.bytes/8192))+(sample.median===null?0:Math.max(0,4-Math.floor(sample.median/5000))):0;
     const score=measured+(parallel?20:0)+(complementary?1:0)+Math.max(-4,Math.min(4,stats))*2+(warm?2:0)+(key===primary?1:0);
     eligible.push({key,id,score,budget,reason:[parallel?'parallel':null,sample?sample.count+' matched outcomes · '+(sample.median===null?'no verified completion':'median '+sample.median+' ms'):stats>0?'verified before':null,warm?'warm':null,
       budget===undefined?'quota unknown':budget+' calls left'].filter(Boolean).join(' · ')});
   }
   for(const best of eligible.sort((a,b)=>b.score-a.score)){
     owners[i]=best.key;reasons[i]=best.reason;
     const budgets=new Map(remaining);
     if(best.budget!==undefined)budgets.set(best.id,best.budget-1);
     if(choose(i+1,new Set(used).add(best.id),budgets))return true;
   }
   return false;
 }
 if(!choose(0,new Set(),new Map()))throw Error('No eligible assignment within account scope and budget. Review accounts or wait.');
 if(!serial&&new Set(owners.map(key=>profiles[key].account)).size>1){
   const key=teamKey(parts,owners.map(k=>profiles[k]));
   const runs=teams.filter(sample=>sample.key===key);
   if(runs.length&&runs.reduce((total,row)=>total+row.overlapMs-row.integrationMs,0)<=0){
     try{
       const single=assign(parts,profiles,primary,pinned,history,reuse,{capacity,observations,serial:true,accountLimit});
       return {...single,reasons:single.reasons.map(reason=>'Overlap did not cover integration · '+reason)};
     }catch{/* The same scope may require multiple authorized identities even in serial. */}
   }
 }
 return {owners,reasons};
}
export function observationKey(account,role){return hash([account,role]);}
