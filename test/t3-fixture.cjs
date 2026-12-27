const fs=require('node:fs'),{join}=require('node:path'),assert=require('node:assert/strict');
const goal='Fix checkout UI to display total cents and correct service to multiply unit price by quantity';
const revised=goal+' for integer inputs';
const files={
 'ui.cjs':"// private-ui\nmodule.exports = cents => 'wrong';\n",
 'service.cjs':"// private-service\nmodule.exports = (unit, count) => 0;\n",
 'ui.test.cjs':"require('node:test')('label',()=>require('node:assert/strict').equal(require('./ui.cjs')(150),'150 cents'));\n",
 'service.test.cjs':"require('node:test')('quantity',()=>require('node:assert/strict').equal(require('./service.cjs')(125,3),375));\n",
 'integration.test.cjs':"require('node:test')('checkout totals',()=>require('node:assert/strict').equal(require('./ui.cjs')(require('./service.cjs')(79,4)),'316 cents'));\n"
};
function setup(dir){
 for(const [path,text] of Object.entries(files))fs.writeFileSync(join(dir,path),text,{flag:'wx'});
 return ()=>{for(const [path,text] of Object.entries(files))assert.equal(fs.readFileSync(join(dir,path),'utf8'),text);};
}
function proposal(input,capture){
 const ui=input.includes('private-ui');
 const path=ui?'ui.cjs':'service.cjs';
 assert.equal(input.includes('private-service'),!ui);
 assert.doesNotMatch(input,/316 cents|node:assert|integration.test/);
 fs.appendFileSync(capture+'.events',JSON.stringify({path,start:Date.now()})+'\n');
 if(!ui&&!input.includes('integer inputs'))return null;
 const after=ui?"module.exports = cents => cents + ' cents';\n":"module.exports = (unit,count) => unit * count;\n";
 return {version:1,questions:[],tasks:[{id:'checkout',goal:'Fix checkout',acceptance:['Correct invoice'],dependsOn:[],readPaths:[path],checks:[path.replace('.cjs','.test.cjs')],edits:[{path,after}]}]};
}
module.exports={goal,revised,setup,proposal};
