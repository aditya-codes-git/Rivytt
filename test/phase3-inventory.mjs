import {mkdirSync,writeFileSync,readFileSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import Conversations from '../desktop/conversations.cjs';
import assert from 'node:assert/strict';

const live=process.argv.includes('--live'),latency=process.argv.includes('--latency'),controls=process.argv.includes('--controls'),exe=process.argv.slice(2).find(arg=>!arg.startsWith('--'));
if(live&&(!exe||process.env.RIVYTT_INVENTORY_BUDGET!=='18'))throw Error('Requires an installed candidate and 18 fresh calls.');
const root=mkdtempSync(join(tmpdir(),'rv-inventory-')),dir=join(root,'smoke-user-data');
console.log(root);
mkdirSync(dir);
const profiles={};
if(live){
 const saved=Object.values(JSON.parse(readFileSync(join(process.env.APPDATA,'Rivytt','profiles.json'),'utf8')));
 profiles.one=saved.filter(p=>p.provider==='codex'&&p.credentials==='file').at(-1);
 profiles.two=saved.find(p=>p.provider==='antigravity');
 if(!profiles.one||!profiles.two)throw Error('Missing subscription profile.');
}else for(const key of ['one','two']){
 const home=join(dir,'login-profiles',key);
 mkdirSync(home,{recursive:true});
 profiles[key]={home,name:key,provider:'codex',credentials:'file',
   account:createHash('sha256').update((key==='one'?'fixture':'second')+'@example.invalid').digest('hex'),
   launcher:{executable:process.execPath,args:[resolve('test/p03-provider.mjs'),join(root,key),latency?'--t13':'--inventory-app',...(key==='one'?[]:['--second'])]}};
}
writeFileSync(join(dir,'profiles.json'),JSON.stringify(profiles));
const conversations=new Conversations(join(dir,'conversations-v1.json'));
const tasks=[];
const {setup,goal}=await import('./inventory-contract.mjs');
const checks=[];
for(const route of live?['one','two','mixed']:['mixed']){
 const path=join(root,route+'-project');
 mkdirSync(path);
 checks.push(setup(path));
 const row=conversations.create(path);
 row.title='Inventory '+route;
 tasks.push({id:row.id,title:row.title,path,route});
}
conversations.save();
const config=join(root,'setup.json'),result=join(root,'result.json');
writeFileSync(config,JSON.stringify({inventory:true,axePath:controls?resolve("node_modules/axe-core/axe.min.js"):undefined,latency,controls,tasks,goal,live}));
const child=spawnSync(exe||resolve('node_modules/electron/dist/electron.exe'),[...(exe?[]:['desktop/main.cjs']),...(controls?['--force-prefers-reduced-motion']:[])],{
 windowsHide:true,timeout:1800000,env:{...process.env,RIVYTT_DESKTOP_SMOKE:result,RIVYTT_WORKSPACE_SMOKE:'1',RIVYTT_DESKTOP_SETUP_FIXTURE:config}});
checks.forEach(check=>check());
if(child.error)throw child.error;
const report=JSON.parse(readFileSync(result));
console.log(report);
assert.ok(report.passed);
if(exe)assert.ok(report.packaged);

if(controls&&!live){
 const {diagnose,runCandidate}=await import('../desktop/isolated-check.mjs');
 const {conversations:rows}=JSON.parse(readFileSync(join(dir,'conversations-v1.json')));
 const files=rows[0].draft.plan.tasks.flatMap(task=>task.edits.map(({path,after})=>({path,text:after})));
 const probe={path:'correction.test.cjs',text:"require('node:test')('new limit',()=>{const a=require('node:assert/strict'),accept=require('./ingest/validate.cjs');a.equal(accept('A,1000'),true);a.equal(accept('A,1001'),false)});"};
 const signal=AbortSignal.timeout(40000);
 const result=await runCandidate([probe,...files],probe.path,await diagnose(signal),signal,true);
 assert.equal(result.status,'exited');
 console.log('Independent corrected boundary passed.');
}
