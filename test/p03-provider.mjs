// Offline provider peer that records exactly what generation receives.
import {writeFileSync,appendFileSync,readFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
if(process.argv.includes('--version')){console.log('codex-cli 0.0.0');process.exit(0);}
const capture=process.argv[2];appendFileSync(capture+'.calls','call\n');
if(process.argv.includes('login'))console.log('Logged in using ChatGPT');
else if(process.argv.includes('app-server'))createInterface({input:process.stdin}).on('line',line=>{const message=JSON.parse(line);if(message.id===0)console.log(JSON.stringify({id:0,result:{}}));if(message.id===1)console.log(JSON.stringify({id:1,result:{account:{type:'chatgpt',email:process.argv.includes('--second')?'second@example.invalid':'fixture@example.invalid',planType:'plus'}}}));});
else{
 let input='';for await(const chunk of process.stdin)input+=chunk;
 writeFileSync(capture,input);
 if(process.argv.includes('--phase2-failure'))process.exit(1);
 if(process.argv.includes('--phase2-stop'))await new Promise(resolve=>setTimeout(resolve,30000));
 const delay=process.argv.includes('--hold-revocation')&&input.includes('Hold while revoking')?10000:0;
 const language=['python','go'].find(name=>process.argv.includes('--'+name));
 const graph=process.argv.includes('--graph');
 const path=input.includes('main.ts')?'main.ts':'app.js';
 const response=process.argv.includes('--inventory-app')?await (await import('./inventory-contract.mjs')).proposal(input):process.argv.includes('--inventory')?await (await import('./phase3-fixture.mjs')).proposal(input):process.argv.includes('--phase2-repair')?
   {...(process.argv.includes('--subset')?(await import('./phase2-subset.mjs')).proposal:language?(await import('./t2b-fixture.cjs')).default(language,false).proposal:(await import('./phase2-dirty.mjs')).proposal),action:'propose',argument:''}:
   process.argv.includes('--phase2')?(await import('./phase2-fixture.mjs')).proposal(input):process.argv.includes('--phase1')?
   (input.includes('"agent":{"protocol":')?await (await import('./phase1-fixture.mjs')).peer(input,capture+'.count'):{answer:'56 cents'}):
   process.argv.includes('--stack-repair')?{version:1,questions:[],tasks:[{id:'repair',goal:'Restore expense submission',acceptance:['Save on both widths'],
   readPaths:['src/Expenses.jsx'],checks:['private-preview'],dependsOn:[],edits:[{path:'src/Expenses.jsx',after:(await import('../desktop/stack-profile.mjs')).stackSeeds['src/Expenses.jsx']}]}]}:
   process.argv.includes('--t13')?{answer:'Fixture workspace note. <img src="https://example.invalid/test.png">'}:process.argv.includes('--t11')?await (await import('./t11-fixture.cjs')).default.generate(input,capture,process.argv):process.argv.includes('--browser')?(await import('./t5-fixture.cjs')).default.proposal():process.argv.includes('--private')&&input.includes('Edited')?
   {version:1,questions:[],tasks:[{id:'change',goal:'Update label',acceptance:['Show Worker'],readPaths:[path],checks:['private-preview'],dependsOn:[],edits:[{path,after:"document.querySelector('#app').textContent = 'Worker';"}]}]}:graph?(await import('./t3-fixture.cjs')).default.proposal(input,capture):language?(await import('./t2b-fixture.cjs')).default(language,language==='python').proposal:process.argv.includes('--t2-demo')?(await import('./t2-fixture.cjs')).default.proposal:process.argv.includes('--auto-demo')?(input.includes('counter website')?(await import('./bootstrap-fixture.mjs')).starterProposal:{answer:'Read-only fixture answer.'}):process.argv.includes('--u2')?{answer:'Checkout computes cents in [S1](rivytt-source:S1). The UI formats them in [S2](rivytt-source:S2).'}:{answer:'Validation is in [S1](rivytt-source:S1).'};
 if(process.argv.includes('--phase2')&&response.tasks?.length)response.finalReply='Open the local app to try the finished controls.';
 if((language||process.argv.includes('--t2-demo'))&&input.includes('"agent":{"protocol":')){
   Object.assign(response,{action:'propose',argument:''});
   const demo=process.argv.find(v=>v.startsWith('--u1-'))?.slice(5);
   if(demo){
     const packet=JSON.parse(input.split('\n').at(-1));
     const schema=JSON.parse(readFileSync(process.argv[process.argv.indexOf('--output-schema')+1]));
     if(!schema.required.includes('action')||/LOCAL_ONLY|unrelated\.txt|node:assert|# fail|381/.test(input))throw Error('Unexpected agent packet');
     appendFileSync(capture+'.turns',JSON.stringify(packet.sources.map(s=>s.path))+'\n');
     if(demo==='stop')await new Promise(resolve=>setTimeout(resolve,30000));
     if(demo==='denied')Object.assign(response,{action:'read',argument:'unrelated.txt',tasks:[]});
     if(demo==='clarify')Object.assign(response,{action:'clarify',questions:['Which discount policy applies?'],tasks:[]});
     if(demo==='lookup'&&packet.agent.deferred.length)
       Object.assign(response,{action:'read',argument:packet.agent.deferred[0],tasks:[]});
     if(demo==='retry'&&!packet.repair.previous)response.tasks[0].edits[1].after='module.exports = (total, amount) => total - amount;\n';
   }
   if(process.argv.includes('--lookup')&&!input.includes('"lookup":{"action":"search"')){
     Object.assign(response,{action:'search',argument:'discountCents',tasks:[]});
   }
 }
 if(graph){
   await new Promise(resolve=>setTimeout(resolve,1000));
   appendFileSync(capture+'.events',JSON.stringify({end:Date.now()})+'\n');
   if(!response)process.exit(1);
 }
 setTimeout(()=>{for(const value of [{type:'thread.started'},{type:'turn.started'},{type:'item.completed',item:{id:'answer',type:'agent_message',text:JSON.stringify(response)}},{type:'turn.completed'}])console.log(JSON.stringify(value));},delay);
}
