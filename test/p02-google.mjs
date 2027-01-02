import {readFileSync,writeFileSync,existsSync} from 'node:fs';
const state=process.argv[2];
if(process.argv.includes('models')){
 if(process.argv.includes('--stream-demo'))writeFileSync(state+'.models',String((existsSync(state+'.models')?Number(readFileSync(state+'.models','utf8')):0)+1));
 console.log(process.argv.includes('--browser-followup')||process.argv.includes('--stream-demo')?'gemini-4-hydrogen-medium\tGemini Hydrogen (Medium)':'gemini-fixture-low\tFixture Gemini (Low)\ngemini-fixture-high\tFixture Gemini (High)');
 process.exit(0);
}
if(process.argv.includes('--version')){console.log('1.6.3');process.exit(0);}
if(process.argv.includes('login')){console.log('Signed in as '+(process.argv.includes('--other')?'other':'fixture')+'@example.invalid (Google OAuth).');process.exit(0);}
for(const name of ['CODEX_HOME','OPENAI_API_KEY','GEMINI_API_KEY','GOOGLE_API_KEY'])if(process.env[name])throw Error('Unexpected credential environment');
let input='';for await(const chunk of process.stdin)input+=chunk;
const count=(existsSync(state)?Number(readFileSync(state,'utf8')):0)+1;writeFileSync(state,String(count));
console.log(JSON.stringify({event:'init',init:{permission_mode:'strict'}}));
if(process.argv.includes('--stream-demo')){
 if(process.argv[process.argv.indexOf('--model')+1]!=='gemini-4-hydrogen-medium')throw Error('Expected the qualified Hydrogen model');
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const step=(state,text_delta)=>console.log(JSON.stringify({event:'step_update',step_update:{step_type:'agent_response',step_index:1,state,text_delta}}));
 step('ACTIVE','First reply segment. ');
 await pause(250);
 step('ACTIVE','Second reply segment. ');
 await pause(650);
 step('DONE','STREAM_END');
 console.log(JSON.stringify({event:'result',result:{status:'SUCCESS',response:'First reply segment. Second reply segment. STREAM_END'}}));
}else if(process.argv.includes('--phase1')){
 const answer=input.includes('agent.protocol')?await (await import('./phase1-fixture.mjs')).peer(input,state+'.count'):{answer:'56 cents'};
 console.log(JSON.stringify({event:'result',result:{status:'SUCCESS',response:JSON.stringify(answer)}}));
}else if(process.argv.includes('--browser-followup')){
 const assert=(await import('node:assert/strict')).default;
 const context=JSON.parse(JSON.parse(input).message.content.split('\n').at(-1));
 assert.ok(process.argv.includes('gemini-4-hydrogen-medium'));
 assert.doesNotMatch(input,/LOCAL_ONLY_MARKER|node:vm/);
 assert.ok(context.sources.some(source=>source.path==='app.js'));
 let response='The offline to-do app keeps tasks on this device.';
 if(count===2)assert.equal(context.messages.length,3);
 if(count===3){
   const source=path=>context.sources.find(file=>file.path===path).text;
   assert.match(context.request,/dont introduce dark blue/);
   assert.equal(context.scope.writePaths.length,3);
   response={version:1,questions:[],finalReply:'Use **Theme** to switch palettes. Your choice stays on this device.',tasks:[{id:'theme',goal:'Add a dark mode toggle',acceptance:['Theme can be switched'],
     readPaths:['index.html','app.js','styles.css'],checks:['checks/rivytt-browser.test.mjs'],dependsOn:[],edits:[
       {path:'index.html',after:source('index.html').replace('<body>','<body><button id="theme-toggle" aria-label="Toggle dark mode">Theme</button>')},
       {path:'styles.css',after:source('styles.css')+'\n#theme-toggle{position:absolute;right:1rem;top:1rem}html[data-theme="dark"]{background:#121212;color:#f5f5f5}'},
       {path:'app.js',after:source('app.js')+'\n;document.documentElement.dataset.theme=localStorage.theme||"light";document.getElementById("theme-toggle").onclick=()=>{localStorage.theme=document.documentElement.dataset.theme=document.documentElement.dataset.theme==="dark"?"light":"dark"};'},
     ]}]};
 }else if(count===4){
   const html=context.sources.find(file=>file.path==='index.html').text;
   assert.match(html,/id="theme-toggle"/);
   assert.match(context.request,/Rename the Tasks heading/);
   response={version:1,questions:[],finalReply:'The page now says **My tasks**. Your saved tasks and theme choice still work the same way.',tasks:[{id:'heading',goal:'Rename the tasks heading',acceptance:['My tasks appears'],
     readPaths:['index.html'],checks:['checks/rivytt-browser.test.mjs'],dependsOn:[],edits:[
       {path:'index.html',after:html.replace('<h1>Tasks</h1>','<h1>My tasks</h1>')},
     ]}]};
 }
 console.log(JSON.stringify({event:'result',result:{status:'SUCCESS',response:typeof response==='string'?response:JSON.stringify(response)}}));
}else if(process.argv.includes('--phase2-todo')){
 const {tasks:[{edits}]}=(await import('./phase2-fixture.mjs')).proposal(input);
 const [html,css,js,readme]=edits.map(edit=>edit.after);
 const response={html,css,js,readme,finalReply:'Open the app to add a task. Your list stays on this device.'};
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
 const check=input.includes('private-preview')?'private-preview':'app.test.cjs';
 const task={id:'fix',goal:'Fix button',acceptance:['Button changes text'],dependsOn:[],readPaths:['app.js'],checks:[check],edits:[{path:'app.js',after:"document.querySelector('button').onclick=e=>e.target.textContent='Updated';"}]};
 console.log(JSON.stringify({event:'result',result:{status:'SUCCESS',response:JSON.stringify({version:1,questions:[],tasks:[task],finalReply:'The button now shows **Updated** when clicked.'})}}));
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

