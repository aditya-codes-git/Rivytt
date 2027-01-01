const {createHash}=require('node:crypto');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');

async function prepareCopy(row,services,kind){
 const {contextIndex,previewRange}=await import('./context.mjs');
 const {fingerprint}=await import('./private-tree.mjs');
 const {templates}=await import('./templates.mjs');
 const {viteCache,lockDigest}=await import('./vite-cache.mjs');
 const {safeText}=await import('../src/security.ts');
 const vite=kind==='vite'||kind==='vite-hot';
 const {lstatSync}=require('node:fs'),{join}=require('node:path');
 const read=()=>{
   const index=contextIndex(row.project,row.contextExcluded);
   const names=new Set(index.files.map(f=>f.path));
   const get=path=>previewRange(row.project,{path,wholeFile:true},row.contextExcluded).text;
   if(vite){
     if(!names.has('package.json')||!names.has('main.ts')||!names.has('index.html')||!names.has('styles.css')||
       hash(JSON.parse(get('package.json')))!==hash(JSON.parse(templates.vite.seeds['package.json']))||
       ['yarn.lock','package-lock.json','pnpm-lock.yaml','npm-shrinkwrap.json','bun.lock','bun.lockb'].some(p=>lstatSync(join(row.project,p),{throwIfNoEntry:false})))
       throw Error('Use the Rivytt Vite starter with its pinned package.json and built-in dependency lock. External locks are unsupported.');
   }else if(!names.has('server.cjs'))throw Error('Add server.cjs listening on process.env.PORT, or start a static preview.');
   const paths=vite?['main.ts','index.html','styles.css']:['server.cjs','index.html','styles.css','app.js','client.js','ui.cjs','api.cjs'].filter(p=>names.has(p));
   const files=paths.map(path=>({path,text:get(path)}));
   if(files.some(f=>typeof f.text!=='string'||!safeText(f.text)||Buffer.byteLength(f.text)>8192))throw Error('Unsafe or oversized private input.');
   return files;
 };
 const base=read(),scope=row.contextRevision,revision=row.revision;
 const seed=hash([kind,fingerprint(base),scope,vite?lockDigest:null]);
 const prior=row.privateCopy;
 if(prior&&prior.seed!==seed)throw Error('Project or permissions changed. Start a new task or discard the saved private copy.');
 let files=prior?.files||base;
 const draft=row.draft;
 if(draft){
   const candidate=base.map(file=>({...file}));
   const edits=draft.plan?.tasks?.flatMap(task=>task.edits);
   if(!edits?.length)throw Error('No previewable candidate in this plan.');
   for(const edit of edits){
     const file=candidate.find(f=>f.path===edit.path);
     if(!file||file.text!==edit.before||typeof edit.after!=='string'||!safeText(edit.after)||Buffer.byteLength(edit.after)>8192)
       throw Error('Plan does not match this private server manifest. Review the changes first.');
     file.text=edit.after;
   }
   if(prior&&fingerprint(candidate)!==prior.revision)throw Error('Saved revision differs from this plan. Review it before discarding.');
   files=candidate;
 }
 if(prior&&(prior.revision!==fingerprint(files)||files.length!==base.length||files.some((f,i)=>f.path!==base[i].path||typeof f.text!=='string'||!safeText(f.text)||Buffer.byteLength(f.text)>8192)))
   throw Error('Saved private copy changed. Discard and reopen.');
 const authorized=()=>row.draft===draft&&row.contextRevision===scope&&row.revision===revision;
 const check=()=>{
   if(!authorized()||fingerprint(read())!==fingerprint(base))
     throw Error('Owner files or task changed. Reopen the private workspace.');
 };
 if(!await services.confirm(vite?'Run pinned Vite server?':'Run private Node server?',
   (prior?'Resume saved revision '+prior.revision.slice(0,12):draft?'Preview proposed revision '+fingerprint(files).slice(0,12):'Copy selected local files')+'\n'+base.map(f=>f.path).join('\n')+
   '\nPrivate Docker shell for ten minutes. No host mounts or external network. Saved revisions stay in local task history. Unsaved terminal edits expire with the shell.'))return;
 check();
 let cache;
 if(vite){
   cache={directory:services.projects,lock:lockDigest,hot:kind==='vite-hot'};
   const signal=AbortSignal.timeout(120000);
   try{await viteCache(cache.directory,signal);}
   catch(error){
     if(!error.message.includes('incomplete'))throw error;
     if(!await services.confirm('Prepare pinned Vite dependencies?', 'Download reviewed archives from registry.npmjs.org, up to 48 MiB. Verify SHA-512. No lifecycle scripts or project uploads.'))return;
     check();
     await viteCache(cache.directory,signal,true);
   }
   check();
 }
 return {files,base,cache,seed,check,authorized,kind,planned:!!draft};
}

async function prepareStackCopy(row,services,kind='stack'){
 const next=kind==='next';
 const select=next?(await import('./next-profile.mjs')).selectNext:(await import('./stack-profile.mjs')).selectStack;
 const {fingerprint,stackFileLimit,stackTotalLimit,stackPath,nextPath}=await import('./private-tree.mjs');
 const {viteCache}=await import('./vite-cache.mjs');
 const {safeText}=await import('../src/security.ts');
 if(row.run||row.draft||row.pendingGoal)throw Error('Open a fresh task for this private stack.');
 const {files:inputs,lock,seeded,aliases}=select(row.project,row.contextExcluded);
 const base=inputs.filter(file=>(next?nextPath:stackPath)(file.path));
 const approved=hash(inputs),revision=row.revision,scope=row.contextRevision,project=row.project;
 const seed=hash([kind,approved,scope]);
 const prior=row.privateCopy;
 if(prior&&(prior.kind!==kind||prior.seed!==seed))throw Error('Owner source or scope changed. Discard the saved private copy and review again.');
 const sources=prior?.files||base;
 if(sources.length!==base.length||sources.some((file,i)=>file.path!==base[i].path||typeof file.text!=='string'||!safeText(file.text)||Buffer.byteLength(file.text)>stackFileLimit)||
    sources.reduce((sum,file)=>sum+Buffer.byteLength(file.text),0)>stackTotalLimit||prior&&fingerprint(sources)!==prior.revision)
   throw Error('Saved stack revision changed.');
 const authorized=()=>row.project===project&&row.revision===revision&&row.contextRevision===scope&&!row.run&&!row.draft;
 const check=()=>{
   if(!authorized()||hash(select(project,row.contextExcluded).files)!==approved)
     throw Error('Private stack inputs changed. Review again.');
 };
 if(!await services.confirm(next?'Start the private Next.js workspace?':'Start the private React and Express workspace?',
   (seeded?(next?'Build the Next.js starter in a private copy.':'Build the expense starter in a private copy.'):'Copy approved workspace files.')+'\n'+inputs.map(file=>file.path).join('\n')+
   (next?'\nBuild one static Next.js page in private Docker storage.':'\nTwo loopback services. SQLite data stays inside this lease.')+' No network, owner mounts, credentials or automatic publication.'))return;
 check();
 const cache={directory:services.projects,lock};
 const signal=AbortSignal.timeout(120000),profile=next?'next':true;
 try{await viteCache(cache.directory,signal,false,profile);}
 catch(error){
   if(!error.message.includes('incomplete'))throw error;
   if(!await services.confirm('Prepare approved stack dependencies?',
     (next?'Fetch up to 136 MiB of pinned Next.js and React archives':'Fetch pinned public Vite, React and Express archives')+' from registry.npmjs.org. Verify SHA-512. No project uploads or lifecycle scripts.'))return;
   check();await viteCache(cache.directory,signal,true,profile);
 }
 check();
 return {files:sources,base,cache,seed,seeded,aliases,authorized,check,kind};
}

async function editCopy(row,services,entry,input,active){
 const {safeText}=await import('../src/security.ts');
 const {path,op}=input;
 const current=await entry.tree();
 const guard=()=>{
   if(!active()||input.revision!==current.revision||row.run||row.draft||row.pendingGoal)throw Error('Revision conflict. Reload the private copy or finish review.');
   entry.copy.check();
 };
 guard();
 const source=current.files.find(f=>f.path===path);
 let text=input.text;
 if(op!=='checkpoint'&&!source)throw Error('Choose a tracked file.');
 if(op==='worker'){
   const profile=services.profiles()[input.profile];
   if(!Object.hasOwn(services.profiles(),input.profile)||!profile?.account||!input.requestId||!text?.trim()||!safeText(text)||
     process.env.RIVYTT_LOCAL_ONLY==='1'||row.localOnly)throw Error('Choose a connected account and a safe instruction.');
   const identity=hash(profile);
   if(!await services.confirm('Edit '+path+' with '+profile.name+'?', 'Share only '+path+' at '+current.revision.slice(0,12)+' and this instruction for one proposal:\n'+text+'\nNo terminal history, test results or credentials. Review before delivery.'))return;
   const validate=()=>{guard();if(hash(services.profiles()[input.profile]||null)!==identity)throw Error('Recipient changed.');};
   validate();
   const proposal=await services.core.effect(row.id,'private-edit',async()=>{
     validate();
     if((await entry.tree()).revision!==current.revision)throw Error('Revision changed before dispatch.');
     validate();
     return services.operation({action:'private-edit',profile,source,instruction:text,revision:current.revision,traceId:input.requestId});
   },input.requestId);
   text=proposal.text;
   validate();
 }
 guard();
 const updated=op==='checkpoint'?current:await entry.save({revision:current.revision,path,text});
 if(!active())throw Error('Private session ended before save.');
 const previous=row.privateCopy;
 row.privateCopy={seed:entry.copy.seed,files:updated.files,revision:updated.revision,kind:entry.copy.kind};
 try{services.conversations.save();}catch(error){row.privateCopy=previous;throw error;}
 entry.revision=updated.revision;
 entry.log((op==='worker'?'Worker':'Editor')+' saved '+updated.revision.slice(0,12)+' · review required');
 services.onChange?.(row.id);
 return updated;
}
module.exports={prepareCopy,prepareStackCopy,editCopy};
