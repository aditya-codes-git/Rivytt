// Deterministic JSON-RPC conformance peer. Never loads real credentials or contacts a provider.
import {createInterface} from 'node:readline';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
const mode=process.argv[2]||'ok';
const solDefault=process.argv.includes('--expect-sol-default');
const fixtureModel=solDefault?'gpt-6.2-sol':'fixture-model';
if(process.argv.includes('--version')){console.log('codex-cli '+(mode==='old'?'0.1.0':'0.167.0'));process.exit(0);}
if(process.env.OPENAI_API_KEY||process.env.GEMINI_API_KEY)throw Error('Unexpected API key');
if(mode==='hold-second')writeFileSync(join(process.env.CODEX_HOME,'fixture-pid.json'),JSON.stringify({pid:process.pid}));
let reads=0,threads=0,turns=0;
const send=value=>console.log(JSON.stringify(value));
const response=(id,result)=>send({id,result});
const input=createInterface({input:process.stdin});
input.on('line',line=>{
 const m=JSON.parse(line),p=m.params||{};
 if(m.method==='initialize'){response(m.id,{});send({method:'account/updated',params:{authMode:'chatgpt',planType:'plus'}});}
 if(m.method==='account/read'){reads++;const value={account:mode==='expired'?null:{type:'chatgpt',email:(mode==='wrong'||mode==='changed'&&reads>=3)?'wrong@example.invalid':'fixture@example.invalid'}};if((mode==='slow-auth'||process.argv.includes('--slow-auth'))&&reads>1)setTimeout(()=>response(m.id,value),500);else response(m.id,value);}
 if(m.method==='model/list')setTimeout(()=>response(m.id,{data:[{id:fixtureModel,model:fixtureModel,displayName:solDefault?'GPT-6.2 Sol':'Fixture model',isDefault:true,supportedReasoningEfforts:(solDefault?['low','medium','high']:['low','high']).map(reasoningEffort=>({reasoningEffort}))}],nextCursor:null}),process.argv.includes('--slow-catalog')?500:0);
 if(m.method==='thread/start'){
  if((solDefault||process.argv.includes('--expect-model'))&&p.model!==fixtureModel)throw Error('Selected model did not reach the worker');
  response(m.id,{thread:{id:'thread-'+(++threads)},model:fixtureModel,approvalPolicy:'never',sandbox:{type:mode==='bad-policy'?'dangerFullAccess':'readOnly',networkAccess:mode==='network-policy'}});
 }
 if(m.method==='turn/start'){
  if(solDefault&&p.effort!=='medium')throw Error('Default effort did not reach the worker');
  if(mode==='slow-auth')throw Error('Turn dispatched despite cancellation');
  const id='turn-'+(++turns),threadId=p.threadId;
  response(m.id,{turn:{id,status:'inProgress'}});send({method:'turn/started',params:{threadId,turn:{id,status:'inProgress'}}});
  if(mode==='disconnect'){process.exit(0);return;}
  if(mode==='malformed'){console.log('[]');return;}
  if(mode==='flood'){process.stdout.write('x'.repeat(70000));return;}
  if(mode==='tool'){send({method:'item/started',params:{threadId,turnId:id,item:{id:'command',type:'commandExecution'}}});return;}
  if(mode==='request'){send({id:999,method:'item/commandExecution/requestApproval',params:{threadId,turnId:id}});return;}
  send({method:'item/agentMessage/delta',params:{threadId:'stale-thread',turnId:id,itemId:'answer',delta:'MUST NOT APPEAR'}});
  send({method:'item/agentMessage/delta',params:{threadId,turnId:'stale-turn',itemId:'answer',delta:'MUST NOT APPEAR'}});
  send({method:'item/started',params:{threadId,turnId:id,item:{id:'answer',type:'agentMessage'}}});
  const code=process.argv.includes('--code-demo')?'\n\n```javascript\nconst leap = year => year % 4 === 0;\n```':'';
  const text=JSON.stringify({answer:turns===1?'First answer with **formatting**.'+code:'Second related answer.',...(mode==='invalid-answer'?{extra:'forged'}:{})});
  const parts=[text.slice(0,19),text.slice(19,29),text.slice(29)];
  parts.forEach((delta,index)=>setTimeout(()=>send({method:'item/agentMessage/delta',params:{threadId,turnId:id,itemId:'answer',delta}}),20+index*60));
  setTimeout(()=>{send({method:'item/completed',params:{threadId,turnId:id,item:{id:'answer',type:'agentMessage',text}}});send({method:'turn/completed',params:{threadId,turn:{id,status:'completed'}}});},mode==='hold'||mode==='hold-second'&&turns>1?10000:700);
 }
 if(m.method==='turn/interrupt'){response(m.id,{});send({method:'turn/completed',params:{threadId:p.threadId,turn:{id:p.turnId,status:'interrupted'}}});}
});
