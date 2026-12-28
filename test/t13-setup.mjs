import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import Conversations from '../desktop/conversations.cjs';

const dir=resolve(process.argv[2]),data=join(dir,'smoke-user-data'),project=join(dir,'activity-board');
const home=join(data,'login-profiles','fixture');
mkdirSync(home,{recursive:true});mkdirSync(project);
const files={
 'index.html':'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Activity board</title><link rel="stylesheet" href="styles.css"></head><body><main><h1>Activity board</h1><p>12 active tasks</p><div id="stats"></div></main><script src="app.js" defer></script></body></html>',
 'styles.css':'body{background:#111820;color:#e7ecf1;font:18px system-ui;margin:50px}main{max-width:32rem;border:1px solid #526476;border-radius:16px;padding:32px}h1{font-size:32px}',
 'app.js':"document.querySelector('#stats').textContent='3 ready for review';\n",
 'filters.cjs':"module.exports = 'All tasks';\n",
 'totals.cjs':"module.exports = 12;\n"
};
for(const [name,text] of Object.entries(files))writeFileSync(join(project,name),text);
const store=new Conversations(join(data,'conversations-v1.json')),root=store.create(project),outside=store.create(project);
root.title='Activity board changes';outside.title='Unrelated discussion';
const old=store.message(root,'assistant','Earlier checkpoint. The approval view should show exact worker changes.');old.status='complete';
const latest=store.message(root,'assistant','Later checkpoint. No files were applied.');latest.status='complete';
const tasks=['filters.cjs','totals.cjs'].map((path,i)=>({id:'worker-'+(i+1),dependsOn:[],
 edits:[{path,before:files[path],after:i?"module.exports = 15;\n":"module.exports = 'Ready for review';\n"}]}));
root.draft={base:'fixture-revision',plan:{tasks,finalChecks:[]},intents:{
 'worker-1':{goal:'Filter ready tasks',acceptance:[]},'worker-2':{goal:'Update activity totals',acceptance:[]}
},questions:[]};
root.revision=1;store.save();
const profile={name:'Offline ChatGPT',provider:'codex',credentials:'file',home,plan:'plus',
 account:createHash('sha256').update('fixture@example.invalid').digest('hex'),
 launcher:{executable:process.execPath,args:[resolve('test/p03-provider.mjs'),join(dir,'provider-input'),'--t13']}};
writeFileSync(join(data,'profiles.json'),JSON.stringify({fixture:profile}));
writeFileSync(join(dir,'setup.json'),JSON.stringify({t13:true,task:root.id,other:outside.id,project,files,axePath:resolve('node_modules/axe-core/axe.min.js')}));
