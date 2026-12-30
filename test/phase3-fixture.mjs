import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const modules=[
 ['ingest/parse','1',1],
 ['ingest/validate',"require('./parse.cjs')+1",2],
 ['ingest/importer',"require('./validate.cjs')+1",3],
 ['stock/count','4',4],
 ['stock/summary',"require('./count.cjs')+1",5],
 ['view/dashboard',"require('../stock/summary.cjs')+1",6]
];
export const goal='Fix inventory parse and validate and importer and count and summary and dashboard';
export function setup(root){
 const files={};
 for(const [path,expression,value] of modules){
   mkdirSync(join(root,path.split('/')[0]),{recursive:true});
   files[path+'.cjs']='module.exports='+expression+'-1;\n';
   files[path+'.test.cjs']="require('node:test')('inventory',()=>require('node:assert/strict').equal(require('./"+path.split('/')[1]+".cjs'),"+value+"));\n";
 }
 mkdirSync(join(root,'checks'));
 files['checks/integration.test.cjs']="require('node:test')('inventory',()=>require('node:assert/strict').equal("+
   modules.map(([path])=>"require('../"+path+".cjs')").join('+')+",21));\n";
 for(const [name,text] of Object.entries(files))writeFileSync(join(root,name),text,{flag:'wx'});
 return ()=>{for(const [name,text] of Object.entries(files))assert.equal(readFileSync(join(root,name),'utf8'),text);};
}
export async function proposal(input){
 await new Promise(resolve=>setTimeout(resolve,1400));
 assert.doesNotMatch(input,/node:assert|integration\.test/);
 const [name,expression]=modules.find(([key])=>input.includes(key+'.test.cjs'));
 const path=name+'.cjs';
 return {version:1,questions:[],tasks:[{id:'fix',goal:'Fix inventory',acceptance:['Correct result'],readPaths:[path],
   checks:[name+'.test.cjs'],dependsOn:[],edits:[{path,after:'module.exports='+expression+';\n'}]}]};
}
