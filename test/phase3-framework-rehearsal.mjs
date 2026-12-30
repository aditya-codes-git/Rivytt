import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'vite';

const dir=mkdtempSync(join(tmpdir(),'rivytt-react-fixture-'));
const require=createRequire(import.meta.url);
const versions=Object.fromEntries(['react','react-dom','vite'].map(name=>
 [name,JSON.parse(readFileSync(require.resolve(name+'/package.json'),'utf8')).version]));
const lock=JSON.parse(readFileSync(new URL('../package-lock.json',import.meta.url),'utf8'));
const expected=Object.fromEntries(Object.keys(versions).map(name=>[name,lock.packages['node_modules/'+name].version]));
assert.deepEqual(versions,expected);
writeFileSync(join(dir,'index.html'),'<html lang="en"><meta name="viewport" content="width=device-width"><title>Tasks</title><div id="root"></div><script type="module" src="/app.tsx"></script></html>');
writeFileSync(join(dir,'app.tsx'),`import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
type Task={label:string;done:boolean};
function Checklist(){
 const [items,setItems]=useState<Task[]>(()=>JSON.parse(localStorage.getItem('tasks')||'[]'));
 const [label,setLabel]=useState('');
 const save=(next:Task[])=>{localStorage.setItem('tasks',JSON.stringify(next));setItems(next)};
 return <main><label>Task <input value={label} onChange={event=>setLabel(event.target.value)} /></label>
 <button onClick={()=>{if(label.trim()){save([...items,{label,done:false}]);setLabel('')}}}>Add</button>
 <ul>{items.map((item,i)=><li key={i}><label><input type="checkbox" checked={item.done}
 onChange={()=>save(items.map((x,index)=>index===i?{...x,done:!x.done}:x))} />{item.label}</label></li>)}</ul></main>;
}
createRoot(document.getElementById('root')!).render(<Checklist />);`);
await build({root:dir,configFile:false,logLevel:'warn',resolve:{alias:[
 {find:'react-dom/client',replacement:require.resolve('react-dom/client')},
 {find:/^react$/,replacement:require.resolve('react')},
 {find:'react/jsx-runtime',replacement:require.resolve('react/jsx-runtime')},
]}});
assert.match(readFileSync(join(dir,'dist/index.html'),'utf8'),/assets\/.+\.js/);
console.log(JSON.stringify({task:'04',offlineReferenceBuild:true,versions,path:dir}));
