import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash,randomUUID } from 'node:crypto';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import Conversations from '../desktop/conversations.cjs';

const directory=resolve(process.argv[2]);
const picker=process.argv.find(arg=>arg.startsWith('--picker='))?.slice('--picker='.length);
const data=join(directory,'smoke-user-data');
const project=join(directory,'expense-demo');
const other=join(directory,'other-demo');
for(const folder of [data,project,other])mkdirSync(folder,{recursive:true});
const git=join(directory,'git-demo'),create=join(directory,'created-demo');
execFileSync('git',['init','--quiet',git]);
const source='module.exports=(amount,min)=>amount>min;\n';
writeFileSync(join(project,'pricing.cjs'),source);
writeFileSync(join(project,'pricing.test.cjs'),"require('node:assert/strict').equal(require('./pricing.cjs')(100,100),true);\n");
writeFileSync(join(other,'README.md'),'A separate task with a failed local check.\n');
const account=createHash('sha256').update('fixture@example.invalid').digest('hex');
const profiles={};
if(picker!=='none'&&picker!=='codex')profiles.google={
 name:'Fixture Google',provider:'antigravity',account,
 launcher:{executable:process.execPath,args:[resolve('test/p02-google.mjs'),join(directory,'provider-count.txt')]}
};
if(picker==='codex'||picker==='both'){
 const home=join(data,'login-profiles','fixture');
 mkdirSync(home,{recursive:true});
 profiles.codex={name:'Fixture ChatGPT',provider:'codex',account,home,credentials:'file',
  launcher:{executable:process.execPath,args:[resolve('test/p02-provider.mjs'),'ok','--expect-sol-default','--code-demo']}};
}
writeFileSync(join(data,'profiles.json'),JSON.stringify(profiles));
const store=new Conversations(join(data,'conversations-v1.json'));
const target=picker?store.create(project):null;
if(picker==='both'){
 for(let i=0;i<12;i++)target.messages.push({
  id:randomUUID(),role:i%2?'assistant':'user',text:'Earlier fixture message '+(i+1),kind:'answer',at:Date.now(),status:'complete'
 });
}
const blocker=store.create(other);
blocker.title='Review the stalled check';
blocker.lastCheck={status:'failed',check:'pending.test.cjs',at:Date.now(),environment:'fixture',digest:'fixture'};
store.save();
writeFileSync(join(directory,'setup.json'),JSON.stringify({
 t8:true,project,git,create,picker,target:target?.id,blockerId:blocker.id,fixtureHash:createHash('sha256').update(source).digest('hex'),
 axePath:resolve('node_modules/axe-core/axe.min.js')
}));
console.log(directory);
