const {createHash,randomUUID}=require('node:crypto');
const {diagnose,discover,summary}=require('./browser-flow.cjs');
const {probeStack}=require('./browser-profile.cjs');
const target='src/Expenses.jsx';

async function proposeStackRepair({row,input,services,session,valid,profile,recipient,signal,flow}){
 const {safeText}=await import('../src/security.ts');
 const {copy}=session;
 if(!copy.seeded)throw Error('Use the built-in expense tracker for a repair in the running workspace.');
 if(session.repair)throw Error('Review or discard the pending private repair first.');
 copy.check();
 const snapshot=await session.tree();
 const source=snapshot.files.find(file=>file.path===target);
 if(!source||Buffer.byteLength(source.text)>8192||!safeText(source.text))throw Error('The expense component cannot be shared safely.');
 async function guard(){
   signal.throwIfAborted();
   if(!valid()||(await session.tree()).revision!==snapshot.revision||!valid())
     throw Error('Workspace changed. Review the current revision and retry.');
   copy.check();
 }
 await guard();
 const before=await probeStack(services,copy,snapshot.files,signal,async(bundle,api)=>{
   if(flow.target)flow=await discover(services,bundle,flow,signal,api);
   return diagnose(services,bundle,flow,signal,api);
 });
 await guard();
 if(before.passed)throw Error('Both browser widths already pass. No request sent.');
 if(!safeText(JSON.stringify(flow)))throw Error('Unsafe browser evidence.');
 const instruction='Fix the expense component at mobile and desktop widths. Preserve the existing API and functionality. Reproduce these synthetic steps and outcome: '+JSON.stringify(flow);
 if(!await services.confirm('Ask '+recipient.name+' to repair the private expense preview?',
   summary(before)+'\n\n'+instruction+'\n\nOne call. Share only '+target+' and the synthetic steps. The live SQLite data, test output and other files stay local. Review the verified replacement before updating the preview.'))return;
 await guard();
 const {text:after,finalReply}=await services.core.effect(row.id,'stack-browser-repair',async()=>{
   await guard();
   return services.operation({action:'private-edit',profile,source,instruction,revision:snapshot.revision,traceId:input.requestId},{signal});
 },input.requestId);
 await guard();
 const files=snapshot.files.map(file=>file.path===target?{path:target,text:after}:file);
 const proof=await probeStack(services,copy,files,signal,(bundle,api)=>diagnose(services,bundle,flow,signal,api));
 await guard();
 if(!proof.passed)throw Error('The candidate failed the browser check. Private workspace unchanged.');
 const id=createHash('sha256').update(randomUUID()).digest('hex');
 return {id,base:snapshot.revision,path:target,before:source.text,after,finalReply,evidence:[summary(before),summary(proof)]};
}
module.exports={proposeStackRepair};
