import {writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

export const goal='Fix checkout so discounts apply before tax. Preserve the CommonJS function signature in checkout.cjs. Arguments are price in cents, discount percent, tax percent. Return the resulting integer cents.';
export const correction='Round only at the end.';
export function seed(root){
 const files={
 'checkout.cjs':'// checkout(priceCents, discountPercent, taxPercent) returns integer cents.\nmodule.exports = (priceCents, discountPercent, taxPercent) => priceCents;\n',
 'checkout.test.cjs':`const test=require('node:test'), assert=require('node:assert/strict'), checkout=require('./checkout.cjs');
test('discount',()=>assert.equal(checkout(1000,20,10),880));
test('round once',()=>{assert.equal(checkout(101,50,10),56);assert.equal(checkout(109,50,10),60)});
test('no discount',()=>assert.equal(checkout(500,0,10),550));
`};
 for(const [name,value] of Object.entries(files))writeFileSync(join(root,name),value,{flag:'wx'});
 return ()=>{for(const [name,value] of Object.entries(files))assert.equal(readFileSync(join(root,name),'utf8'),value);};
}
export function answer(attempt){
 if(attempt===1)return {version:1,action:'search',argument:'priceCents',questions:[],tasks:[]};
 const after=attempt===2?'module.exports=(p,d,t)=>Math.round(Math.round(p*(100-d)/100)*(100+t)/100);':'module.exports=(p,d,t)=>Math.round(p*(100-d)*(100+t)/10000);';
 return {version:1,action:'propose',argument:'',questions:[],tasks:[{id:'checkout',goal:'Fix checkout',acceptance:['Discount before tax'],dependsOn:[],readPaths:['checkout.cjs'],checks:['checkout.test.cjs'],edits:[{path:'checkout.cjs',after}]}]};
}

export async function peer(input,file){
 let n=1;
 try{n=Number(readFileSync(file,'utf8'))+1;}catch{}
 writeFileSync(file,String(n));
 if(n===1)await new Promise(resolve=>setTimeout(resolve,2200));
 if(n>1&&!input.includes(correction)||n===3&&!input.includes('previous')||input.includes('node:assert'))throw Error('Missing correction, feedback or scope violation');
 return answer(n);
}
