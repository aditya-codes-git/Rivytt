import {cpSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {stackSeeds,selectStack} from '../desktop/stack-profile.mjs';
import {stackLockDigest} from '../desktop/vite-cache.mjs';
import Conversations from '../desktop/conversations.cjs';
const directory=resolve(process.argv[2]),data=join(directory,'smoke-user-data');
const empty=join(directory,'empty-expenses'),project=join(directory,'multi-package');
for(const path of [data,empty,project,join(data,'projects')])mkdirSync(path,{recursive:true});
for(const [path,text] of Object.entries(stackSeeds)){
 mkdirSync(dirname(join(project,path)),{recursive:true});
 writeFileSync(join(project,path),path==='src/Expenses.jsx'?text.replace('Expense tracker','Project expenses'):text);
}
selectStack(project);
const cache='stack-'+stackLockDigest;
cpSync(resolve('.desktop/t10-cache',cache),join(data,'projects',cache),{recursive:true});
const store=new Conversations(join(data,'conversations-v1.json'));
const existing=store.create(project);existing.title='Multi-package fixture';
const blank=store.create(empty);blank.title='Empty expense folder';store.save();
writeFileSync(join(directory,'setup.json'),JSON.stringify({t10:true,blank:blank.id,existing:existing.id,project,empty}));
console.log(directory);

