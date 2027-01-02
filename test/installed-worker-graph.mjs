import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import Conversations from '../desktop/conversations.cjs';

const [exe,...flags]=process.argv.slice(2);
assert.ok(exe,'Pass an installed Rivytt executable or --dev');
const dev=exe==='--dev', root=mkdtempSync(join(tmpdir(),'rivytt-worker-demo-'));
const directory=join(root,'smoke-user-data'),project=join(root,'inventory');
mkdirSync(directory);mkdirSync(project);
const files=new Map();
const names=['a','b','c','d','e','f','ui'];
for(const [i,name] of names.entries()){
  files.set(name+'.cjs','module.exports=()=>0;\n');
  const parent={c:'b',e:'a',f:'d'}[name];
  const imports=parent?"require('./"+parent+".cjs');":"";
  files.set(name+'.test.cjs',imports+"require('node:test')('"+name+" inventory',()=>require('node:assert/strict').equal(require('./"+name+".cjs')(0),"+(i+1)+"));\n");
}
files.set('integration.test.cjs',names.map(name=>"const "+name+"=require('./"+name+".cjs');").join('')+
  "require('node:test')('inventory totals',()=>require('node:assert/strict').deepEqual([a(),b(),c(),d(),e(),f(),ui(2)],[1,2,3,4,5,6,9]));\n");
files.set('unrelated.txt','LOCAL_ONLY\n');
for(const [path,contents] of files)writeFileSync(join(project,path),contents);
const store=new Conversations(join(directory,'conversations-v1.json'));
const row=store.create(project);row.title='Fix inventory totals';store.save();
const log=join(directory,'requests.jsonl'), profiles={};
for(const [id,provider,role,fault] of [['main','codex','module','graph-main'],['capacity','antigravity','module','graph-deny'],['interface','antigravity','ui','graph-ui']]){
 const home=join(directory,'login-profiles',id);mkdirSync(home,{recursive:true});
 profiles[id]={name:id==='main'?'Inventory lead':id==='capacity'?'Capacity fixture':'Interface fixture',home,credentials:'file',provider,
   account:createHash('sha256').update(provider+'-'+fault+'@example.invalid').digest('hex'),
   launcher:{executable:process.execPath,args:[resolve('test/team-peer.mjs'),log,provider,fault]},
   capabilities:{roles:[role],review:id==='main'}};
}
writeFileSync(join(directory,'profiles.json'),JSON.stringify(profiles));
const goal='Fix all failing modules and verify the inventory totals.';
const config=join(root,'setup.json');
const reports=[];
console.log('Worker graph evidence '+root);
for(const stage of ['pause',...(flags.includes('--rollback')?['rollback']:[]),'resume']){
 const result=join(root,stage+'.json');
 writeFileSync(config,JSON.stringify({teamDemo:true,graphV2:true,stage,goal,id:row.id}));
 const env=Object.fromEntries(Object.entries(process.env).filter(([name])=>!/API_?KEY|GOOGLE_APPLICATION_CREDENTIALS|ACCESS_TOKEN|CODEX_HOME/i.test(name)));
 if(stage==='rollback')env.RIVYTT_EXPANDED_WORKERS='0';
 execFileSync(dev?resolve('node_modules/electron/dist/electron.exe'):exe,dev?['desktop/main.cjs']:[],{
   timeout:440000,windowsHide:true,env:{...env,RIVYTT_DESKTOP_SMOKE:result,RIVYTT_WORKSPACE_SMOKE:'1',RIVYTT_DESKTOP_SETUP_FIXTURE:config,RIVYTT_CHECK_DOCKER:'1'}});
 const report=JSON.parse(readFileSync(result,'utf8'));
 assert.ok(report.passed,JSON.stringify(report));
 assert.equal(report.packaged,!dev);
 if(stage==='rollback')assert.equal(report.blocked,true);
 else reports.push(report);
 console.log(JSON.stringify(report));
}
const calls=readFileSync(log,'utf8').trim().split('\n').map(JSON.parse);
assert.equal(calls.filter(call=>call.peer==='graph-deny').length,1);
assert.equal(calls.filter(call=>call.review).length,2);
for(const path of names.map(name=>name+'.cjs'))
 assert.equal(calls.filter(call=>call.path===path&&call.peer!=='graph-deny').length,1,'Repeated work for '+path);
assert.equal(reports[0].retained+reports[1].generated,7);
assert.deepEqual([...new Set(calls.map(call=>call.peer))].sort(),['graph-deny','graph-main','graph-ui']);
for(const [path,contents] of files)assert.equal(readFileSync(join(project,path),'utf8'),contents);
