const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {join}=require('node:path');
const {appendFileSync}=require('node:fs');
module.exports=async({window,setupSmoke,dialog,wait,evaluate,click,fill,capture,audit,phases})=>{
 const git=args=>{const result=spawnSync('git',args,{windowsHide:true,encoding:'utf8',timeout:30000});assert.equal(result.status,0,result.stderr||String(result.error));return result.stdout.trim();};
 dialog.showMessageBox=async()=>({response:0});
 const remote=join(setupSmoke.directory,'local-remote.git');git(['init','--bare',remote]);
 await click('Source Control');await wait('[...document.querySelectorAll("button")].some(b=>b.textContent.trim()==="Initialize repository"&&!b.disabled)');await click('Initialize repository');
 await wait('document.querySelector(".source-branch")?.textContent.includes("No commits yet")');
 git(['-C',setupSmoke.project,'config','user.name','UX fixture']);git(['-C',setupSmoke.project,'config','user.email','fixture@local.invalid']);git(['-C',setupSmoke.project,'config','core.autocrlf','false']);
 appendFileSync(join(setupSmoke.project,'.git','info','exclude'),'\n/.env\n');
 await wait(`document.querySelector('[aria-label="Refresh Source Control"]')&&!document.querySelector('[aria-label="Refresh Source Control"]').disabled`);await evaluate(`document.querySelector('[aria-label="Refresh Source Control"]').click();true`);await wait('document.querySelector(".source-control").getAttribute("aria-busy")==="true"');await wait('document.querySelector(".source-control").getAttribute("aria-busy")==="false"');
 for(const name of ['README.md','app.js','package.json']){
  const stage=JSON.stringify('[aria-label="Stage '+name+'"]'),unstage=JSON.stringify('[aria-label="Unstage '+name+'"]');await wait(`document.querySelector(${stage})&&!document.querySelector(${stage}).disabled`);await evaluate(`document.querySelector(${stage}).click();true`);await wait(`document.querySelector(${unstage})&&!document.querySelector(${unstage}).disabled`);
 }
 await fill('#commit-message','Verify workspace source controls');await click('Commit staged changes');await wait('document.querySelector(".source-notice")?.textContent.includes("Commit recorded locally")');
 await evaluate('document.querySelector(".source-branches").open=true;true');await fill('input[aria-label="New branch name"]','feature/ux');await click('Create & switch branch');await wait('document.querySelector(".source-branch")?.textContent==="feature/ux"');
 await evaluate('document.querySelector(".source-remotes details").open=true;true');await fill('input[aria-label="Remote URL"]','file:///'+remote.replaceAll('\\','/'));await click('Add remote');
 await wait('[...document.querySelectorAll("button")].some(b=>b.textContent.trim()==="Push"&&!b.disabled)');await click('Push');await wait('document.querySelector(".source-notice")?.textContent==="Push completed."');
 await wait('[...document.querySelectorAll("button")].some(b=>b.textContent.trim()==="Fetch"&&!b.disabled)');await click('Fetch');await wait('document.querySelector(".source-notice")?.textContent==="Fetched remote refs."');
 await wait('[...document.querySelectorAll("button")].some(b=>b.textContent.trim()==="Pull"&&!b.disabled)');await click('Pull');await wait('document.querySelector(".source-notice")?.textContent==="Fast-forward pull completed."');
 assert.equal(git(['-C',setupSmoke.project,'rev-parse','HEAD']),git(['--git-dir='+remote,'rev-parse','refs/heads/feature/ux']));
 await wait('!document.querySelector("#composer").disabled');await audit('source-control-desktop');await capture('source-control-desktop');
 window.setSize(800,850);await new Promise(r=>setTimeout(r,220));assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);assert.equal(await evaluate('(()=>{const r=document.querySelector(".source-control").getBoundingClientRect();return r.width>300&&r.right<=innerWidth&&r.left>=54;})()'),true);await audit('source-control-narrow');await capture('source-control-narrow');
 window.setSize(1400,900);await click('Projects');await wait('!document.querySelector("#composer").disabled');await evaluate('document.querySelector("[aria-controls=workspace-inspector][aria-expanded=false]")?.click();true');await evaluate('document.querySelector(".composer-context>button").click();true');await wait('document.querySelector(".context-approval")');phases.push('manual-git-init-stage-commit-branch-local-push-fetch-pull-responsive');
};
