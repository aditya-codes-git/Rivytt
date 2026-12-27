// Source Electron. Exercise the real renderer and Core with no connected subscriptions.
const {join,resolve}=require('node:path');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const directory=fs.mkdtempSync(resolve('.desktop/t1-ui-'));
execFileSync('node',['test/p02-setup.mjs',directory],{windowsHide:true});
const root=join(directory,'safe-project');
for(const folder of ['api','api-old','web'])fs.mkdirSync(join(root,folder));
for(const path of ['api/go.mod','api/main.go','api-old/pyproject.toml','web/package.json','web/app.test.cjs','.env']){
  fs.writeFileSync(join(root,path),path==='api/main.go'?'package main\n'+'// code\n'.repeat(40)+'// last page':'');
}
const other=join(directory,'git-project');
fs.mkdirSync(other);
const git=(...args)=>execFileSync('git',args,{cwd:other,windowsHide:true,encoding:'utf8'});
git('init','-q');
fs.writeFileSync(join(other,'main.py'),'print(1)');
git('add','main.py');
git('-c','user.name=Fixture','-c','user.email=test@example.invalid','commit','-qm','seed');
fs.writeFileSync(join(other,'main.py'),'print(2)');
fs.writeFileSync(join(other,'untracked.py'),'print(3)');
const before=git('status','--porcelain');
const Conversations=require('../desktop/conversations.cjs');
const store=new Conversations(join(directory,'smoke-user-data','conversations-v1.json'));
store.create(other).title='Dirty Git fixture';
const large=join(directory,'large');
fs.mkdirSync(large);
for(let i=0;i<=5000;i++)fs.writeFileSync(join(large,'module-'+String(i).padStart(4,'0')+'.py'),'value = '+i);
store.create(large).title='Large folder fixture';store.save();
Object.assign(process.env,{RIVYTT_DESKTOP_SMOKE:join(directory,'result.json'),RIVYTT_DESKTOP_SETUP_FIXTURE:join(directory,'setup.json'),RIVYTT_WORKSPACE_SMOKE:'1'});
console.log(directory);
const harness=require.resolve('../desktop/p02-smoke.cjs');
require(harness);
require.cache[harness].exports=async({window,app,smokeFile})=>{
 const evaluate=code=>window.webContents.executeJavaScript(code,true);
 const wait=async code=>{
   const deadline=Date.now()+15000;
   while(!await evaluate('Boolean('+code+')')){
     if(Date.now()>deadline)throw Error('Timeout '+code);
     await new Promise(r=>setTimeout(r,50));
   }
 };
 const button=async label=>{
   const expr='[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==='+JSON.stringify(label)+'&&!b.disabled)';
   await wait(expr);await evaluate(expr+'.click();true');
 };
 const list='[...document.querySelectorAll(".workspace-file-list button")].map(b=>b.title).sort()';
 const capture=async name=>fs.writeFileSync(smokeFile+'.'+name+'.png',(await window.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());
 try{
   await wait('document.querySelector(".project-group nav button:enabled")');
   const switchTask=async label=>{
     const target='[...document.querySelectorAll(".project-group nav button:enabled")].find(b=>b.textContent.includes('+JSON.stringify(label)+'))';
     await wait(target);await evaluate(target+'.click();true');
   };
   await switchTask('P02 synthetic');
   await wait('document.querySelector("#composer:enabled")');
   await button('Files');
   await wait('document.querySelector(".task-files select")');
   assert.deepEqual(await evaluate(list),['api-old/pyproject.toml','api/go.mod','api/main.go','web/app.test.cjs','web/package.json']);
   await capture('all');
   await evaluate('(()=>{const s=document.querySelector(".task-files select");s.value="api";s.dispatchEvent(new Event("change",{bubbles:true}));return true})()');
   await wait(list+'.length===2');
   assert.deepEqual(await evaluate(list),['api/go.mod','api/main.go']);
   fs.writeFileSync(join(root,'api/new.go'),'package main');
   await button('Refresh files');await wait(list+'.length===3');
   await evaluate('document.querySelector("#workspace-file-search").focus();true');
   await window.webContents.insertText('main.go');await wait(list+'.length===1');
   await capture('filtered');
   await button('api/main.go');await wait('document.querySelector("dialog pre")?.textContent.includes("package main")');
   await capture('preview');
   await button('Next lines');await wait('document.querySelector("dialog pre")?.textContent.includes("last page")');
   fs.appendFileSync(join(root,'api/main.go'),'\n// changed');
   await button('Previous lines');await wait('document.querySelector("dialog [role=alert]")?.textContent.includes("File changed")');
   await evaluate('document.querySelector("dialog header button").click();true');
   await switchTask('Dirty Git fixture');
   await wait('document.querySelector(".conversation-head")?.textContent.includes("Dirty Git fixture")');
   await button('Files');await wait(list+'.includes("untracked.py")');
   assert.deepEqual(await evaluate(list),['main.py','untracked.py']);
   await capture('git');
   assert.equal(git('status','--porcelain'),before);
   await switchTask('Large folder fixture');
   await wait('document.querySelector(".conversation-head")?.textContent.includes("Large folder fixture")');
   await button('Files');
   await wait('document.querySelector(".task-files")?.textContent.includes("Browse and discuss only")');
   await evaluate('document.querySelector("#workspace-file-search").focus();true');
   await window.webContents.insertText('5000.py');
   await wait(list+'.length===1');
   await button('module-5000.py');
   await wait('document.querySelector("dialog pre")?.textContent.includes("value = 5000")');
   assert.equal(await evaluate('document.querySelector("dialog").textContent.includes("Edit private copy")'),false);
   await capture('large');
   assert.ok(!fs.existsSync(join(root,'.git')));
   fs.writeFileSync(smokeFile,JSON.stringify({passed:true}));
   app.exit(0);
 }catch(error){console.error(error);await capture('failure');app.exit(1);}
};
require('../desktop/main.cjs');
