import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const parts=[
 ['ingest/parse','parse a CSV line sku,qty into {sku,qty} with trimmed sku plus numeric qty',
  "line=>{const [sku,qty]=line.split(',');return {sku:sku.trim(),qty:Number(qty)}}",
  "a.deepEqual(fn(' Pen ,5'),{sku:'Pen',qty:5})"],
 ['ingest/validate','validate a CSV line via the existing import, returning true only for nonempty sku with a positive integer qty',
  "line=>{const {sku,qty}=input(line);return !!sku&&Number.isInteger(qty)&&qty>0}",
  "a.equal(fn('Pen,3'),true);for(const line of ['Pen,0','Pen,-1','Pen,1.5',' ,3'])a.equal(fn(line),false)","./parse.cjs"],
 ['ingest/importer','importer takes an array of CSV lines, returning only original lines accepted by the existing predicate',
  "lines=>lines.filter(input)","a.deepEqual(fn(['A,2','B,0','C,1']),['A,2','C,1'])","./validate.cjs"],
 ['stock/count','count the total qty of an array of {sku,qty} objects, returning a number',
  "rows=>rows.reduce((n,row)=>n+row.qty,0)","a.equal(fn([]),0);a.equal(fn([{sku:'Pen',qty:3},{sku:'Pen',qty:4}]),7)"],
 ['stock/summary','summary takes an array of {sku,qty} objects, returning {units,products} where units comes from the existing import plus products is the distinct sku total',
  "rows=>({units:input(rows),products:new Set(rows.map(x=>x.sku)).size})",
  "a.deepEqual(fn([{sku:'A',qty:1},{sku:'A',qty:2},{sku:'B',qty:2}]),{units:5,products:2})","./count.cjs"],
 ['view/dashboard','dashboard takes an array of {sku,qty} objects, using the existing import to return exactly the string N products / M units with numeric totals substituted',
  "rows=>{const s=input(rows);return s.products+' products / '+s.units+' units'}",
  "a.equal(fn([{sku:'A',qty:2},{sku:'B',qty:1}]),'2 products / 3 units')","../stock/summary.cjs"]
];
export const goal=parts.map(([,description])=>'Fix inventory. Keep existing require paths. Export one CommonJS function to '+description+'.').join('; ');
const prefix=dep=>dep?"const input=require('"+dep+"');\n":'';
export function setup(root){
 const files={};
 for(const [name,,code,check,dep] of parts){
   mkdirSync(join(root,name.split('/')[0]),{recursive:true});
   files[name+'.cjs']=prefix(dep)+'module.exports=()=>null;\n';
   files[name+'.test.cjs']="const fn=require('./"+name.split('/')[1]+".cjs'),a=require('node:assert/strict');require('node:test')('inventory',()=>{"+check+"});\n";
 }
 mkdirSync(join(root,'checks'));
 files['checks/integration.test.cjs']=parts.map(([name])=>"const "+name.split('/')[1]+"=require('../"+name+".cjs');").join('\n')+
 "\nrequire('node:test')('import and display',()=>{const rows=importer(['A,2','A,3','B,-2','C,1']).map(parse);require('node:assert/strict').equal(dashboard(rows),'2 products / 6 units')});\n";
 for(const [name,text] of Object.entries(files))writeFileSync(join(root,name),text,{flag:'wx'});
 return ()=>{for(const [name,text] of Object.entries(files))assert.equal(readFileSync(join(root,name),'utf8'),text);};
}
export async function proposal(input){
 const [name,,code,,dep]=parts.find(([key])=>input.includes(key+'.test.cjs'));
 const path=name+'.cjs';
 const adjusted=name==='ingest/validate'&&input.includes('Reject quantities over 1000.')
   ?code.replace('qty>0','qty>0&&qty<=1000'):code;
 assert.doesNotMatch(input,/node:assert|integration\.test/);
 await new Promise(resolve=>setTimeout(resolve,1500));
 return {version:1,questions:[],tasks:[{id:'inventory',goal:'Repair inventory',acceptance:['Correct inventory totals'],readPaths:[path],
   checks:[name+'.test.cjs'],dependsOn:[],edits:[{path,after:prefix(dep)+'module.exports='+adjusted+';\n'}]}]};
}
