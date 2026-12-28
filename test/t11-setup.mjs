import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import Conversations from '../desktop/conversations.cjs';
import fixture from './t11-fixture.cjs';

const directory=resolve(process.argv[2]),data=join(directory,'smoke-user-data');
const store=new Conversations(join(data,'conversations-v1.json'));
const profiles={};
for(const [index,name] of ['one','two'].entries()){
 const home=join(data,'login-profiles',name);
 mkdirSync(home,{recursive:true});
 profiles[name]={name:'Offline fixture '+(index+1),provider:'codex',credentials:'file',home,
   account:createHash('sha256').update((index?'second':'fixture')+'@example.invalid').digest('hex'),
   launcher:{executable:process.execPath,args:[resolve('test/p03-provider.mjs'),join(directory,'worker'),'--t11','--drop-once',...(index?['--second']:[])]}};
}
writeFileSync(join(data,'profiles.json'),JSON.stringify(profiles));
const tasks=[];
for(const title of ['Mixed dashboard','Single account dashboard']){
 const path=join(directory,title);
 mkdirSync(path);fixture.setup(path);
 const row=store.create(path);row.title=title;tasks.push({id:row.id,title,path});
}
store.save();
writeFileSync(join(directory,'setup.json'),JSON.stringify({t11:true,tasks,goal:fixture.goal,capture:join(directory,'worker'),accepted:fixture.accepted,files:fixture.files}));
