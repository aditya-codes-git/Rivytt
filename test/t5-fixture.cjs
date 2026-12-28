const goal='Fix mobile checkout. Click Checkout, enter Ada in Name, select Express in Delivery, click Pay, expect Order placed';
const fixed="document.querySelector('#pay').onclick=()=>{if(document.querySelector('#name').value==='Ada'&&document.querySelector('#delivery').value==='express')document.querySelector('output').textContent='Order placed';};";
const files={
 'index.html':'<link rel="stylesheet" href="./styles.css"><a href="#cart">Checkout</a><main id="cart"><label>Name<input id="name"></label><label>Delivery<select id="delivery"><option>Standard</option><option value="express">Express</option></select></label><button id="pay">Pay</button><output></output></main><script src="./app.js"></script>',
 'styles.css':'body{font:20px system-ui;padding:24px}main{display:none}main:target{display:grid;gap:16px}input,select{margin-left:12px}button{padding:12px}',
 'app.js':fixed.replace('()=>{',"()=>{if(innerWidth<600){console.error('NO_SHARE');return}"),
 'app.test.cjs':"require('node:test')('checkout',()=>{for(const innerWidth of [392,1280]){const elements={'#name':{value:'Ada'},'#delivery':{value:'express'},'#pay':{},output:{}};require('node:vm').runInNewContext(require('node:fs').readFileSync('app.js','utf8'),{innerWidth,document:{querySelector:k=>elements[k]}});elements['#pay'].onclick();require('node:assert/strict').equal(elements.output.textContent,'Order placed')}})"
};
function proposal(){
 const blank=process.argv.includes('--blank');
 if(blank||process.argv.includes('--expenses')){
   return {version:1,questions:[],tasks:[{id:'checkout',goal:'Expense minimum',acceptance:['Include boundary'],dependsOn:[],readPaths:blank?[]:['api.cjs','ui.cjs'],checks:['checks/web.test.cjs'],edits:[
     {path:'api.cjs',after:'module.exports=(rows,min)=>rows.filter(row=>row.cents>=min);'},
     {path:'ui.cjs',after:"module.exports={title:'Expenses by minimum amount',minimum:true};"}
   ]}]};
 }
 const path=process.argv.includes('--vite')?'main.ts':'app.js';
 return {version:1,questions:[],tasks:[{id:'checkout',goal:'Repair checkout',acceptance:['Order placed'],dependsOn:[],readPaths:[path],checks:['app.test.cjs'],edits:[{path,after:fixed}]}]};
}
module.exports={files,goal,proposal,fixed};
