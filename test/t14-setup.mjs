import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {parsePolicy} from '../src/contract.ts';
import {parsePlan} from '../src/scheduler/plan.ts';
import {Journal} from '../src/scheduler/journal.ts';
import {work} from '../src/scheduler/work.ts';
import {createArchive} from '../src/ops/archive.ts';
import Conversations from '../desktop/conversations.cjs';

const directory=resolve(process.argv[2]),data=join(directory,'smoke-user-data');
const home=join(data,'login-profiles','fixture'),owner=join(directory,'workspace'),chat=join(directory,'discussion'),isolated=join(directory,'restored-profile');
for(const folder of [home,owner,chat,isolated])mkdirSync(folder,{recursive:true});
const assets={
 'server.cjs':`const fs=require('node:fs'),http=require('node:http');
const files={'/':'index.html','/styles.css':'styles.css','/app.js':'app.js'};
http.createServer((req,res)=>{const file=files[req.url];if(!file){res.writeHead(404).end();return;}res.end(fs.readFileSync(file));})
.listen(Number(process.env.PORT),'127.0.0.1');`,
 'index.html':'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Recovery workspace</title><link rel="stylesheet" href="styles.css"></head><body><h1>Recovery workspace</h1><p id="receipt"></p><script src="app.js"></script></body></html>',
 'styles.css':'body{font:18px system-ui;padding:48px;background:#152133;color:white}',
 'app.js':"document.querySelector('#receipt').textContent='Original owner source';"
};
for(const [path,text] of Object.entries(assets))writeFileSync(join(owner,path),text);
const sentinel='T14_PRIVATE_FIXTURE_SECRET_42432';
writeFileSync(join(owner,'.env'),'TOKEN='+sentinel+'\n');
writeFileSync(join(chat,'README.md'),'Offline release discussion fixture.\n');
const store=new Conversations(join(data,'conversations-v1.json'));
const workbench=store.create(owner),thread=store.create(chat);workbench.title='Private recovery workspace';thread.title='Interruptible fixture chat';store.save();
const scanFixture=process.argv[3];
if(scanFixture){
 const scan=store.create(resolve(scanFixture));scan.title='Large repository lookup';store.save();
}
const providerCapture=join(directory,'provider-input');
writeFileSync(join(data,'profiles.json'),JSON.stringify({fixture:{
 name:'Offline ChatGPT',provider:'codex',credentials:'file',home,plan:'plus',
 account:createHash('sha256').update('fixture@example.invalid').digest('hex'),
 launcher:{executable:process.execPath,args:[resolve('test/p03-provider.mjs'),providerCapture,'--t13','--hold-revocation']}
}}));

const db=join(directory,'original.sqlite'),archive=join(directory,'archive'),policyFile=join(directory,'policy.json');
const policy={version:1,workspace:owner,localOnly:true,sandbox:'node-read-only',maxTimeoutMs:5000,maxOutputBytes:8192,
 commands:{compute:{executable:'node',args:['-e','console.log(21+21)']}},
 checks:{verify:{command:{executable:'node',args:['-e','console.log(6*7)']},stdoutEquals:'42'}}};
writeFileSync(policyFile,JSON.stringify(policy));
const parsed=parsePolicy(policy,policyFile);
const plan=parsePlan({version:1,maxParallel:1,leaseMs:10000,launchLeaseMs:20000,
 tasks:[{dependsOn:[],task:{version:1,id:'fixture',goal:'Verify the synthetic result',readPaths:[],writePaths:[],requiredCapabilities:['command'],
 timeoutMs:5000,checks:['verify'],input:{adapter:'deterministic',command:'compute'}}}]},parsed);
const journal=new Journal(db);let runId;
try{
 runId=journal.submit(plan,policy,policyFile,owner);
 assert.equal((await work(journal,runId,['deterministic'],new AbortController().signal)).state,'passed');
}finally{journal.close();}
createArchive(db,archive,'scheduler');
writeFileSync(join(directory,'setup.json'),JSON.stringify({t14:true,workbench:workbench.id,thread:thread.id,owner,assets,archive,isolated,db,runId,
 sentinel,providerCapture,scanFixture:Boolean(scanFixture),diagnostics:join(directory,'support.json'),axePath:resolve('node_modules/axe-core/axe.min.js')}));
