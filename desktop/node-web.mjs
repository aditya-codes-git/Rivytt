import {createHash} from 'node:crypto';

const manifest={name:'local-expenses',private:true,version:'1.0.0',engines:{node:'>=24'},scripts:{start:'node server.cjs',test:'node checks/web.test.cjs'}};
const page='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Expenses</title><link rel="stylesheet" href="./styles.css"><main><h1>Expenses</h1><form><label>Description<input id="name" required maxlength="80"></label><label>Amount<input id="amount" type="number" required min="0.01" max="1000000" step=".01"></label><button>Add expense</button></form><label id="filter" hidden>Minimum amount<input type="number" id="minimum" min="0" step=".01"></label><h2 aria-live="polite"></h2><ul></ul><p role="alert"></p></main><script src="./app.js"></script></html>';
const styles=':root{color-scheme:light dark;font:16px/1.55 system-ui}main{max-width:680px;margin:6vh auto;padding:20px}form,li{display:flex;align-items:end;gap:12px;flex-wrap:wrap;padding:18px 0;border-bottom:1px solid #8886}li{justify-content:space-between}input,button{display:block;padding:10px;border:1px solid #8889;border-radius:8px;font:inherit;max-width:100%;box-sizing:border-box}button{background:#2544b8;color:white;cursor:pointer}label{margin-top:8px}li{overflow-wrap:anywhere}';
const client=String.raw`
const el=s=>document.querySelector(s);
el('h1').textContent=ui.title;
el('#filter').hidden=!ui.minimum;
let rows=[],sequence=0;
try{rows=JSON.parse(localStorage.getItem('expenses-v1')||'[]')}catch{}
async function draw(){
 const id=++sequence;
 try{
  const min=Math.round(Number(el('#minimum').value)*100);
  const visible=await query(rows,min);
  if(id!==sequence)return;
  el('ul').replaceChildren();
  for(const row of visible){
   const li=document.createElement('li'),remove=document.createElement('button');
   li.textContent=row.name+' · '+(row.cents/100).toFixed(2);
   remove.textContent='Remove';
   remove.onclick=()=>{rows=rows.filter(r=>r.id!==row.id);save()};
   li.append(remove);el('ul').append(li);
  }
  el('h2').textContent='Total · '+(visible.reduce((sum,r)=>sum+r.cents,0)/100).toFixed(2);
  el('[role=alert]').textContent='';
 }catch{if(id===sequence)el('[role=alert]').textContent='Unable to load expenses.'}
}
function save(){try{localStorage.setItem('expenses-v1',JSON.stringify(rows))}catch{}draw()}
el('#minimum').oninput=draw;
el('form').onsubmit=e=>{
 e.preventDefault();
 const name=el('#name').value.trim(),cents=Math.round(Number(el('#amount').value)*100);
 if(!name||!Number.isSafeInteger(cents)||cents<1)return;
 rows.push({id:crypto.randomUUID(),name,cents});el('form').reset();save();
};
draw();
`;
const server=String.raw`const fs=require('node:fs'),http=require('node:http'),query=require('./api.cjs');
const assets={'/':['index.html','text/html'],'/styles.css':['styles.css','text/css'],'/app.js':['client.js','text/javascript']};
const server=http.createServer(async(req,res)=>{
 res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
 res.setHeader('X-Content-Type-Options','nosniff');
 const host='127.0.0.1:'+server.address().port;
 if(req.headers.host!==host||req.headers.origin&&req.headers.origin!=='http://'+host){res.writeHead(403);return res.end()}
 if(req.method==='GET'&&Object.hasOwn(assets,req.url)){
  const [path,type]=assets[req.url];
  let text=fs.readFileSync(path,'utf8');
  if(path==='client.js')text='const ui='+JSON.stringify(require('./ui.cjs'))+';const query=async(rows,min)=>{const r=await fetch("/api/expenses",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({rows,min})});if(!r.ok)throw Error();return r.json()};'+text;
  res.writeHead(200,{'Content-Type':type+'; charset=utf-8'});return res.end(text);
 }
 if(req.url!=='/api/expenses'||req.method!=='POST'){res.writeHead(404);return res.end()}
 try{
  if(req.headers['content-type']!=='application/json')throw Error();
  const chunks=[];let bytes=0;
  for await(const part of req){if((bytes+=part.length)>262144)throw Error();chunks.push(part)}
  const {rows,min}=JSON.parse(Buffer.concat(chunks).toString());
  if(!Array.isArray(rows)||!Number.isSafeInteger(min)||min<0||!rows.every(r=>r&&Number.isSafeInteger(r.cents)&&r.cents>0&&typeof r.name==='string'))throw Error();
  const answer=JSON.stringify(query(rows,min));
  res.writeHead(200,{'Content-Type':'application/json'});res.end(answer);
 }catch{res.writeHead(400);res.end()}
});
server.listen(Number(process.env.PORT||3000),'127.0.0.1',()=>console.log(server.address().port));
`;
const check=String.raw`const assert=require('node:assert/strict');
require('node:test')('expense UI and API agree',()=>{
const ui=require('../ui.cjs'),query=require('../api.cjs');
assert.equal(typeof ui.title,'string');
assert.ok(ui.title.trim()&&ui.title.length<100);
assert.equal(typeof ui.minimum,'boolean');
const rows=[{name:'Tea',cents:99},{name:'Lunch',cents:100},{name:'Train',cents:101}];
assert.deepEqual(query(structuredClone(rows),0),rows);
assert.deepEqual(query([],100),[]);
if(ui.minimum)assert.deepEqual(query(structuredClone(rows),100),rows.slice(1));
});
`;
const json=value=>JSON.stringify(value,null,2)+'\n';
export const webSeeds={
 'package.json':json(manifest),'package-lock.json':json({name:manifest.name,version:manifest.version,lockfileVersion:3,requires:true,packages:{'':{name:manifest.name,version:manifest.version,engines:manifest.engines}}}),
 'index.html':page,'styles.css':styles,'server.cjs':server,'client.js':client,'checks/web.test.cjs':check,
 'README.md':'Run node server.cjs from this directory and open http://127.0.0.1:3000/. Expenses are stored in this browser. Run node checks/web.test.cjs to verify the contract.\n'
};
export const webPaths=['ui.cjs','api.cjs'];
export function webBundle(files){
 const wrap=code=>'(()=>{const module={exports:{}};\n'+code+'\nreturn module.exports})()';
 const js='const ui='+wrap(files['ui.cjs'])+',query='+wrap(files['api.cjs'])+';'+client;
 if(Buffer.byteLength(js)>8192)throw Error('Preview too large. Keep both modules below 5 KiB combined.');
 return {'index.html':page,'styles.css':styles,'app.js':js};
}
export const fingerprint=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
