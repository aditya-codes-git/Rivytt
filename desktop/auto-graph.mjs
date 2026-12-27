import {createHash} from 'node:crypto';
import {checkSnapshot} from './context.mjs';
import {inspectProject} from './project.mjs';
import {pinSplit} from './delegate.mjs';

const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const words=s=>s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const roles={ui:['frontend','form','view','screen','button','interface'],service:['backend','api','server','endpoint']};
const role=name=>Object.keys(roles).find(k=>words(name).some(w=>w===k||roles[k].includes(w)))||'module';
const matches=(stem,text)=>words(text).some(w=>words(stem).includes(w)||role(stem)!=='module'&&role(w)===role(stem));

export function validateGraph(parts,selection){
 if(!Array.isArray(parts)||parts.length<2||parts.length>4||selection.checks.length!==parts.length+1||
   selection.writePaths.length!==parts.length||selection.allowDelete||selection.newPaths.length||selection.readPaths.length||
   new Set([...selection.writePaths,...selection.checks].map(p=>p.toLowerCase())).size!==2*parts.length+1)
   throw Error('Conflicting ownership or missing integration test.');
 const done=new Set();
 function visit(i,stack){
   const p=parts[i];
   if(!Number.isInteger(i)||!p||p.path!==selection.writePaths[i]||p.check!==selection.checks[i]||
     !p.request?.trim()||new Set(p.after).size!==p.after.length)throw Error('Invalid task or prerequisite.');
   if(stack.has(i))throw Error('Dependency cycle. Review the shared interface.');
   if(done.has(i))return;
   for(const j of p.after)visit(j,new Set(stack).add(i));
   done.add(i);
 }
 parts.forEach((_,i)=>visit(i,new Set()));
}

// A conservative map. A lone target stays on the existing repair route.
export function discoverGraph(repository,goal,recipient,excluded=[]){
 const info=inspectProject(repository);
 if(info.dirty||info.truncated||info.discussionOnly)return null;
 const integration=info.checks.filter(p=>/^integration\.(test|spec)\.[cm]?js$/.test(p));
 if(integration.length!==1)return null;
 const candidates=[];
 for(const check of info.checks){
   const stem=check.match(/^([a-zA-Z][\w-]*)\.(?:test|spec)\.[cm]?js$/)?.[1];
   if(!stem||check===integration[0])continue;
   const files=info.files.filter(f=>f.split('.')[0]===stem&&/^[\w-]+\.[cm]?js$/.test(f));
   if(files.length===1)candidates.push({stem,check,path:files[0]});
 }
 let selected=candidates.filter(p=>matches(p.stem,goal));
 // Infer both sides of a named feature only when its integration check owns exactly that pair.
 if(!selected.length&&candidates.length===2&&new Set(candidates.map(c=>role(c.stem))).size===2&&
    candidates.every(c=>role(c.stem)!=='module')){
   const [test]=checkSnapshot(repository,[],integration[0],excluded);
   const label=test.text.match(/(?:\btest|require\(['"]node:test['"]\))\s*\(\s*['"]([^'"]+)/)?.[1];
   if(label&&words(label).some(w=>w.length>=5&&!['check','works','tests','should','integration'].includes(w)&&words(goal).includes(w)))
     selected=candidates;
 }
 if(selected.length<2)return null;
 if(selected.length>4)throw Error('Narrow Auto to two to four modules.');
 selected.sort((a,b)=>a.path.localeCompare(b.path));
 const selection={writePaths:selected.map(p=>p.path),checks:[...selected.map(p=>p.check),integration[0]],readPaths:[],newPaths:[],allowDelete:false};
 const snap=checkSnapshot(repository,[...selection.checks.slice(1),...selection.writePaths],selection.checks[0],excluded);
 const imports=file=>[...file.text.matchAll(/(?:\brequire\s*\(\s*|\bfrom\s+|\bimport\s*)['"]([^'"]+)['"]/g)].map(m=>m[1]).filter(p=>!p.startsWith('node:')).map(p=>{
   const i=selected.findIndex(s=>p==='./'+s.path||p==='./'+s.stem);
   if(i<0)throw Error('Unapproved dependency. Review shared files in manual mode.');
   return i;
 });
 const n=selected.length;
 if(new Set(imports(snap[n])).size!==n)throw Error('Integration must exercise all selected modules.');
 const clauses=goal.split(/\s+and\s+|\s+then\s+|[;\n]+/i).map(s=>s.trim()).filter(Boolean);
 const separate=clauses.length===n&&clauses.every(c=>selected.filter(p=>matches(p.stem,c)).length===1)&&
   selected.every(p=>clauses.some(c=>matches(p.stem,c)));
 const parts=selected.map(({path,check,stem},i)=>{
   const file=snap[n+1+i],tests=imports(snap[i]);
   if(!tests.includes(i)||!snap[i].text.includes('node:test'))throw Error('Each module needs its own independent Node test.');
   const after=new Set([...imports(file),...tests.filter(j=>j!==i)]);
   const request=separate?clauses.find(c=>matches(stem,c)):goal;
   if(/\bthen\b/i.test(goal)){
     if(!separate)throw Error('Clarify the order of dependent changes.');
     for(let j=0;j<n;j++)if(clauses.findIndex(c=>matches(selected[j].stem,c))<clauses.indexOf(request))after.add(j);
   }
   return {path,check,request,role:role(stem),after:[...after].sort(),bytes:Buffer.byteLength(file.text),input:hash([file.fileHash,snap[i].fileHash])};
 });
 validateGraph(parts,selection);
 const pinned=pinSplit(repository,selection,recipient,excluded);
 if(hash(snap)!==pinned.grant.splitBase)throw Error('Project changed while mapping work.');
 return {...pinned,parts};
}

// Account IDs come from the local profile store. Never take routing hints from a proposal.
export function assign(parts,profiles,primary,pinned,history={},reuse=[]){
 const candidates=Object.entries(profiles).filter(([key,p])=>p.account&&['antigravity','codex'].includes(p.provider||'codex')&&
   (!pinned||key===primary)&&p.available!==false);
 const owners=[],reasons=[];
 const depends=(i,j)=>parts[i].after.some(k=>k===j||depends(k,j));
 function choose(i,used,remaining){
   if(i===parts.length)return true;
   const p=parts[i];
   const bytes=Buffer.byteLength(p.request)+p.bytes+p.after.reduce((sum,j)=>sum+Math.max(parts[j].bytes,8192),0);
   if(reuse[i]){owners[i]=primary;reasons[i]='Recheck locally';return choose(i+1,used,remaining);}
   const eligible=[];
   for(const [key,profile] of candidates){
     const cap=profile.capabilities||{},id=profile.account;
     const budget=remaining.get(id)??cap.remainingCalls;
     if((!used.has(id)&&used.size>=2)||cap.patch===false||cap.roles&&!cap.roles.includes(p.role)||
       cap.contextBytes<bytes||budget!==undefined&&(!Number.isInteger(budget)||budget<=0))continue;
     const parallel=owners.slice(0,i).some((k,j)=>!reuse[j]&&profiles[k].account!==id&&!depends(i,j)&&!depends(j,i));
     const stats=history[hash([id,p.role])]||0;
     const score=(parallel?20:0)+Math.max(-4,Math.min(4,stats))*2+(cap.warm===true?2:0)+(key===primary?1:0);
     eligible.push({key,id,score,budget,reason:[parallel?'parallel':null,stats>0?'verified before':null,cap.warm?'warm':null,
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
 return {owners,reasons};
}
export function observationKey(account,role){return hash([account,role]);}
