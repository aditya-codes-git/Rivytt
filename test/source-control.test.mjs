import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, cpSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { spawnSync, fork } from 'node:child_process';
import { ManualGit, sourceStatus, sourceControl, branchName } from '../desktop/source-control.mjs';
import { inspectProject } from '../desktop/project.mjs';
import { snapshotFolder, validateFolderSnapshot, applyFolder } from '../desktop/folder.mjs';

function operation(message) {
  return new Promise((resolveResult,reject)=>{
    const child=fork(resolve('desktop/operation.mjs'),[],{execArgv:[],windowsHide:true,stdio:['ignore','ignore','pipe','ipc']});
    const timer=setTimeout(()=>{child.kill();reject(new Error('Operation timeout'));},180000);
    child.once('error',error=>{clearTimeout(timer);reject(error);});
    child.once('message',response=>{clearTimeout(timer);response.error?reject(new Error(response.error)):resolveResult(response.result);});
  child.send(message);});
}
function cli(args,expected=0){const result=spawnSync(process.execPath,args,{encoding:'utf8',timeout:180000,windowsHide:true});assert.equal(result.status,expected,result.stderr||result.stdout);return JSON.parse(result.stdout);}
test('manual Source Control stages, commits, branches, pushes, pulls and guards destructive actions', {timeout:120000},()=>{
  const root=mkdtempSync(resolve('.desktop/source-control-')),owner=join(root,'owner'),bare=join(root,'remote.git'),peer=join(root,'peer');
  mkdirSync(owner);mkdirSync(peer);
  assert.equal(inspectProject(owner).kind,'folder');assert.equal(existsSync(join(owner,'.git')),false);
  let status=sourceStatus(owner);
  const call=(command,data={})=>{const result=sourceControl(owner,{command,token:status.token,...data},join(root,'backups'));if(command!=='diff')status=result;return result;};
  call('init');assert.equal(status.unborn,true);
  const git=new ManualGit(owner);git.run(['config','user.name','Source fixture']);git.run(['config','user.email','source@local.invalid']);git.run(['config','core.autocrlf','false']);
  writeFileSync(join(owner,'a.txt'),'one\n');status=sourceStatus(owner);
  assert.equal(call('diff',{path:'a.txt'}).diff,'one\n');call('stage',{path:'a.txt'});
  writeFileSync(join(owner,'a.txt'),'edited after staging\n');status=sourceStatus(owner);call('unstage',{path:'a.txt'});
  assert.equal(readFileSync(join(owner,'a.txt'),'utf8'),'edited after staging\n');writeFileSync(join(owner,'a.txt'),'one\n');status=sourceStatus(owner);
  call('stage',{path:'a.txt'});call('commit',{message:'Initial source fixture'});assert.ok(status.head);
  call('create-branch',{branch:'feature/source'});assert.equal(status.branch,'feature/source');call('switch-branch',{branch:'main'});
  writeFileSync(join(owner,'a.txt'),'dirty\n');status=sourceStatus(owner);
  assert.throws(()=>call('switch-branch',{branch:'feature/source'}),/working changes/);
  const discarded=call('discard',{path:'a.txt'});assert.equal(readFileSync(join(owner,'a.txt'),'utf8'),'one\n');assert.equal(readFileSync(join(discarded.backup,'content'),'utf8'),'dirty\n');
  const old=status.token;writeFileSync(join(owner,'a.txt'),'two\n');assert.throws(()=>sourceControl(owner,{command:'stage',path:'a.txt',token:old},root),/Project changed/);status=sourceStatus(owner);
  call('stage',{path:'a.txt'});call('commit',{message:'Update count'});
  git.run(['init','--bare',bare]);call('add-remote',{remote:'origin',url:'file:///'+bare.replaceAll('\\','/')});call('push',{remote:'origin'});
  assert.equal(status.upstream,'origin/main');
  const other=new ManualGit(peer);other.run(['init','-b','main']);other.run(['config','user.name','Peer']);other.run(['config','user.email','peer@local.invalid']);other.run(['config','core.autocrlf','false']);other.run(['remote','add','origin','file:///'+bare.replaceAll('\\','/')]);other.run(['fetch','origin']);other.run(['switch','--track','origin/main']);
  writeFileSync(join(peer,'a.txt'),'three\n');other.run(['add','a.txt']);other.run(['commit','-m','Peer update']);other.run(['push']);
  call('pull',{remote:'origin'});assert.equal(readFileSync(join(owner,'a.txt'),'utf8'),'three\n');
  writeFileSync(join(owner,'a.txt'),'owner\n');status=sourceStatus(owner);call('stage',{path:'a.txt'});call('commit',{message:'Owner update'});
  writeFileSync(join(peer,'a.txt'),'peer\n');other.run(['add','a.txt']);other.run(['commit','-m','Diverged peer']);other.run(['push']);
  assert.throws(()=>call('push',{remote:'origin'}),/rejected|fetch first|non-fast-forward/i);assert.throws(()=>call('pull',{remote:'origin'}),/fast-forward|diverg/i);
  for(const name of ['--orphan','../bad','a..b','bad.lock'])assert.throws(()=>branchName(name));
  writeFileSync(join(owner,'.env'),'TOKEN=private');status=sourceStatus(owner);assert.throws(()=>call('stage',{path:'.env'}),/Credential/);
  assert.throws(()=>call('add-remote',{remote:'bad',url:'ext::cmd'}),/URL/);
});

test('manual file actions treat Git wildcard and exclusion characters literally',()=>{
  const container=mkdtempSync(resolve('.desktop/source-literal-')),root=join(container,'owner');mkdirSync(root);new ManualGit(root).run(['init','-b','main']);
  writeFileSync(join(root,'a[1].txt'),'selected\n');writeFileSync(join(root,'a1.txt'),'other\n');writeFileSync(join(root,'!important.txt'),'excluded-looking name\n');
  const apply=(command,path)=>sourceControl(root,{command,path,token:sourceStatus(root).token},join(container,'backups'));
  let status=apply('stage','a[1].txt');
  assert.equal(status.files.find(file=>file.path==='a[1].txt').index,'A');assert.equal(status.files.find(file=>file.path==='a1.txt').untracked,true);
  apply('unstage','a[1].txt');status=apply('stage','!important.txt');
  assert.equal(status.files.find(file=>file.path==='!important.txt').index,'A');assert.equal(status.files.find(file=>file.path==='a1.txt').untracked,true);
  const discarded=apply('discard','a[1].txt');assert.ok(discarded.backup);assert.equal(existsSync(join(root,'a[1].txt')),false);assert.equal(readFileSync(join(root,'a1.txt'),'utf8'),'other\n');
});

test('folder inventory and snapshots preserve bytes, exclude secrets, and reject stale scope',()=>{
  const root=mkdtempSync(resolve('.desktop/folder-snapshot-')),owner=join(root,'owner'),state=join(root,'state');mkdirSync(owner);mkdirSync(state);
  writeFileSync(join(owner,'source.mjs'),'export const value=1;\r\n');writeFileSync(join(owner,'.env'),'password="do-not-copy-this"');
  const info=inspectProject(owner);assert.equal(info.kind,'folder');assert.deepEqual(info.files,['source.mjs']);assert.equal(existsSync(join(owner,'.git')),false);
  snapshotFolder(owner,state);validateFolderSnapshot(state,owner);
  assert.equal(readFileSync(join(state,'folder-snapshot/source.mjs'),'utf8'),'export const value=1;\r\n');
  assert.equal(existsSync(join(state,'folder-snapshot/.env')),false);assert.equal(existsSync(join(owner,'.git')),false);
  writeFileSync(join(owner,'source.mjs'),'changed');assert.throws(()=>validateFolderSnapshot(state,owner),/Folder changed/);
});

test('non-Git folder runs verify privately, apply with crash recovery, and restore without overwriting conflicts', {timeout:240000},async()=>{
  const root=mkdtempSync(resolve('.desktop/folder-lifecycle-')),owner=join(root,'owner');cpSync(resolve('fixtures/m3/base'),owner,{recursive:true});
  const before=readFileSync(join(owner,'api.mjs'),'utf8');
  const draft=await operation({action:'draft',repository:owner,projects:join(root,'projects'),goal:'Use the updated item count and label.',proposal:JSON.parse(readFileSync('fixtures/m4/proposal.json','utf8')),
    selection:{writePaths:['api.mjs','web.mjs'],readPaths:[],newPaths:['notes.txt'],checks:['api.test.mjs','web.test.mjs','integration.test.mjs','release.test.mjs']}});
  assert.ok(draft.folderDirectory);assert.equal(readFileSync(join(owner,'api.mjs'),'utf8'),before);assert.equal(existsSync(join(owner,'.git')),false);
  const submitted=await operation({action:'submit-draft',file:draft.file,directory:draft.directory});const state=submitted.directory;
  const call=(action,args=[],code=0)=>cli(['src/cli.ts','git',action,'--state',state,...args],code);
  assert.throws(()=>applyFolder(draft.directory,state,owner,'0'.repeat(40)),/Publish an exact/);
  assert.equal(call('work',[],3).state,'review_required');
  for(const task of draft.plan.tasks){const packet=call('review',['--task',task.id]),file=join(root,task.id+'.json');writeFileSync(file,JSON.stringify({task:task.id,commit:packet.commit,packetHash:packet.packetHash,reviewer:'Independent folder fixture',verdict:'approved',notes:'Reviewed exact edits, frozen checks and requirements.'}));call('review',['--task',task.id,'--receipt',file]);}
  const gate=call('work',[],3);assert.equal(gate.state,'approval_required');call('approve',['--commit',gate.commit]);const published=call('work');
  writeFileSync(join(owner,'api.mjs'),'concurrent owner edit\n');
  assert.throws(()=>applyFolder(draft.directory,state,owner,published.commit),/Folder changed/);
  assert.deepEqual(applyFolder(draft.directory,state,owner,published.commit,false,{safeOnly:true}),{state:'conflict'});
  assert.equal(existsSync(join(draft.directory,'folder-apply.json')),false);
  assert.equal(readFileSync(join(owner,'api.mjs'),'utf8'),'concurrent owner edit\n');
  writeFileSync(join(owner,'api.mjs'),before);
  const interrupt=restore=>{
    const child=spawnSync(process.execPath,['--input-type=module','-e',
      "import {applyFolder} from './desktop/folder.mjs';applyFolder(...JSON.parse(process.argv[1]),{afterWrite(){process.exit(79)}})",
      JSON.stringify([draft.directory,state,owner,published.commit,restore])],{windowsHide:true,timeout:30000});
    assert.equal(child.status,79,child.stderr?.toString());
  };
  interrupt(false);
  const file=join(draft.directory,'folder-apply.json'),original=readFileSync(file),altered=JSON.parse(original);
  altered.rows.at(-1).after=Buffer.from('different bytes').toString('base64');
  writeFileSync(file,JSON.stringify(altered));
  assert.throws(()=>applyFolder(draft.directory,state,owner,published.commit),/journal contents/);
  writeFileSync(file,original);
  assert.equal(JSON.parse(readFileSync(join(draft.directory,'folder-apply.json'),'utf8')).state,'applying');
  const result=applyFolder(draft.directory,state,owner,published.commit);assert.equal(result.state,'complete');assert.match(readFileSync(join(owner,'api.mjs'),'utf8'),/return 2/);assert.equal(existsSync(join(owner,'.git')),false);
  applyFolder(draft.directory,state,owner,published.commit);writeFileSync(join(owner,'api.mjs'),'later owner edit\n');assert.throws(()=>applyFolder(draft.directory,state,owner,published.commit,true),/conflict/);assert.equal(readFileSync(join(owner,'api.mjs'),'utf8'),'later owner edit\n');
  writeFileSync(join(owner,'api.mjs'),'export function count() {\n  return 2;\n}\n');interrupt(true);const restored=applyFolder(draft.directory,state,owner,published.commit,true);assert.equal(restored.state,'restored');assert.equal(readFileSync(join(owner,'api.mjs'),'utf8'),before);assert.equal(existsSync(join(owner,'notes.txt')),false);
  writeFileSync('.desktop/verification/folder-lifecycle.json',JSON.stringify({passed:true,state,project:owner,commit:published.commit,crashRecovery:true,conflictsPreserved:true,restored:true,ownerGitCreated:false},null,2));
});
