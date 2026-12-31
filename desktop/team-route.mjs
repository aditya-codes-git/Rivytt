import {assign,routeIdentity} from './auto-graph.mjs';

// Model catalogs are bound to a profile by Core. Never use a name or effort
// supplied by a different provider, or trust model suggestions in project files.
function choices(catalog,profile){
 const google=profile.provider==='antigravity';
 return (catalog?.models||[]).filter(item=>/^[\w.-]{1,100}$/.test(item.id)&&Array.isArray(item.efforts))
   .map(({id,efforts})=>({id,efforts:efforts.filter(e=>/^(none|minimal|low|medium|high|xhigh)$/.test(e)||google&&e==='max')}));
}
function setting(model,effort){
 if(!model||effort&&!model.efforts.includes(effort))throw Error('Selected worker model or effort is unavailable. Refresh the model list.');
 return {model:model.id,...(effort&&{effort})};
}
function workerModel(models,requested){
 if(requested?.model)return setting(models.find(m=>m.id===requested.model),requested.effort);
 const model=models.find(m=>m.id==='gpt-6.2-sol')||models[0];
 return setting(model,model.efforts.includes('medium')?'medium':model.efforts[0]);
}
function reviewModel(models){
 // Favor reasoning support, then the provider's catalog order. Avoid the most
 // expensive effort when high is available. No cross-provider speed claims.
 const reasoning=models.find(m=>m.efforts.includes('high'))||models.find(m=>m.efforts.includes('xhigh'));
 const model=reasoning||models.find(m=>m.efforts.includes('medium'))||models[0];
 const effort=['high','xhigh','medium','max','low','minimal','none'].find(e=>model.efforts.includes(e));
 return {...setting(model,effort),rank:reasoning?2:effort==='medium'?1:0};
}
export const modelLabel=choice=>[choice.model,choice.effort].filter(Boolean).join(' ');

export async function planTeam({parts,profiles,primary,pinned,slots,history,options,input,catalog}){
 const active={...profiles};
 const models=new Map();
 const pick=()=>assign(parts,active,primary,pinned,history,slots,options);
 let route=pick();
 if(!input.deliver)return {route};
 // Probe only people in the proposed team. Discovery sends no project context.
 // A disconnected helper can be removed before the first disclosure.
 for(;;){
   const keys=[...new Set(route.owners.filter((_,i)=>!slots[i]))];
   if(!keys.length)keys.push(primary);
   const missing=keys.filter(key=>!models.has(key));
   if(!missing.length)break;
   for(const key of missing){
     const profile=active[key];
     if(!profile||profile.available===false||options.capacity.has(routeIdentity(profile)))
       throw Error('No available reviewer for the saved changes.');
     let list;
     try{list=choices(await catalog(profile),profile);}catch{list=[];}
     if(!list.length){
       if(key===primary||pinned)throw Error('Could not verify the selected account’s models. Refresh the account and try again.');
       delete active[key];
     }else models.set(key,list);
   }
   route=pick();
 }
 const used=new Map();
 const workers=route.owners.map((key,i)=>{
   if(slots[i])return null;
   const account=profiles[key].account;
   used.set(account,(used.get(account)||0)+1);
   return workerModel(models.get(key),key===primary?input:undefined);
 });
 const remaining=key=>{
   const p=profiles[key],limit=p.capabilities?.remainingCalls;
   return limit===undefined?Infinity:limit-(used.get(p.account)||0);
 };
 const keys=[...new Set(route.owners.filter((_,i)=>!slots[i]))];
 if(!keys.length)keys.push(primary);
 const reviewers=keys.filter(key=>{
   const caps=profiles[key].capabilities||{};
   return caps.review!==false&&remaining(key)>0&&
     (!caps.runtimes||parts.every(part=>caps.runtimes.includes(part.runtime||'node')))&&
     !(caps.contextBytes<Buffer.byteLength(input.text)+parts.reduce((sum,p)=>sum+p.bytes,0));
 }).map(key=>({key,...reviewModel(models.get(key))}));
 reviewers.sort((a,b)=>b.rank-a.rank||Number(b.key===primary)-Number(a.key===primary));
 if(!reviewers.length)throw Error('No authorized reviewer has sufficient capacity. No request sent.');
 const {key,model,effort}=reviewers[0];
 const rounds=remaining(key)>=2?2:1;
 const repairKeys=keys.filter(k=>remaining(k)>(profiles[k].account===profiles[key].account?rounds:0));
 const reviewer={key,index:route.owners.indexOf(key),model,...(effort&&{effort}),rounds};
 const repairs=route.owners.map((k,i)=>!slots[i]&&repairKeys.includes(k));
 const budget=workers.filter(Boolean).length+rounds+Number(repairs.some(Boolean));
 return {route,plan:{workers,reviewer,repairs,budget}};
}
