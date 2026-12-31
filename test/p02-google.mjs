import {readFileSync,writeFileSync,existsSync} from 'node:fs';
const state=process.argv[2];
if(process.argv.includes('models')){console.log('gemini-fixture-low\tFixture Gemini (Low)\ngemini-fixture-high\tFixture Gemini (High)');process.exit(0);}
if(process.argv.includes('--version')){console.log('1.6.3');process.exit(0);}
if(process.argv.includes('login')){console.log('Signed in as '+(process.argv.includes('--other')?'other':'fixture')+'@example.invalid (Google OAuth).');process.exit(0);}
for(const name of ['CODEX_HOME','OPENAI_API_KEY','GEMINI_API_KEY','GOOGLE_API_KEY'])if(process.env[name])throw Error('Unexpected credential environment');
let input='';for await(const chunk of process.stdin)input+=chunk;
const count=(existsSync(state)?Number(readFileSync(state,'utf8')):0)+1;writeFileSync(state,String(count));
console.log(JSON.stringify({event:'init',init:{permission_mode:'strict'}}));
if(process.argv.includes('--phase1')){
 const answer=input.includes('agent.protocol')?await (await import('./phase1-fixture.mjs')).peer(input,state+'.count'):{answer:'56 cents'};
 console.log(JSON.stringify({event:'result',result:{status:'SUCCESS',response:JSON.stringify(answer)}}));
}else if(process.argv.includes('--phase2-todo')){
 const {tasks:[{edits}]}=(await import('./phase2-fixture.mjs')).proposal(input);
 const [html,css,js,readme]=edits.map(edit=>edit.after);
 const response={html,css,js,readme};
 console.log(JSON.stringify({event:'result',result:{status:'SUCCESS',response:JSON.stringify(response)}}));
}else if(process.argv.includes('--delivery')){
 if(!input.includes('personal expense tracker from scratch'))throw Error('Unexpected prompt');
 const response=readFileSync(process.argv[process.argv.indexOf('--delivery')+1],'utf8');
 console.log(JSON.stringify({event:'result',result:{status:'SUCCESS',response}}));
}else if(process.argv.includes('--chat-review')){
 setTimeout(()=>process.exit(0),1600);
}else if(process.argv.includes('--agent-demo')){
 const context=JSON.parse(JSON.parse(input).message.content.split('\n').at(-1));
 const schema=JSON.parse(readFileSync(process.argv[process.argv.indexOf('--json-schema')+1]));
 if(!schema.required.includes('action')||/node:assert|381|127/.test(JSON.stringify(context.sources)))throw Error('Invalid agent input');
 const response=context.agent.lookup?.paths.includes('discount.cjs')
   ? {...(await import('./t2-fixture.cjs')).default.proposal,action:'propose',argument:''}
   : {version:1,action:'search',argument:'discountCents',questions:[],tasks:[]};
 console.log(JSON.stringify({event:'result',result:{status:'SUCCESS',response:JSON.stringify(response)}}));
}else if(process.argv.includes('--visual')){
 if(!input.includes('index.html')||!input.includes('app.js')||input.includes('data:image')||input.includes('NO_SHARE'))throw Error('Invalid visual context');
 const task={id:'fix',goal:'Fix button',acceptance:['Button changes text'],dependsOn:[],readPaths:['app.js'],checks:['app.test.cjs'],edits:[{path:'app.js',after:"document.querySelector('button').onclick=e=>e.target.textContent='Updated';"}]};
 console.log(JSON.stringify({event:'result',result:{status:'SUCCESS',response:JSON.stringify({version:1,questions:[],tasks:[task]})}}));
}else if(process.argv.includes('--node')||process.argv.includes('--node-filter')){
 const filter=process.argv.includes('--node-filter');
 if(!input.includes('api.cjs')||!input.includes('ui.cjs')||input.includes('PRIVATE_CANARY'))throw Error('Unexpected scope');
 const task={id:'app',goal:'Track expenses',acceptance:['List matches expense limits'],dependsOn:[],checks:['checks/web.test.cjs'],
  readPaths:filter?['ui.cjs','api.cjs']:[],edits:[
   {path:'ui.cjs',after:"module.exports={title:'Travel expenses',minimum:"+filter+"};"},
   {path:'api.cjs',after:filter?'module.exports=(rows,min)=>rows.filter(row=>row.cents'+(count===1?'>':'>=')+'min);':'module.exports=rows=>rows;'}
  ]};
 console.log(JSON.stringify({event:'result',result:{status:'SUCCESS',response:JSON.stringify({version:1,questions:[],tasks:[task]})}}));
}else if(process.argv.includes('--lead')){
 const second=process.argv.includes('--other');
 const base=second?'contract':['currency','contract','api','ui','ui'][count-1];
 const expected=[base,...(['api','ui'].includes(base)?['contract']:[])];
 for(const name of ['currency','contract','api','ui'])if(input.includes(name+'.cjs')!==expected.includes(name))throw Error('Recipient isolation failed');
 if(second)process.exit(1);
 if(count>=3&&!input.includes('cents'))throw Error('Missing verified contract');
 const value={currency:"'USD'",contract:"'cents'",api:"price=>({[require('./contract.cjs')]:price*100})",ui:"row=>(row[require('./contract.cjs')]/"+(count===4?10:100)+").toFixed(2)"};
 const path=base+'.cjs';
 const task={id:base,goal:'Build '+base,acceptance:['Pricing contract'],dependsOn:[],readPaths:[path],checks:[base+'.test.cjs'],edits:[{path,after:'module.exports='+value[base]+';\n'}]};
 console.log(JSON.stringify({event:'result',result:{status:'SUCCESS',response:JSON.stringify({version:1,questions:[],tasks:[task]})}}));
}else if(process.argv.includes('--split')){
 const second=process.argv.includes('--other'),base=second?'parser':'label',path=base+'.cjs';
 if(input.includes(second?'label.cjs':'parser.cjs')||!input.includes(path))throw Error('Recipient isolation failed');
 const task={id:base,goal:'Edit '+base,acceptance:['Correct value'],dependsOn:[],readPaths:[path],checks:[base+'.test.cjs'],edits:[{path,after:'module.exports = '+(second?3:2)+';\n'}]};
 console.log(JSON.stringify({event:'result',result:{status:'SUCCESS',response:JSON.stringify({version:1,questions:[],tasks:[task]})}}));
}else if(process.argv.includes('--vite')||process.argv.includes('--http')){
 const kind=process.argv.includes('--vite')?'vite':'http';
 const after=kind==='http'?'module.exports=path=>({greeting:"hello"});':count===1?'document.title="broken"':`const input=document.createElement('input');input.id='task';const button=document.createElement('button');button.id='add';button.textContent='Add';const list=document.createElement('ul');list.id='tasks';document.body.append(input,button,list);const items:string[]=JSON.parse(localStorage.items||'[]');function render(){list.replaceChildren(...items.map(s=>{const li=document.createElement('li');li.textContent=s;const remove=document.createElement('button');remove.dataset.remove='';remove.textContent='Remove';remove.onclick=()=>{items.splice(items.indexOf(s),1);localStorage.items=JSON.stringify(items);render()};li.append(remove);return li}))}button.onclick=()=>{items.push(input.value);localStorage.items=JSON.stringify(items);render()};render();`;
 const task={id:'app',goal:'Build sample',acceptance:['Run successfully'],dependsOn:[],readPaths:[],checks:['checks/'+kind+'.test.mjs'],edits:[{path:kind==='vite'?'main.ts':'handler.cjs',after}]};
 console.log(JSON.stringify({event:'result',result:{status:'SUCCESS',response:JSON.stringify({version:1,questions:[],tasks:[task]})}}));
}else if(process.argv.includes('--date')){
 const after=count===1?'module.exports = year => year % 4 === 0;\n':'module.exports = year => year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);\n';
 const task={id:'date',goal:'Fix leap year validation',acceptance:['Century boundary'],dependsOn:[],readPaths:['date.cjs'],checks:['date.test.cjs'],edits:[{path:'date.cjs',after}]};
 console.log(JSON.stringify({event:'result',result:{status:'SUCCESS',response:JSON.stringify({version:1,questions:[],tasks:[task]})}}));
}else setTimeout(()=>console.log(JSON.stringify({event:'result',result:{status:'SUCCESS',response:process.argv.includes('--json-schema')?JSON.stringify({answer:'Google fixture answer.'}):'Google fixture answer.'}})),count===2?10000:700);

