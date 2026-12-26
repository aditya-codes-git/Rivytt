import {fork,execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {executionContextGrant} from '../desktop/project.mjs';
const provider=process.env.RIVYTT_LIVE_DATE;
if(!['codex','antigravity'].includes(provider))throw Error('Requires separate live fixture permission');
const registry=JSON.parse(readFileSync(join(process.env.APPDATA,'Rivytt','profiles.json')));
const [id,profile]=Object.entries(registry).filter(([,v])=>v.provider===provider).at(provider==='codex'?-1:0)||[];
if(!profile)throw Error('Connect the requested provider in Rivytt');
const recipient={id,generation:createHash('sha256').update(JSON.stringify({provider:profile.provider,account:profile.account,home:profile.home,credentials:profile.credentials,launcher:profile.launcher})).digest('hex')};
const projects=mkdtempSync(resolve('.desktop/live-date-')),repository=join(projects,'owner');
mkdirSync(repository);
const owner='module.exports = year => false;\n';
const checks=['century.test.cjs'],selection={readPaths:[],writePaths:['year.cjs'],checks,newPaths:[],allowDelete:false};
writeFileSync(join(repository,'year.cjs'),owner);
writeFileSync(join(repository,checks[0]),"require('node:test')('calendar',()=>{const leap=require('./year.cjs');for(const y of [1600,1700,1900,1996,2000,2023,2024,2100,2400])require('node:assert/strict').equal(leap(y),new Date(Date.UTC(y,1,29)).getUTCMonth()===1);});\n");
const git=(...args)=>execFileSync('git',['-C',repository,...args],{windowsHide:true});
git('init','-q');git('add','--','year.cjs',checks[0]);git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','-c','commit.gpgsign=false','commit','-qm','Calendar fixture');
const executionGrant=executionContextGrant(repository,selection,recipient);
const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!/API_?KEY|TOKEN|SECRET|PASSWORD|NODE_OPTIONS|CODEX_HOME/i.test(key)));
const worker=fork(resolve('desktop/operation.mjs'),[],{env,windowsHide:true,stdio:['ignore','ignore','ignore','ipc']});
const samples=[],started=performance.now();
console.log(projects);
worker.on('message',m=>{
 if(m.repair||m.timing){
   samples.push({at:Math.round(performance.now()-started),stage:m.repair?.stage||m.timing,status:m.repair?.status});
   console.log(samples.at(-1).stage,m.repair?.status||'');return;
 }
 const passed=!!m.result?.plan&&samples.at(-1)?.stage==='Fresh check'&&samples.at(-1)?.status==='exited';
 const unchanged=readFileSync(join(repository,'year.cjs'),'utf8')===owner&&!git('status','--porcelain').length;
 writeFileSync(join(projects,'evidence.json'),JSON.stringify({passed,unchanged,provider,samples},null,2));
 if(m.error)console.error(/quota|capacity/i.test(m.error)?'capacity':/auth|login|connect|account/i.test(m.error)?'account':'operation failed');
 assert.ok(passed&&unchanged);
});
worker.send({action:'draft',repair:true,profile,recipient,executionGrant,selection,projects,repository,timingEnabled:true,
 goal:'Fix the Gregorian leap year function in year.cjs. Keep module.exports as a function that returns a boolean. Produce one task named calendar with century.test.cjs as the check. No other files.'});
