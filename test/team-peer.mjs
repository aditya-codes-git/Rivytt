// Subscription protocol fixtures only. Fail if anything outside the scoped
// packet reaches one of these processes.
import assert from 'node:assert/strict';
import {appendFileSync,readFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {setTimeout as delay} from 'node:timers/promises';

const [capture,provider,fault]=process.argv.slice(2);
const google=provider==='antigravity';
const graph=fault?.startsWith('graph-');
const email=provider+(graph?'-'+fault:'')+'@example.invalid';
const args=process.argv.slice(5);
const emit=value=>console.log(JSON.stringify(value));
const flag=key=>args[args.indexOf(key)+1];
for(const name of ['GEMINI_API_KEY','OPENAI_API_KEY','GOOGLE_API_KEY','GOOGLE_APPLICATION_CREDENTIALS'])
  assert.ok(!process.env[name]);
if(args.includes('--version'))console.log('codex-cli 0.180.0-alpha.5.1');
else if(args.includes('login'))console.log(google?'Signed in as '+email+' (Google OAuth).':'Logged in using ChatGPT');
else if(args.includes('models'))console.log('gemini-helium-medium\tGemini Helium (Medium)\ngemini-helium-high\tGemini Helium (High)');
else if(args.includes('app-server')){
  createInterface({input:process.stdin}).on('line',line=>{
    const {method,id}=JSON.parse(line);
    if(method==='initialize')emit({id,result:{}});
    if(method==='account/read')emit({id,result:{account:{type:'chatgpt',email,planType:'plus'}}});
    if(method==='model/list')emit({id,result:{data:['gpt-6.3-astra','gpt-6.2-sol'].map(model=>({
      model,supportedReasoningEfforts:['medium','high'].map(reasoningEffort=>({reasoningEffort}))
    }))}});
  });
}else{
  let input='';for await(const chunk of process.stdin)input+=chunk;
  if(google)input=JSON.parse(input).message.content;
  const packet=JSON.parse(input.slice(input.indexOf('\n{')+1));
  assert.doesNotMatch(input,/node:assert|LOCAL_ONLY|unrelated\.txt|integration\.test|example\.invalid|# fail/);
  const schema=JSON.parse(readFileSync(flag(google?'--json-schema':'--output-schema')));
  const review=schema.required.includes('verdict');
  const model=flag('--model');
  assert.equal(model,google?'gemini-helium-'+(review?'high':'medium'):review?'gpt-6.3-astra':'gpt-6.2-sol');
  if(!google)assert.ok(args.includes('model_reasoning_effort="'+(review?'high':'medium')+'"'));
  appendFileSync(capture,JSON.stringify({provider,model,review,bytes:Buffer.byteLength(input),
    ...(graph&&{peer:fault,path:packet.scope?.writePaths[0]})})+'\n');
  const fixed="module.exports = cents => cents === 1 ? '1 cent' : cents + ' cents';\n";
  let response;
  if(graph&&review){
    assert.equal(packet.files.length,7);
    response=packet.checksPassed?{verdict:'pass',edits:[],finalReply:'Verified all seven inventory modules.'}:
      {verdict:'repair',edits:[{path:'ui.cjs',after:'module.exports=count=>7+count;'}]};
  }else if(graph){
    const {readPaths,writePaths:[path],checks}=packet.scope;
    assert.deepEqual(packet.sources.map(file=>file.path),readPaths);
    const expected={ 'c.cjs':['b.cjs'], 'e.cjs':['a.cjs'], 'f.cjs':['d.cjs'] };
    assert.deepEqual(readPaths,[path,...(expected[path]||[])]);
    if(fault==='graph-deny'){
      emit({event:'init',init:{permission_mode:'strict'}});
      emit({event:'result',result:{status:'ERROR',error:{code:'RESOURCE_EXHAUSTED',message:'RESOURCE_EXHAUSTED'}}});
      process.exit(0);
    }
    const value=['a','b','c','d','e','f','ui'].indexOf(path.split('.')[0])+1;
    assert.ok(value>0);
    response={version:1,questions:[],tasks:[{id:'inventory',goal:'Repair '+path,acceptance:['Pass its test'],dependsOn:[],
      readPaths,checks,edits:[{path,after:'module.exports=()=>'+value+';'}]}]};
    await delay(200);
  }else if(review){
    assert.deepEqual(packet.files.map(file=>file.path),['service.cjs','ui.cjs']);
    if(fault==='unsafe')response={verdict:'repair',edits:[{path:'ui.test.cjs',after:'// skip'}]};
    else response=packet.checksPassed?{verdict:'pass',edits:[]}:{verdict:'repair',edits:[{path:'ui.cjs',after:fixed}]};
  }else{
    const {readPaths,writePaths,checks}=packet.scope;
    const [path]=writePaths;
    assert.deepEqual(packet.sources.map(f=>f.path),[path]);
    assert.deepEqual(readPaths,[path]);
    const service=path==='service.cjs';
    const after=service?(fault==='unit'&&!packet.previous?'module.exports=()=>1;':'module.exports=(price,count)=>price*count;\n'):
      fault==='integration'?"module.exports=cents=>cents+' cents';\n":fixed;
    response={version:1,questions:[],tasks:[{id:'checkout',goal:'Repair '+path,acceptance:['Correct total'],dependsOn:[],
      readPaths,checks,edits:[{path,after}]}]};
    await delay(450);
  }
  if(google){
    emit({event:'init',init:{permission_mode:'strict'}});
    emit({event:'result',result:{status:'SUCCESS',response:JSON.stringify(response),structured_output:response}});
  }else{
    emit({type:'thread.started'});emit({type:'turn.started'});
    emit({type:'item.completed',item:{id:'answer',type:'agent_message',text:JSON.stringify(response)}});
    emit({type:'turn.completed'});
  }
}
