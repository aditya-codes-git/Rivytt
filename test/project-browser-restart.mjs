import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createServer} from 'node:http';
import {promisify} from 'node:util';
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
const server=createServer((request,response)=>{
 response.setHeader('Content-Type','text/html');
 response.end(request.url==='/two'?'<title>Second page</title><h1>Second</h1>':'<title>First page</title><a href="/two">Next page</a>');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try{
 for(const reopen of [false,true]){
  writeFileSync(setup,JSON.stringify({phase2:true,kind:'browser-restart',id:conversation.id,reopen,
   webURL:'http://127.0.0.1:'+server.address().port+'/'}));
  const dev=exe==='--dev';
  await promisify(execFile)(dev?'node_modules/electron/dist/electron.exe':exe,dev?['desktop/main.cjs']:[],{windowsHide:true,timeout:90000,env:{...process.env,RIVYTT_DESKTOP_SMOKE:result,
    RIVYTT_WORKSPACE_SMOKE:'1',RIVYTT_DESKTOP_SETUP_FIXTURE:setup}});
  const report=JSON.parse(readFileSync(result));
  assert.ok(report.passed,JSON.stringify(report));
  assert.equal(report.packaged,!dev);
 }
}finally{server.close();}
console.log('Verified result summary, saved task after restart, and native HTTP navigation, back and forward.');
