import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import Conversations from '../desktop/conversations.cjs';
import fixture from './t11-fixture.cjs';

const directory=resolve(process.argv[2]),data=join(directory,'smoke-user-data');
const t12=process.argv.includes('--t12');
const live=process.argv.includes('--t15-live');
if(live&&(t12||process.env.RIVYTT_T15_LIVE!=='6'))throw Error('T15 requires approval for up to six subscription calls.');
mkdirSync(data,{recursive:true});
const store=new Conversations(join(data,'conversations-v1.json'));
const profiles={};
if(live){
 const saved=Object.values(JSON.parse(readFileSync(join(process.env.APPDATA,'Rivytt','profiles.json'),'utf8')));
 profiles.one=saved.filter(p=>p.provider==='codex'&&p.credentials==='file').at(-1);
 profiles.two=saved.find(p=>p.provider==='antigravity');
 if(!profiles.one||!profiles.two)throw Error('Connect separate ChatGPT and Google subscriptions in Rivytt first.');
}
for(const [index,name] of (live?[]:['one','two']).entries()){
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
const liveFiles={
 'login.cjs':'module.exports = role => false;\n',
 'analytics.cjs':'module.exports = values => 0;\n',
 'login.test.cjs':"require('node:test')('login',()=>{const a=require('node:assert/strict'),login=require('./login.cjs');a.equal(login('member'),true);a.equal(login('guest'),false);});\n",
 'analytics.test.cjs':"require('node:test')('analytics',()=>require('node:assert/strict').equal(require('./analytics.cjs')([2,5]),7));\n",
 'integration.test.cjs':"require('node:test')('dashboard',()=>{const login=require('./login.cjs'),analytics=require('./analytics.cjs');require('node:assert/strict').equal(analytics([2,5].filter(()=>login('member'))),7);});\n"
};
const tasks=[];
for(const title of live?['ChatGPT dashboard','Antigravity dashboard','Mixed dashboard']:t12?['Capacity recovery dashboard','Cold Google dashboard']:['Mixed dashboard','Single account dashboard']){
 const path=join(directory,title);
 mkdirSync(path);
 if(live)for(const [name,source] of Object.entries(liveFiles))writeFileSync(join(path,name),source,{flag:'wx'});
 else fixture.setup(path);
 if(live&&title==='ChatGPT dashboard'){
   const git=(...args)=>execFileSync('git',['-C',path,...args],{stdio:'ignore'});
   git('init');git('add','.');
   git('-c','user.name=Rivytt fixture','-c','user.email=fixture@example.invalid','-c','commit.gpgsign=false','commit','-m','Add synthetic dashboard');
 }
 const row=store.create(path);row.title=title;tasks.push({id:row.id,title,path});
}
store.save();
const goal=live?'Fix login.cjs. Export a function that returns true only for the string member; fix analytics.cjs. Export a function that returns the sum of its numeric input array.':fixture.goal;
writeFileSync(join(directory,'setup.json'),JSON.stringify({t11:true,t12,t15Live:live,tasks,goal,capture:join(directory,'worker'),accepted:fixture.accepted,files:live?liveFiles:fixture.files}));
