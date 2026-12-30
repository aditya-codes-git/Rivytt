import {spawn,execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {once} from 'node:events';
const installed=process.argv[2],root=mkdtempSync(join(tmpdir(),'rv-regression-'));
execFileSync(process.execPath,['test/t9-setup.mjs',root]);
console.log(root);
const setup=join(root,'setup.json'),result=join(root,'result.json'),source=join(root,'safe-project','app.cjs');
writeFileSync(setup,JSON.stringify({...JSON.parse(readFileSync(setup)),phase3:true,axePath:resolve("node_modules/axe-core/axe.min.js")}));
writeFileSync(join(root,'safe-project','app.test.cjs'),"require('node:test')('value',()=>require('node:assert/strict').equal(require('./app.cjs'),42));\n");
const child=spawn(installed||resolve('node_modules/electron/dist/electron.exe'),installed?[]:['desktop/main.cjs'],{
 windowsHide:true,stdio:'ignore',timeout:200000,env:{...process.env,RIVYTT_DESKTOP_SMOKE:result,RIVYTT_WORKSPACE_SMOKE:'1',RIVYTT_DESKTOP_SETUP_FIXTURE:setup}});
const timer=setInterval(()=>{
 if(!existsSync(result+'.ready'))return;
 clearInterval(timer);
 writeFileSync(source,'module.exports=0;');
 writeFileSync(result+'.changed','1');
},100);
try{await once(child,'exit');}finally{clearInterval(timer);}
const report=JSON.parse(readFileSync(result));
console.log(report);
assert.ok(report.passed);
if(installed)assert.ok(report.packaged);
assert.equal(readFileSync(source,'utf8'),'module.exports=0;');
