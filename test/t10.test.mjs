import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {terminals} from '../desktop/terminal.mjs';
import {selectStack,stackSeeds} from '../desktop/stack-profile.mjs';
import {stackLockDigest,viteCache} from '../desktop/vite-cache.mjs';
import {prepareStackCopy} from '../desktop/dev-copy.cjs';

function project(seed=false){
 const root=mkdtempSync(resolve('.desktop/t10-project-'));
 if(seed)for(const [name,text] of Object.entries(stackSeeds)){
   mkdirSync(dirname(join(root,name)),{recursive:true});
   writeFileSync(join(root,name),text);
 }
 return root;
}
test('empty folder stays empty and existing projects must match the approved lock',()=>{
 const empty=project();
 assert.equal(selectStack(empty).seeded,true);
 assert.deepEqual(readdirSync(empty),[]);
 const existing=project(true);
 assert.equal(selectStack(existing).seeded,false);
 assert.ok(selectStack(existing).files.some(file=>file.path==='packages/totals/src/money.js'));
 writeFileSync(join(existing,'next.config.js'),'export default {};');
 assert.throws(()=>selectStack(existing),/Custom build/);
 const bad=project(true);
 writeFileSync(join(bad,'package-lock.json'),'{}');
 assert.throws(()=>selectStack(bad),/approved React/);
 const scripted=project(true);
 writeFileSync(join(scripted,'package.json'),JSON.stringify({dependencies:{},scripts:{postinstall:'exit 1'}}));
 assert.throws(()=>selectStack(scripted),/scripts/);
 const oversized=project(true);
 writeFileSync(join(oversized,'src','TooBig.jsx'),'x'.repeat(16385));
 assert.throws(()=>selectStack(oversized),/16384/);

});

function workspaceProject(){
 const root=project(true);
 const manifest=JSON.parse(stackSeeds['package.json']);
 const lock=JSON.parse(stackSeeds['package-lock.json']);
 manifest.workspaces=['packages/*'];
 lock.packages[''].workspaces=manifest.workspaces;
 lock.packages['node_modules/@workspace/totals']={resolved:'packages/totals',link:true};
 lock.packages['packages/totals']={name:'@workspace/totals'};
 writeFileSync(join(root,'package.json'),JSON.stringify(manifest));
 writeFileSync(join(root,'package-lock.json'),JSON.stringify(lock));
 return {root,lock};
}

test('npm workspace links are confined and the registry closure is pinned',()=>{
 const {root,lock}=workspaceProject();
 assert.deepEqual(selectStack(root).aliases,[{find:'@workspace/totals',replacement:'/work/packages/totals/src/money.js'}]);
 lock.packages['node_modules/@workspace/totals'].resolved='../totals';
 writeFileSync(join(root,'package-lock.json'),JSON.stringify(lock));
 assert.throws(()=>selectStack(root),/npm v3 lock/);
 lock.packages['node_modules/@workspace/totals'].resolved='packages/totals';
 lock.packages['node_modules/react'].integrity='sha512-malformed';
 writeFileSync(join(root,'package-lock.json'),JSON.stringify(lock));
 assert.throws(()=>selectStack(root),/npm v3 lock/);
});

test('cache miss requires distinct approval and a damaged archive is refused',async()=>{
 const empty=project(),cache=project();
 const confirmations=[];
 assert.equal(await prepareStackCopy({project:empty},{
   projects:cache,confirm:async title=>{confirmations.push(title);return confirmations.length===1;}
 }),undefined);
 assert.equal(confirmations.length,2);
 const path=join(cache,'stack-'+stackLockDigest,'vite.tgz');
 writeFileSync(path,'corrupt');
 await assert.rejects(viteCache(cache,AbortSignal.timeout(3000),false,true),/integrity/);
 assert.deepEqual(readdirSync(empty),[]);
});

const cache=process.env.RIVYTT_STACK_CACHE;
test('offline module build, SQLite restart, isolated sessions, revision edits and renewal',{skip:!cache||process.env.RIVYTT_CHECK_DOCKER!=='1',timeout:120000},async t=>{
 const terminal=terminals();t.after(()=>terminal.close());
 const {files,aliases}=selectStack(workspaceProject().root),vite={directory:cache,lock:stackLockDigest};
 const open=async task=>{
   const {key}=await terminal.command({action:'term-open',task,files,stack:true,stackAliases:aliases,vite});
   return (action,data={})=>terminal.command({action,task,key,...data});
 };
 const run=await open('main');
 await run('term-dev-start');
 async function ready(cmd){
   let last;
   for(let i=0;i<10;i++){
     const answer=last=await cmd('term-dev-read');
     if(answer.bundle)return answer;
     await delay(250);
   }
   await cmd('term-write',{data:'ls -la .rivytt-state; cat .rivytt-state/status; ps -eo pid,args | cut -c1-90\r'});
   await delay(700);
   assert.fail('Stack preview did not become ready. '+JSON.stringify(last)+' '+(await cmd('term-read')).text.slice(-2500));
 }
 const first=await ready(run);
 assert.match(first.bundle['app.js'],/Expense tracker/);
 const api=(cmd,body)=>cmd('term-dev-read',{route:'/api/expenses',body:body===undefined?undefined:JSON.stringify(body)}).then(JSON.parse);
 assert.deepEqual(await api(run),[]);
 await api(run,{description:'Lunch',cents:1234});
 await run('term-dev-restart');
 await delay(750);
 assert.equal((await api(run))[0].cents,1234);
 const path='src/Expenses.jsx',text=stackSeeds[path].replace('Expense tracker','Ledger verified');
 await run('term-dev-save',{path,text,revision:first.revision});
 assert.match((await ready(run)).bundle['app.js'],/Ledger verified/);
 await assert.rejects(run('term-dev-save',{path,text,revision:first.revision}),/conflict/);
 const expiry=(await run('term-status')).expires;
 assert.ok((await run('term-renew')).expires>=expiry);
 await assert.rejects(run('term-renew'),/cannot be renewed/);
 const other=await open('other');
 await assert.rejects(open('third'),/capacity/);
 await other('term-write',{data:"node -e \"require('node:net').createServer().listen(4174,'127.0.0.1',()=>console.log('PORT_FIXTURE_READY'));setTimeout(()=>process.exit(),16000)\"\r"});
 for(let i=0;i<30&&!((await other('term-read')).text.match(/\r?\nPORT_FIXTURE_READY\r?\n/));i++)await delay(100);
 assert.match((await other('term-read')).text,/\r?\nPORT_FIXTURE_READY\r?\n/);
 try{await assert.rejects(other('term-dev-start'),/occupied/);}
 finally{await other('term-write',{data:'\x03'});}
 await delay(250);
 await other('term-dev-start');
 await ready(other);
 assert.deepEqual(await api(other),[]);
 assert.equal((await ready(other)).bundle['app.js'],first.bundle['app.js']);
 await assert.rejects(run('term-dev-read',{route:'/api/nope'}));
 await other('term-stop');
 await run('term-stop');
 assert.equal(await run('term-status'),null);
});
