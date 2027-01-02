import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, unlinkSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import { parseGoogleModels, generateGoogle, readGoogleAccount, AntigravityEvents, googleEnvironment } from '../src/antigravity.ts';
import { parsePolicy, parseTask } from '../src/contract.ts';
import { parsePlan } from '../src/scheduler/plan.ts';
import { runAttempt } from '../src/attempt.ts';
import { Journal } from '../src/scheduler/journal.ts';
import { writeArtifact } from '../src/scheduler/artifacts.ts';

const email='google-fixture@example.invalid',account=createHash('sha256').update(email).digest('hex');
test('Antigravity emits only bounded discussion previews and validates the final response separately',()=>{
  const previews=[],stream=new AntigravityEvents(text=>previews.push(text));
  const send=(event,payload)=>stream.push(Buffer.from(JSON.stringify({event,[event]:payload})+'\n'));
  send('init',{permission_mode:'strict'});
  send('step_update',{step_type:'agent_response',step_index:1,state:'DONE',text_delta:'Completed without streaming.'});
  assert.deepEqual(previews,[]);
  send('step_update',{step_type:'agent_response',step_index:2,state:'ACTIVE',text_delta:'Reply café 😀 '});
  send('step_update',{step_type:'agent_response',step_index:2,state:'ACTIVE',text_delta:'second '});
  assert.deepEqual(previews,['Reply café 😀 ','Reply café 😀 second ']);
  send('step_update',{step_type:'agent_response',step_index:2,state:'DONE',text_delta:'done.'});
  send('step_update',{step_type:'agent_response',step_index:2,state:'DONE',text_delta:'duplicate '});
  assert.equal(previews.length,2);
  send('result',{status:'SUCCESS',response:'Verified final reply.'});
  assert.deepEqual(stream.finish(true),{answer:'Verified final reply.'});
  const unsafe=[];
  const restricted=new AntigravityEvents(text=>unsafe.push(text));
  const line=(event,value)=>Buffer.from(JSON.stringify({event,[event]:value})+'\n');
  restricted.push(line('init',{permission_mode:'strict'}));
  restricted.push(line('step_update',{step_type:'agent_response',state:'ACTIVE',step_index:1,text_delta:'Reply sk-test'}));
  restricted.push(line('step_update',{step_type:'agent_response',state:'ACTIVE',step_index:1,text_delta:'0123456789abcdef0123456789 '}));
  assert.deepEqual(unsafe,['Reply ']);
  assert.throws(()=>restricted.push(line('step_update',{step_type:'tool',tool_name:'run_command'})),/forbidden/);
});
function fixture(){
  const root=mkdtempSync(resolve('.desktop/antigravity-contract-')),entry=join(root,'agy.mjs'),mode=join(root,'mode.json'),marker=join(root,'generation.json');
  writeFileSync(mode,'{}');
  writeFileSync(entry,`import fs from 'node:fs';import path from 'node:path';
const mode=JSON.parse(fs.readFileSync(${JSON.stringify(mode)},'utf8'));
for(const name of ['GEMINI_API_KEY','OPENAI_API_KEY','GOOGLE_API_KEY','GOOGLE_APPLICATION_CREDENTIALS','AGY_ADC_AUTH','CODEX_HOME'])if(process.env[name])throw new Error('Forbidden environment '+name);
if(process.argv.includes('login')){const other=mode.after&&fs.existsSync(${JSON.stringify(marker)});console.log('Signed in as '+(other?'other@example.invalid':'${email}')+' ('+(mode.api?'Gemini API key':'Google OAuth')+').');process.exit(0);}
if(process.argv.includes('models')){console.log('gemini-fixture-low\\tFixture (Low)\\ngemini-fixture-high\\tFixture (High)');process.exit(0);}
fs.writeFileSync(${JSON.stringify(marker)}+'.args',JSON.stringify(process.argv));
const settings=JSON.parse(fs.readFileSync(process.argv[process.argv.indexOf('--settings')+1],'utf8'));
if(settings.modelProvider!==''||settings.toolPermission!=='strict'||!settings.permissions.deny.includes('command(*)')||!settings.permissions.deny.includes('read_file(*)'))throw new Error('Missing restrictions');
if(process.env.HOME!==process.env.USERPROFILE||path.dirname(process.cwd())!==process.env.HOME)throw new Error('Workspace/config not isolated');
if(!process.argv.includes('--no-server')||!process.argv.includes('--disable-slash-commands'))throw new Error('Missing isolation flags');
let data='';process.stdin.on('data',bytes=>data+=bytes);process.stdin.on('end',()=>{fs.writeFileSync(${JSON.stringify(marker)},data);const schema=JSON.parse(fs.readFileSync(process.argv[process.argv.indexOf('--json-schema')+1],'utf8'));
const value=schema.properties.value?{version:1,value:'WORKER_OK'}:{answer:'GOOGLE_OK'};
console.log(JSON.stringify({event:'init',init:{permission_mode:'strict'}}));
if(mode.tool)console.log(JSON.stringify({event:'step_update',step_update:{step_type:'tool',tool_name:'run_command'}}));
if(mode.malformed){console.log('not json');return;}
console.log(JSON.stringify({event:'step_update',step_update:{step_type:'finish'}}));
console.log(JSON.stringify({event:'result',result:{status:mode.quota?'ERROR':'SUCCESS',error:mode.quota?'quota exhausted':undefined,response:JSON.stringify(value)+'\\n'+JSON.stringify(value),structured_output:value}}));});`);
  return {root,entry,mode,marker,launcher:{executable:process.execPath,args:[entry]}};
}
test('Google OAuth provider pins identity, isolates settings, strips API keys and rejects protocol/tool/auth failures',async()=>{
  const f=fixture(),schema={type:'object',properties:{answer:{type:'string'}},required:['answer'],additionalProperties:false};
  const values={GEMINI_API_KEY:'synthetic-test',OPENAI_API_KEY:'synthetic-test',AGY_ADC_AUTH:'true',CODEX_HOME:'synthetic-unused'};
  const old=Object.fromEntries(Object.keys(values).map(key=>[key,process.env[key]]));Object.assign(process.env,values);
  try{
    assert.equal((await readGoogleAccount({launcher:f.launcher})).account,account);
    assert.deepEqual((await generateGoogle({request:'Return a reply'},schema,account,{launcher:f.launcher})).value,{answer:'GOOGLE_OK'});
    assert.ok(readFileSync(f.marker,'utf8').includes('"event":"user"'));
    unlinkSync(f.marker);writeFileSync(f.mode,JSON.stringify({after:true}));await assert.rejects(generateGoogle({},schema,account,{launcher:f.launcher}),/account changed during/);
    writeFileSync(f.mode,JSON.stringify({api:true}));await assert.rejects(generateGoogle({},schema,account,{launcher:f.launcher}),/Google OAuth/);
    writeFileSync(f.mode,JSON.stringify({quota:true}));await assert.rejects(generateGoogle({},schema,account,{launcher:f.launcher}),error=>error.kind==='blocked_capacity');
    writeFileSync(f.mode,JSON.stringify({tool:true}));await assert.rejects(generateGoogle({},schema,account,{launcher:f.launcher}),/stopped|Invalid/);
  }finally{for(const key of Object.keys(values))if(old[key]===undefined)delete process.env[key];else process.env[key]=old[key];}
  const stream=new AntigravityEvents();assert.throws(()=>stream.push(Buffer.from('{"event":"init","init":{"permission_mode":"always-proceed"}}\n')),/strict/);
  const capacity=new AntigravityEvents();capacity.push(Buffer.from('{"event":"result","result":{"status":"ERROR","error":"quota exhausted"}}\n'));assert.throws(()=>capacity.finish(),error=>error.kind==='blocked_capacity');
  const unicode=new AntigravityEvents();for(const byte of Buffer.from('{"event":"init","init":{"permission_mode":"strict"}}\n{"event":"result","result":{"status":"SUCCESS","response":"{\\"answer\\":\\"हाय 😀\\"}"}}\n'))unicode.push(Buffer.from([byte]));assert.deepEqual(unicode.finish(),{answer:'हाय 😀'});
  const wrapped=new AntigravityEvents(),initial={answer:'Plain reply'},outer={answer:JSON.stringify(initial)};
  wrapped.push(Buffer.from(JSON.stringify({event:'init',init:{permission_mode:'strict'}})+'\n'+JSON.stringify({event:'result',result:{status:'SUCCESS',response:JSON.stringify(initial)+'\n'+JSON.stringify(outer),structured_output:outer}})+'\n'));assert.deepEqual(wrapped.finish(),initial);
  const intentional=new AntigravityEvents(),literal={answer:'{"answer":"User-requested JSON"}'};
  intentional.push(Buffer.from(JSON.stringify({event:'init',init:{permission_mode:'strict'}})+'\n'+JSON.stringify({event:'result',result:{status:'SUCCESS',response:JSON.stringify(literal),structured_output:literal}})+'\n'));assert.deepEqual(intentional.finish(),literal);
  const duplicate=new AntigravityEvents();duplicate.push(Buffer.from('{"event":"init","init":{"permission_mode":"strict"}}\n{"event":"result","result":{"status":"SUCCESS","response":"{}"}}\n'));
  assert.throws(()=>duplicate.push(Buffer.from('{"event":"result","result":{}}\n')),/after/);
  assert.equal(googleEnvironment(f.root).GEMINI_API_KEY,undefined);
  const cancelled=new AbortController();cancelled.abort();await assert.rejects(generateGoogle({},schema,account,{launcher:f.launcher,signal:cancelled.signal}),error=>error.kind==='cancelled');
  await assert.rejects(generateGoogle({},schema,account,{launcher:f.launcher,timeoutMs:0}),error=>error.kind==='timed_out');
});

test('Antigravity reasoning works with no Codex policy, records account evidence and cannot dispatch in local-only runs',async()=>{
  const f=fixture(),raw={version:1,workspace:f.root,commands:{},checks:{result:{command:{executable:'node',args:['-e','if(JSON.parse(process.env.RIVYTT_WORKER_RESULT).value!=="WORKER_OK")process.exit(1)']},verifyResult:true}},
    antigravity:{nodeEntry:f.entry,account},maxTimeoutMs:30000,maxOutputBytes:262144};
  const policy=parsePolicy(raw,join(f.root,'policy.json'));
  const input={version:1,id:'google',goal:'Return WORKER_OK',readPaths:[],writePaths:[],requiredCapabilities:['reasoning','provider-read-only'],timeoutMs:20000,checks:['result'],input:{adapter:'route',workload:'reasoning',expectedValue:'WORKER_OK'}};
  const task=parseTask(input,policy);assert.equal(task.input.adapter,'antigravity');assert.equal(policy.codex,undefined);
  const report=await runAttempt(task,policy,new AbortController().signal);assert.equal(report.status,'passed');assert.equal(report.worker.authentication.account,account);assert.equal(report.worker.authentication.after,true);
  const plan=parsePlan({version:1,maxParallel:2,leaseMs:60000,retryBaseMs:50,tasks:[{task:input,dependsOn:[],resources:[],maxRetries:0}]},policy);
  assert.ok(plan.tasks[0].resources.some(value=>value.startsWith('google-')));
  const db=join(f.root,'journal.sqlite'),journal=new Journal(db);
  try{
    const id=journal.submit(plan,{...raw,localOnly:true},join(f.root,'policy.json'),f.root);assert.equal(journal.claim(id,['antigravity']),undefined);
    const first=journal.submit(plan,raw,join(f.root,'policy.json'),f.root),second=journal.submit(plan,raw,join(f.root,'policy.json'),f.root);
    assert.ok(journal.claim(first,['antigravity']));assert.equal(journal.claim(second,['antigravity']),undefined);
  }finally{journal.close();}
  await assert.rejects(runAttempt(task,{...policy,localOnly:true},new AbortController().signal),/Local-only/);
  assert.throws(()=>parseTask({...input,input:{adapter:'route',workload:'reasoning',provider:'antigravity',profile:'codex-account',expectedValue:'WORKER_OK'}},policy),/Codex profiles/);
  const bad={...report,worker:{...report.worker,authentication:{...report.worker.authentication,after:false}}};
  assert.throws(()=>writeArtifact(join(f.root,'artifact'),{id:bad.attemptId,fence:1},task,bad),/verification evidence/);
});

test('long Google discussion stays intact and oversized or unsafe replies fail explicitly',()=>{
  function finish(response){
    const events=new AntigravityEvents();
    for(const frame of [{event:'init',init:{permission_mode:'strict'}},{event:'result',result:{status:'SUCCESS',response}}])
      events.push(Buffer.from(JSON.stringify(frame)+'\n'));
    return events.finish(true);
  }
  const text='a'.repeat(59050);
  assert.equal(finish(text).answer,text);
  assert.throws(()=>finish('€'.repeat(22000)),/64 KiB/);
  assert.throws(()=>finish(text+'\0'),/unsafe/);
});

test('Google parser accepts one JSON document and rejects ambiguity or missing completion',()=>{
  function stream(text){
    const events=new AntigravityEvents();
    events.push(Buffer.from(JSON.stringify({event:'init',init:{permission_mode:'strict'}})+'\n'));
    if(text)events.push(Buffer.from(JSON.stringify({event:'result',result:{status:'SUCCESS',response:text}})+'\n'));
    return events;
  }
  const fence=String.fromCharCode(96).repeat(3);
  assert.deepEqual(stream(fence+'json\n{"version":1}\n'+fence).finish(),{version:1});
  assert.throws(()=>stream('{} {}').finish(),/invalid JSON/);
  assert.throws(()=>stream('partial').finish(),/invalid JSON/);
  assert.throws(()=>stream().finish(),/before sending a final response/);
});

test('Antigravity catalog groups only reported effort variants',()=>{
 const models=parseGoogleModels('Fetching available models...\ngemini-helium-high\tGemini Helium (High)\ngemini-helium-low\tGemini Helium (Low)\nunknown text');
 assert.equal(models.length,1);assert.equal(models[0].id,'gemini-helium');
 assert.deepEqual(models[0].efforts,['high','low']);assert.equal(models[0].variants.low,'gemini-helium-low');
 assert.deepEqual(parseGoogleModels('--unsafe\tInvalid'),[]);
});

test('selected Antigravity model and effort reach the CLI and invalid choices never generate',async()=>{
 const f=fixture(),schema={type:'object',properties:{answer:{type:'string'}},required:['answer'],additionalProperties:false};
 await generateGoogle({},schema,account,{launcher:f.launcher,model:'gemini-fixture',effort:'low'});
 const args=JSON.parse(readFileSync(f.marker+'.args','utf8'));
 assert.equal(args[args.indexOf('--model')+1],'gemini-fixture-low');
 unlinkSync(f.marker);
 await assert.rejects(generateGoogle({},schema,account,{launcher:f.launcher,model:'gemini-fixture',effort:'xhigh'}),/available/);
 assert.equal(existsSync(f.marker),false);
});
