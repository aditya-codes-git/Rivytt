import test from 'node:test';
import assert from 'node:assert/strict';
import steps from '../desktop/agent-steps.cjs';
import {runAgent} from '../desktop/agent-runtime.mjs';

const lookup=(action,argument)=>({action,argument,version:1,questions:[],tasks:[]});
const fix={...lookup('propose',''),tasks:[{edits:[{path:'quota.js',after:'export default 4;'}]}]};
const context={
  base:'first',scope:{readPaths:['limits.js','quota.js'],writePaths:['quota.js'],checks:['quota.test.js']},
  sources:[{path:'limits.js',text:' '.repeat(8180)},{path:'quota.js',text:'export default 3;'}],
};
function setup(actions,override={}){
  const calls=[],log=[],controller=new AbortController();
  const execute=()=>runAgent({
    context,signal:controller.signal,tool:steps.tools(async step=>{log.push(step);},controller.signal),
    guard(){},progress(){},ask:async request=>{calls.push(request);return actions.shift();},
    evaluate:async proposal=>({done:true,value:proposal}),...override,
  });
  return {calls,log,controller,execute};
}

for(const [action,arg] of [['read','quota.js'],['search','default 3']]){
  test(action+' reveals deferred source only after reservation, receipts omit payloads',async()=>{
    const {calls,log,execute}=setup([lookup(action,arg),fix]);
    assert.equal((await execute()).tasks.length,1);
    assert.equal(calls[0].sources.length,1);
    assert.deepEqual(calls[1].agent.lookup.paths,['quota.js']);
    assert.equal(calls[1].sources[1].text,'export default 3;');
    assert.deepEqual(log.map(s=>s.kind),['provider','provider',action,action,'provider','provider']);
    assert.doesNotMatch(JSON.stringify(log),/quota\.js|default [34]/);
  });
}
test('no unauthorized reads, unseen edits, native actions or mixed requests',async()=>{
  for(const action of [lookup('read','../quota.js'),lookup('read','.env'),lookup('read','quota.test.js'),
    lookup('exec','anything'),lookup('search',''),{...fix,action:'read'},fix,{...fix,command:'anything'}]){
    const {log,execute}=setup([action]);
    await assert.rejects(execute(),/Invalid agent|requires/);
    assert.ok(log.every(r=>r.kind==='provider'));
  }
});
test('repeated searches stop and the last turn cannot trigger a fourth call',async()=>{
  const search=word=>lookup('search',word);
  await assert.rejects(setup([search('a'),search('a')]).execute(),/Repeated/);
  const {calls,execute}=setup([search('alpha'),search('beta'),search('gamma'),fix]);
  await assert.rejects(execute(),/No calls left/);
  assert.equal(calls.length,3);
});
test('Stop and timeout discard late answers before any follow-up',async()=>{
  for(const name of ['AbortError','TimeoutError']){
    const job=setup([],{ask:async()=>{job.controller.abort(new DOMException('Stopped',name));return lookup('read','quota.js');}});
    await assert.rejects(job.execute(),{name});
    assert.equal(job.log.length,1);
  }
});
test('recheck scope after reservation and fail closed if Core cannot reserve',async()=>{
  for(const fail of [true,false]){
    let stale=false;
    const job=setup([fix],{
      guard(){if(stale)throw Error('stale');},
      tool:steps.tools(async()=>{if(fail)throw Error('reservation');stale=true;},new AbortController().signal),
    });
    await assert.rejects(job.execute(),/stale|reservation/);
    assert.equal(job.calls.length,0);
  }
});
test('feedback is bounded to counts and prior edits, clarification returns no tasks',async()=>{
  const {calls,execute}=setup([lookup('read','quota.js'),fix,{...lookup('clarify',''),questions:['Which tier?']}],{
    evaluate:async p=>p.questions.length?{done:true,value:p}:{done:false,feedback:{observation:{tests:2,failed:1},previous:p.tasks[0].edits}},
  });
  assert.deepEqual((await execute()).tasks,[]);
  assert.equal(calls[2].repair.observation.failed,1);
  assert.equal(calls[2].repair.previous[0].path,'quota.js');
});
