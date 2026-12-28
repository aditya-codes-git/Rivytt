import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import Conversations from '../desktop/conversations.cjs';
import fixture from './t11-fixture.cjs';

const directory=resolve(process.argv[2]),data=join(directory,'smoke-user-data');
const t12=process.argv.includes('--t12');
const store=new Conversations(join(data,'conversations-v1.json'));
const profiles={};
for(const [index,name] of ['one','two'].entries()){
 const home=join(data,'login-profiles',name);
 mkdirSync(home,{recursive:true});
 const google=t12&&index===1;
 const worker=join(directory,'worker');
 profiles[name]={name:t12?(google?'Fixture Google':'Fixture ChatGPT'):'Offline fixture '+(index+1),provider:google?'antigravity':'codex',credentials:'file',home,
   account:createHash('sha256').update((google?'synthetic-google':index?'second':'fixture')+'@example.invalid').digest('hex'),
   launcher:{executable:process.execPath,args:t12?[resolve('test/t12-peer.mjs'),worker,google?'ok':'capacity',...(google?['--google']:[])]:
     [resolve('test/p03-provider.mjs'),worker,'--t11','--drop-once',...(index?['--second']:[])]}};
}
writeFileSync(join(data,'profiles.json'),JSON.stringify(profiles));
const tasks=[];
for(const title of t12?['Capacity recovery dashboard','Cold Google dashboard']:['Mixed dashboard','Single account dashboard']){
 const path=join(directory,title);
 mkdirSync(path);fixture.setup(path);
 const row=store.create(path);row.title=title;tasks.push({id:row.id,title,path});
}
store.save();
writeFileSync(join(directory,'setup.json'),JSON.stringify({t11:true,t12,tasks,goal:fixture.goal,capture:join(directory,'worker'),accepted:fixture.accepted,files:fixture.files}));
