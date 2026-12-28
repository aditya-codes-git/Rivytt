import {cpSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {stackSeeds,selectStack} from '../desktop/stack-profile.mjs';
import {stackLockDigest,nextLockDigest,lockDigest} from '../desktop/vite-cache.mjs';
import {templates} from '../desktop/templates.mjs';
import {hotSource} from './fixtures/t10-hot-source.mjs';
import Conversations from '../desktop/conversations.cjs';
const directory=resolve(process.argv[2]),data=join(directory,'smoke-user-data');
const repairOnly=process.argv.includes('--repair-only');
const empty=join(directory,'empty-expenses'),project=join(directory,'multi-package');
const hot=join(directory,'hot-counter'),next=join(directory,'empty-next');
for(const path of [data,empty,project,hot,next,join(data,'projects')])mkdirSync(path,{recursive:true});
for(const [path,text] of Object.entries(stackSeeds)){
 mkdirSync(dirname(join(project,path)),{recursive:true});
 writeFileSync(join(project,path),path==='src/Expenses.jsx'?text.replace('Expense tracker','Project expenses'):text);
}
const manifest=JSON.parse(stackSeeds['package.json']),lock=JSON.parse(stackSeeds['package-lock.json']);
manifest.workspaces=['packages/*'];
lock.packages[''].workspaces=manifest.workspaces;
lock.packages['node_modules/@workspace/totals']={resolved:'packages/totals',link:true};
lock.packages['packages/totals']={name:'@workspace/totals'};
writeFileSync(join(project,'package.json'),JSON.stringify(manifest));
writeFileSync(join(project,'package-lock.json'),JSON.stringify(lock));
selectStack(project);
for(const name of ['package.json','index.html','styles.css'])writeFileSync(join(hot,name),templates.vite.seeds[name]);
writeFileSync(join(hot,'main.ts'),hotSource);
const cache='stack-'+stackLockDigest;
cpSync(resolve('.desktop/t10-cache',cache),join(data,'projects',cache),{recursive:true});
const hotCache='vite-'+lockDigest,nextCache='next-'+nextLockDigest;
if(!repairOnly){
 cpSync(resolve(process.env.RIVYTT_TEST_CACHE,hotCache),join(data,'projects',hotCache),{recursive:true});
 cpSync(resolve('.desktop/t10-cache',nextCache),join(data,'projects',nextCache),{recursive:true});
}
const store=new Conversations(join(data,'conversations-v1.json'));
const existing=store.create(project);existing.title='Multi-package fixture';
const blank=store.create(empty);blank.title='Empty expense folder';
const hotTask=store.create(hot);hotTask.title='Native Vite HMR';
const nextTask=store.create(next);nextTask.title='Next.js Pages fixture';
store.save();
if(repairOnly){
 const home=join(data,'login-profiles','fixture');
 mkdirSync(home,{recursive:true});
 const fixture={provider:'codex',name:'Fixture ChatGPT',home,credentials:'file',
   account:createHash('sha256').update('fixture@example.invalid').digest('hex'),
   launcher:{executable:process.execPath,args:[resolve('test/p03-provider.mjs'),join(directory,'capture'),'--stack-repair']}};
 writeFileSync(join(data,'profiles.json'),JSON.stringify({fixture}));
}
writeFileSync(join(directory,'setup.json'),JSON.stringify({t10:true,repairOnly,blank:blank.id,existing:existing.id,project,empty,hot:hotTask.id,next:nextTask.id,nextPath:next}));
console.log(directory);
