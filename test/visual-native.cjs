// Synthetic by default. Live mode requires explicit fixture-only subscription consent.
const {app,BrowserWindow,protocol,Menu}=require('electron');
const {mkdtempSync,mkdirSync,writeFileSync,readFileSync}=require('node:fs');
const {resolve,join}=require('node:path');
const {randomUUID,createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const {scheme,previewApp}=require('../desktop/preview.cjs');
const Conversations=require('../desktop/conversations.cjs');
const root=mkdtempSync(resolve('.desktop/visual-'));
const node=process.env.RIVYTT_TEST_NODE;
const live=process.env.RIVYTT_VISUAL_PILOT;
const local={provider:'antigravity',account:createHash('sha256').update('fixture@example.invalid').digest('hex'),name:'Fixture',launcher:{executable:node,args:[resolve('test/p02-google.mjs'),join(root,'count'),'--visual']}};
const profile=live?Object.values(JSON.parse(readFileSync(join(process.env.APPDATA,'Rivytt','profiles.json')))).filter(p=>p.provider===live&&(live==='antigravity'||live==='codex'&&p.credentials==='file')).at(-1):local;
assert.ok(profile&&node);
app.setPath('userData',root);
protocol.registerSchemesAsPrivileged([{scheme,privileges:{standard:true,secure:true,supportFetchAPI:true}}]);
app.on('window-all-closed',()=>{});
app.whenReady().then(async()=>{
 const core=require('../desktop/core-supervisor.cjs')(node,root);
 const project=join(root,'owner'),projects=join(root,'private');
 mkdirSync(project);mkdirSync(projects);
 const files={'index.html':'<link rel="stylesheet" href="./styles.css"><button>Go</button><script src="./app.js"></script>',
  'styles.css':'button{font-size:24px}', 'app.js':"document.querySelector('button').onclick=()=>{};",
  'app.test.cjs':"require('node:test')('click',()=>{const b={};require('node:vm').runInNewContext(require('node:fs').readFileSync('app.js','utf8'),{document:{querySelector:()=>b}});b.onclick({target:b});require('node:assert/strict').equal(b.textContent,'Updated')});",
  'server.cjs':"const fs=require('node:fs');require('node:http').createServer((req,res)=>{if(req.url==='/api/health')return res.end(JSON.stringify({ok:true}));res.end(fs.readFileSync(req.url==='/'?'index.html':req.url.slice(1)))}).listen(+process.env.PORT,'127.0.0.1')",
  'private.txt':'NO_SHARE'};
 for(const [path,text] of Object.entries(files))writeFileSync(join(project,path),text);
 const conversations=new Conversations(join(root,'history.json')),row=conversations.create(project);
 const profiles={test:profile};
 let window,approvals=0;
 const services={core,conversations,projects,profiles:()=>profiles,operation:(m,o)=>core.execute(m,o),
   confirm:async(title,body)=>{
     if(title==='Run private Node server?')return true;
     assert.match(title,/visual fix/);assert.match(body,/No screenshot/);
     assert.equal(++approvals,1);return true;
   },previewApp:async(...args)=>{
     const win=await previewApp(BrowserWindow,args[0],false,...args.slice(1));
     if(!args[4])window=win;return win;
   }};
 const workspace=require('../desktop/workspace.cjs')(services);
 const cmd=(action,data={})=>workspace({action,version:1,id:row.id,...data});
 const dev=(op,extra={})=>cmd('dev',{op,...extra});
 const begin=Date.now();
 try{
   await dev('live');
   const wc=window.webContents;
   wc.setBackgroundThrottling(false);window.restore();window.show();wc.invalidate();
   assert.equal(await wc.executeJavaScript("fetch('/api/health').then(r=>r.json()).then(v=>v.ok)"),true);
   let select;
   const original=Menu.buildFromTemplate;
   Menu.buildFromTemplate=items=>({popup(){select=items[0].click;}});
   wc.emit('context-menu',{}, {x:16,y:16});Menu.buildFromTemplate=original;
   await new Promise(r=>setTimeout(r,400));
   await select();
   assert.match(await cmd('preview-capture'),/^data:image\/png/);
   assert.equal((await dev('verify',{expected:'Updated'})).passed,false);
   assert.equal(await dev('fix',{expected:'Updated',profile:'test',requestId:randomUUID()}),true);
   assert.equal(row.draft.plan.tasks[0].edits[0].path,'app.js');
   assert.equal(approvals,1);
   for(const [path,text] of Object.entries(files))assert.equal(readFileSync(join(project,path),'utf8'),text);
   assert.ok(!JSON.stringify(conversations.public(row)).includes('data:image'));
   console.log('Passed',live||'fixture',Date.now()-begin);
 }finally{await dev('stop');core.close();}
}).then(()=>app.exit(0),error=>{console.error(error.stack);app.exit(1);});
