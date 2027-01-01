import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

const installed=process.argv.slice(2).find(arg=>!arg.startsWith('--'));
const root=mkdtempSync(join(tmpdir(),'rv-phase2-'));
console.log(root);
execFileSync(process.execPath,['test/p02-setup.mjs',root]);
const project=join(root,'safe-project');
const file=name=>join(project,name);
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const outcome=process.argv.includes('--stop')?'stop':process.argv.includes('--failure')?'failure':null;
const profiles=join(root,'smoke-user-data','profiles.json');
const {codex,google}=read(profiles);


import {tipGoal,todoGoal} from './phase2-fixture.mjs';
const repair=['python','go','nested','subset'].find(name=>process.argv.includes('--'+name));
const fixture=repair==='subset'?await import('./phase2-subset.mjs'):repair==='nested'?await import('./phase2-dirty.mjs'):repair?(await import('./t2b-fixture.cjs')).default(repair,false):null;
const unchanged=fixture?.setup(project);
codex.launcher.args=[resolve('test/p03-provider.mjs'),join(root,'capture'),...(repair?['--phase2-repair','--'+repair]:['--phase2']),...(outcome?['--phase2-'+outcome]:[])];
const todo=process.argv.includes('--todo');
const followUp=process.argv.includes('--followup');
if(todo)google.launcher.args.push('--phase2-todo');
if(followUp){
 const {proposal}=await import('./phase2-fixture.mjs');
 const {starterCheck,starterSeeds}=await import('../desktop/bootstrap.mjs');
 for(const {path,after} of proposal(todoGoal+' #task-input').tasks[0].edits)writeFileSync(file(path),after);
 const {mkdirSync}=await import('node:fs');
 mkdirSync(file('checks'));
 writeFileSync(file(starterCheck),starterSeeds[starterCheck]);
 writeFileSync(file('.env'),'LOCAL_ONLY_MARKER=secret');
 google.launcher.args.push('--browser-followup');
}
writeFileSync(profiles,JSON.stringify(todo||followUp?{google}:{codex}));
const setup=join(root,'setup.json'),result=join(root,'result.json'),{id}=read(setup);
const tip=process.argv.includes('--tip'),behavior=process.argv.includes('--behavior');
const completeApp='Build a complete offline personal expense tracker from scratch in this empty folder using HTML, CSS, and JavaScript. Let me add, edit, and delete expenses with an amount, category, and date. Let me filter by category and date range together, and show the total for the visible expenses. Save expenses locally so they survive closing and reopening the app. Reject blank, zero, and negative amounts with a clear error. Make the app usable on desktop and at 390 px mobile width. It must work offline without any account or API key. Build it, verify the main flows, fix failures, and show me the working app and how to open it.';
const generic='Build an offline badge maker. Enter Olive in Name, select Blue from Team, click Create, expect Olive Blue. Enter Kai in Name, select Green from Team, click Create, expect Kai Green.';
writeFileSync(setup,JSON.stringify({phase2:true,id,repair,outcome,goal:fixture?.goal||(todo?todoGoal:behavior?generic:tip?tipGoal:completeApp),quietChat:!repair&&!tip&&!behavior,kind:repair||(followUp?'followup':todo?'todo':behavior?'behavior':tip?'tip':'ledger')}));
execFileSync(installed||resolve('node_modules/electron/dist/electron.exe'),installed?[]:['desktop/main.cjs'],{
 windowsHide:true,timeout:600000,env:{...process.env,RIVYTT_DESKTOP_SMOKE:result,RIVYTT_WORKSPACE_SMOKE:'1',RIVYTT_DESKTOP_SETUP_FIXTURE:setup}});
const report=read(result);
console.log(report);
unchanged?.();assert.ok(report.passed);
assert.equal(report.dialogs,0);
if(installed)assert.ok(report.packaged);
if(!followUp&&!todo&&!tip&&!repair&&!behavior&&!outcome){
 for(const phase of ['write','reopen'])execFileSync(resolve('node_modules/electron/dist/electron.exe'),['test/phase2-reopen.cjs',root,phase],{windowsHide:true,timeout:30000,stdio:'inherit'});
}
