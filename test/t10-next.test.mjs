import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {prepareStackCopy} from '../desktop/dev-copy.cjs';
import {terminals} from '../desktop/terminal.mjs';
import {nextSeeds} from '../desktop/next-profile.mjs';
import {nextLockDigest} from '../desktop/vite-cache.mjs';
import {grant} from '../desktop/preview.cjs';

test('Next.js requires separate cache consent and leaves the owner folder empty',async()=>{
 const project=mkdtempSync(resolve('.desktop/t10-next-project-'));
 const cache=mkdtempSync(resolve('.desktop/t10-next-cache-'));
 const approvals=[];
 assert.equal(await prepareStackCopy({project},{
   projects:cache,confirm:async title=>{approvals.push(title);return approvals.length===1;}
 },'next'),undefined);
 assert.deepEqual(approvals,['Start the private Next.js workspace?','Prepare approved stack dependencies?']);
 assert.deepEqual(readdirSync(project),[]);
 writeFileSync(join(project,'next.config.mjs'),'export default {};');
 await assert.rejects(prepareStackCopy({project},{},'next'),/no custom build configuration/);
});

const cache=process.env.RIVYTT_STACK_CACHE;
test('Next.js builds a reproducible offline Pages export with exact preview assets',{skip:!cache||process.env.RIVYTT_CHECK_DOCKER!=='1',timeout:220000},async t=>{
 const terminal=terminals();t.after(()=>terminal.close());
 async function build(task){
   const files=Object.entries(nextSeeds).map(([path,text])=>({path,text}));
   const {key}=await terminal.command({action:'term-open',task,files,stack:true,next:true,vite:{directory:cache,lock:nextLockDigest}});
   const run=(action,data)=>terminal.command({action,task,key,...data});
   await run('term-dev-start');
   const result=await run('term-dev-read');
   assert.ok(result.bundle,result.logs);
   await assert.rejects(run('term-dev-read',{route:'/api/expenses'}),/no private API/);
   await run('term-stop');
   return result;
 }
 const first=await build('next-one');
 assert.match(first.bundle['index.html'],/Next.js private preview/);
 assert.ok(Object.keys(first.bundle).some(path=>path.endsWith('.js')));
 const api=Object.assign(()=>{throw Error('Unexpected API request');},{stack:true,next:true});
 const access=grant(first.bundle,Date.now,api);
 const entry=new URL(access.url);
 const request=(path,method='GET')=>access.respond(new Request(new URL(path,entry),{method}));
 const asset=Object.keys(first.bundle).find(path=>path.endsWith('.js'));
 assert.equal((await request(asset)).status,200);
 assert.equal((await request(asset,'POST')).status,403);
 assert.equal((await request('/_next/static/unapproved.js')).status,403);
 assert.equal((await request('/api/expenses')).status,403);
 access.revoke();
 assert.equal((await request(asset)).status,403);
 const second=await build('next-two');
 assert.deepEqual(second.bundle,first.bundle);
});
