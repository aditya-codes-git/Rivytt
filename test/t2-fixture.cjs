const assert=require('node:assert/strict');
const {join}=require('node:path');
const {readFileSync,writeFileSync}=require('node:fs');
const goal='Fix invoice calculation. In subtotal.cjs multiply integer unit cents by quantity. In discount.cjs subtract discount cents from the subtotal and clamp at zero. Preserve both CommonJS function exports. Update both files in one task.';
const files={
 'subtotal.cjs':'module.exports = (unitCents,quantity) => unitCents + quantity;\n',
 'discount.cjs':'module.exports = (subtotalCents,discountCents) => subtotalCents + discountCents;\n',
 'invoice.test.cjs':`const test=require('node:test'),assert=require('node:assert/strict'),subtotal=require('./subtotal.cjs'),discount=require('./discount.cjs');
test('quantity',()=>assert.equal(subtotal(127,3),381));
test('discount',()=>assert.equal(discount(381,101),280));
test('floor',()=>assert.equal(discount(300,320),0));
`};
function setup(dir){
 for(const [name,text] of Object.entries(files))writeFileSync(join(dir,name),text,{flag:'wx'});
 return ()=>{for(const [name,text] of Object.entries(files))assert.equal(readFileSync(join(dir,name),'utf8'),text);};
}
const proposal={version:1,questions:[],tasks:[{id:'invoice',goal:'Fix invoice totals',acceptance:['Correct total'],dependsOn:[],readPaths:['subtotal.cjs','discount.cjs'],checks:['invoice.test.cjs'],edits:[
 {path:'subtotal.cjs',after:'module.exports = (unitCents,quantity) => unitCents * quantity;\n'},
 {path:'discount.cjs',after:'module.exports = (subtotalCents,discountCents) => Math.max(0, subtotalCents - discountCents);\n'}]}]};
module.exports={setup,goal,proposal};
