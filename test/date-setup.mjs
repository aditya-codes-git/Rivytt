import {mkdtempSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import Conversations from '../desktop/conversations.cjs';
const kind=process.argv[2]||'date', prior=process.argv[3];
if(kind==='node-filter'&&!/^date-ui-[\w-]+$/.test(prior||''))throw Error('Expected a disposable Node fixture.');
const directory=mkdtempSync(resolve('.desktop/date-ui-')),data=join(directory,'smoke-user-data'),project=join(kind==='node-filter'?resolve('.desktop',prior):directory,'calendar');
mkdirSync(data);if(kind!=='node-filter')mkdirSync(project);
if(kind==='visual'){
 const files={'index.html':'<link rel="stylesheet" href="./styles.css"><button>Go</button><script src="./app.js"></script>',
  'styles.css':'button{font-size:24px}', 'app.js':"document.querySelector('button').onclick=()=>{};",
  'app.test.cjs':"require('node:test')('click',()=>{const b={};require('node:vm').runInNewContext(require('node:fs').readFileSync('app.js','utf8'),{document:{querySelector:()=>b}});b.onclick({target:b});require('node:assert/strict').equal(b.textContent,'Updated')});",
  'server.cjs':"const fs=require('node:fs');require('node:http').createServer((req,res)=>{if(req.url==='/api/health')return res.end(JSON.stringify({ok:true}));res.end(fs.readFileSync(req.url==='/'?'index.html':req.url.slice(1)))}).listen(+process.env.PORT,'127.0.0.1')",
  'private.txt':'NO_SHARE'};
 for(const [path,text] of Object.entries(files))writeFileSync(join(project,path),text);
}
if(kind==='lead'){
 const tests={currency:"m==='USD'",contract:"m==='cents'",api:"m(20).cents===2000",ui:"typeof m({cents:2000})==='string'"};
 for(const [name,condition] of Object.entries(tests)){
  writeFileSync(join(project,name+'.cjs'),'module.exports=null;\n');
  writeFileSync(join(project,name+'.test.cjs'),"require('node:test')('"+name+"',()=>{const m=require('./"+name+".cjs');require('node:assert/strict').ok("+condition+")});\n");
 }
 writeFileSync(join(project,'integration.test.cjs'),"require('node:assert/strict').equal(require('./currency.cjs')+' '+require('./ui.cjs')(require('./api.cjs')(20)),'USD 20.00');");
}
if(kind==='split'){
 writeFileSync(join(project,'integration.test.cjs'),"require('node:assert/strict').equal(require('./label.cjs')+require('./parser.cjs'),5);");
 for(const [i,path] of ['label','parser'].entries()){
  writeFileSync(join(project,path+'.cjs'),'module.exports = '+i+';\n');
  writeFileSync(join(project,path+'.test.cjs'),"require('node:test')('"+path+"',()=>require('node:assert/strict').equal(require('./"+path+".cjs'),"+(i+2)+"));\n");
 }
}
if(kind==='workbench')writeFileSync(join(project,'reference.cjs'),'module.exports = "pane check";');
if(kind==='date'||kind==='workbench'){
writeFileSync(join(project,'date.cjs'),'module.exports = year => false;\n');
writeFileSync(join(project,'date.test.cjs'),"require('node:test')('leap years',()=>{const leap=require('./date.cjs');for(const year of [1900,2000,2001,2004])require('node:assert/strict').equal(leap(year),year===2000||year===2004)});\n");
}
const account=createHash('sha256').update('fixture@example.invalid').digest('hex');
writeFileSync(join(data,'profiles.json'),JSON.stringify({...(['split','lead'].includes(kind)?{other:{provider:'antigravity',name:'Fixture Two',account:createHash('sha256').update('other@example.invalid').digest('hex'),launcher:{executable:process.execPath,args:[resolve('test/p02-google.mjs'),join(directory,'counter-b'),'--'+kind,'--other']}}}:{}),google:{provider:'antigravity',name:'Fixture Google',account,launcher:{executable:process.execPath,args:[resolve('test/p02-google.mjs'),join(directory,'counter'),'--'+kind]}}}));
const row=new Conversations(join(data,'conversations-v1.json')).create(project);
writeFileSync(join(directory,'setup.json'),JSON.stringify({repairDemo:true,kind,id:row.id}));
console.log(directory);
