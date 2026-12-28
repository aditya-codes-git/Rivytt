import {readFileSync,readdirSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {contextIndex,workspaceSources} from './context.mjs';
import {stackLock,stackLockDigest} from './vite-cache.mjs';
import {stackPath,stackFileLimit,stackTotalLimit} from './private-tree.mjs';

const manifest=stackLock.packages[''];
const dependencies=manifest.dependencies;
const required=['index.html','styles.css','src/main.jsx','server.cjs'];
const otherLocks=['yarn.lock','pnpm-lock.yaml','npm-shrinkwrap.json','bun.lock','bun.lockb'];
const seeds={
 'index.html':'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Expense tracker</title><link rel="stylesheet" href="./styles.css"><main id="root"></main><script src="./app.js" defer></script></html>',
 'styles.css':'body{margin:0;background:#101010;color:#eee;font:16px system-ui}main{max-width:44rem;margin:9vh auto;padding:24px}label{display:block;margin:12px 0}input,button{font:inherit;margin-left:8px;padding:8px;color:inherit;background:#232323;border:1px solid #666;border-radius:6px}li{padding:12px;border-bottom:1px solid #444}strong{font-size:1.4em}',
 'src/main.jsx':`import React from 'react';
import {createRoot} from 'react-dom/client';
import {Expenses} from './Expenses.jsx';
createRoot(document.querySelector('#root')).render(<Expenses/>);
`,
 'src/Expenses.jsx':`import React,{useEffect,useState} from 'react';
import {total,money} from '@workspace/totals';
export function Expenses(){
 const [rows,setRows]=useState([]),[description,setDescription]=useState(''),[amount,setAmount]=useState(''),[notice,setNotice]=useState('');
 const read=async()=>{const response=await fetch('/api/expenses');if(!response.ok)throw Error('Could not load expenses');setRows(await response.json());};
 useEffect(()=>{read().catch(error=>setNotice(error.message));},[]);
 async function add(event){
   event.preventDefault();
   try{
     const response=await fetch('/api/expenses',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({description,cents:Math.round(Number(amount)*100)})});
     if(!response.ok)throw Error('Could not save expense');
     await read();setDescription('');setAmount('');setNotice('Saved');
   }catch(error){setNotice(error.message);}
 }
 return <><h1>Expense tracker</h1><form onSubmit={add}>
   <label>Description<input required maxLength={80} value={description} onChange={e=>setDescription(e.target.value)}/></label>
   <label>Amount<input required type="number" min=".01" max="10000" step=".01" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
   <button type="submit">Add expense</button></form>
   <p role="status">{notice}</p><strong>Total {money(total(rows))}</strong>
   <ul>{rows.map(row=><li key={row.id}>{row.description} · {money(row.cents)}</li>)}</ul></>;
}
`,
 'packages/totals/package.json':JSON.stringify({name:'@workspace/totals',type:'module',exports:'./src/money.js'},null,2)+'\n',
 'packages/totals/src/money.js':"export const total=rows=>rows.reduce((sum,row)=>sum+row.cents,0);\nexport const money=cents=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);\n",
 'server.cjs':`const express=require('express');
const {DatabaseSync}=require('node:sqlite');
const db=new DatabaseSync('/work/.rivytt-state/expenses.sqlite');
db.exec('CREATE TABLE IF NOT EXISTS expenses(id INTEGER PRIMARY KEY, description TEXT NOT NULL,cents INTEGER NOT NULL) STRICT');
const app=express();
app.disable('x-powered-by');
app.use(express.json({limit:'8kb'}));
app.get('/health',(_req,res)=>res.json({nonce:process.env.RIVYTT_NONCE}));
app.get('/api/expenses',(_req,res)=>res.json(db.prepare('SELECT * FROM expenses ORDER BY id').all()));
app.post('/api/expenses',(req,res)=>{
 const {description,cents}=req.body||{};
 if(typeof description!=='string'||!description.trim()||description.length>80||!Number.isSafeInteger(cents)||cents<1||cents>1000000)
   return res.status(400).json({error:'Enter a description and valid amount.'});
 if(db.prepare('SELECT count(*) AS count FROM expenses').get().count>=120)
   return res.status(409).json({error:'Expense limit reached.'});
 db.prepare('INSERT INTO expenses(description,cents) VALUES(?,?)').run(description.trim(),cents);
 res.status(201).json({ok:true});
});
app.listen(Number(process.env.PORT),'127.0.0.1');
`,
 'package.json':JSON.stringify({...manifest,private:true},null,2)+'\n',
 'package-lock.json':JSON.stringify(stackLock,null,2)+'\n'
};

export const stackSeeds=Object.freeze(seeds);

const localManifest=/^packages\/([a-z][\w-]*)\/package\.json$/;
const equal=(a,b)=>JSON.stringify(normalize(a))===JSON.stringify(normalize(b));
function normalize(value){
 if(Array.isArray(value))return value.map(normalize);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(key=>[key,normalize(value[key])]));
 return value;
}
function validateLock(files){
 const manifest=JSON.parse(files.find(file=>file.path==='package.json').text);
 const locked=JSON.parse(files.find(file=>file.path==='package-lock.json').text);
 const invalid=()=>{throw Error('Use the approved React and Express versions and an npm v3 lock matching the workspace. Custom dependencies and scripts are unsupported.');};
 if(!manifest||Object.keys(manifest).some(key=>!['name','version','private','type','dependencies','workspaces'].includes(key))||
    !equal(manifest.dependencies,dependencies))invalid();
 if(manifest.workspaces===undefined){
   if(!equal(locked,stackLock))invalid();
   return;
 }
 const locals=files.filter(file=>localManifest.test(file.path)).map(file=>{
   const [,folder]=localManifest.exec(file.path);
   const entry=JSON.parse(file.text);
   return {path:'packages/'+folder,name:'@workspace/'+folder,version:entry.version};
 });
 const names=locals.map(({path})=>path).sort();
 const declared=manifest.workspaces;
 if(manifest.private!==true||!names.length||!Array.isArray(declared)||
    !(equal(declared,['packages/*'])||equal([...declared].sort(),names)))invalid();
 const packages={...stackLock.packages,'':{
   ...Object.fromEntries(['name','version'].filter(key=>manifest[key]!==undefined).map(key=>[key,manifest[key]])),
   dependencies,workspaces:declared
 }};
 // npm records local package versions, if supplied, and a separate in-tree link.
 for(const {path,name,version} of locals){
   packages[path]={name,...(version===undefined?{}:{version})};
   packages['node_modules/'+name]={resolved:path,link:true};
 }
 const {name,version}=manifest;
 const expected={...(name===undefined?{}:{name}),...(version===undefined?{}:{version}),lockfileVersion:3,requires:true,packages};
 if(!equal(locked,expected))invalid();
}

function aliases(files){
 const names=new Set(files.map(file=>file.path));
 return files.filter(file=>localManifest.test(file.path)).map(file=>{
   const [,folder]=localManifest.exec(file.path);
   const expected='@workspace/'+folder;
   const entry=JSON.parse(file.text);
   if(Object.keys(entry).some(key=>!['name','type','exports','version'].includes(key))||entry.name!==expected||entry.type!=='module'||
      (entry.version!==undefined&&(typeof entry.version!=='string'||!/^\d+\.\d+\.\d+$/.test(entry.version)))||
      typeof entry.exports!=='string'||!entry.exports.startsWith('./src/'))throw Error('Local packages require an approved workspace name and one source entry.');
   const path='packages/'+folder+'/'+entry.exports.slice(2);
   if(!stackPath(path)||!names.has(path))throw Error('Local package entry is missing or excluded.');
   return {find:expected,replacement:'/work/'+path};
 });
}

export function selectStack(project,excluded=[]){
 const index=contextIndex(project,excluded);
 if(readdirSync(index.root).length===0){
   const files=Object.entries(seeds).map(([path,text])=>({path,text}));
   return {seeded:true,files,aliases:aliases(files),lock:stackLockDigest};
 }
 if(otherLocks.some(path=>lstatSync(join(index.root,path),{throwIfNoEntry:false}))||
   index.files.some(({path})=>/(^|\/)(next|vite)\.config\./.test(path)))
   throw Error('Only the approved React and Express profile is supported. Custom build configs and other locks are disabled.');
 const paths=index.files.map(file=>file.path).filter(stackPath);
 if(required.some(path=>!paths.includes(path))||paths.length>32)throw Error('Choose the supported stack layout with up to 32 source files.');
 const manifests=index.files.map(file=>file.path).filter(path=>localManifest.test(path));
 if(manifests.length>8)throw Error('Use at most eight local packages.');
 const files=[...workspaceSources(index,[...paths,...manifests],stackFileLimit),...workspaceSources(index,['package.json','package-lock.json'],96*1024)];
 const resolved=aliases(files);
 validateLock(files);
 if(files.reduce((size,file)=>size+Buffer.byteLength(file.text),0)>stackTotalLimit)throw Error('Stack inputs exceed 160 KiB.');
 return {seeded:false,files,aliases:resolved,lock:stackLockDigest};
}
