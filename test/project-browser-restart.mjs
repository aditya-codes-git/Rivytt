import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

const [exe,project]=process.argv.slice(2);
assert.ok(exe&&project);
const archive=JSON.parse(readFileSync(join(process.env.APPDATA,'Rivytt','conversations-v1.json')));
const conversation=archive.conversations.find(row=>row.project===project&&row.delivery?.state==='complete');
assert.ok(conversation?.folderRun,'No completed project chat');
assert.equal(JSON.parse(readFileSync(join(conversation.folderRun,'folder-apply.json'))).state,'complete');
const root=mkdtempSync(join(tmpdir(),'rivytt-browser-restart-')),data=join(root,'smoke-user-data');
mkdirSync(data);
writeFileSync(join(data,'conversations-v1.json'),JSON.stringify({version:1,conversations:[conversation]}));
const setup=join(root,'setup.json'),result=join(root,'result.json');
for(const reopen of [false,true]){
 writeFileSync(setup,JSON.stringify({phase2:true,kind:'browser-restart',id:conversation.id,reopen}));
 execFileSync(exe,[],{windowsHide:true,timeout:90000,env:{...process.env,RIVYTT_DESKTOP_SMOKE:result,
   RIVYTT_WORKSPACE_SMOKE:'1',RIVYTT_DESKTOP_SETUP_FIXTURE:setup}});
 const report=JSON.parse(readFileSync(result));
 assert.ok(report.passed,JSON.stringify(report));
 assert.ok(report.packaged);
}
console.log('Existing verified app auto-opened. Project storage survived a new tab and an app restart.');
