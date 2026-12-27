import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {ledger} from '../desktop/core.mjs';
import {discoverAgent,validateExecutionContext} from '../desktop/project.mjs';
import {counted,diagnose,runCandidate} from '../desktop/isolated-check.mjs';
import steps from '../desktop/agent-steps.cjs';
import fixture from './t2-fixture.cjs';

const temp=()=>mkdtempSync(resolve('.desktop/t2-unit-'));
const request={op:'goal-reserve',task:'invoice',id:'one',digest:'digest',summary:{requestId:'one'},decision:'once'};
test('unknown provider result survives restart without re-dispatch or late writes',()=>{
 const dir=temp();
 let core=ledger(dir);
 try{
  assert.equal(core.apply(request),'new');
  const step={n:1,kind:'provider',input:'a'.repeat(64)};
  core.agentStep('invoice','one',step);
  assert.throws(()=>core.agentStep('invoice','one',{...step,n:2}));
  core.close();
  core=ledger(dir);
  const [goal]=core.apply({op:'goal-history',task:'invoice'});
  assert.equal(goal.state,'uncertain');
  assert.equal(goal.steps[0].outcome.status,'unconfirmed');
  assert.equal(core.apply(request),'duplicate');
  assert.throws(()=>core.agentStep('invoice','one',{...step,outcome:{status:'complete'}}));
 }finally{core.close();}
});
test('journal fences budget, time, abort after reservation and mismatched receipts',async t=>{
 const core=ledger(temp());
 t.after(()=>core.close());
 core.apply(request);
 const write=s=>core.agentStep('invoice','one',s);
 const step={n:1,kind:'provider',input:'b'.repeat(64)};
 for(let n=1;n<=3;n++){
  write({...step,n});
  assert.throws(()=>write({...step,n,kind:'apply',outcome:{status:'complete'}}));
  write({...step,n,outcome:{status:'complete'}});
 }
 assert.throws(()=>write({...step,n:4}),/budget/);
 t.mock.method(Date,'now',()=>Number.MAX_SAFE_INTEGER);
 assert.throws(()=>write({...step,n:4,kind:'check'}),/budget/);
 const controller=new AbortController();
 const run=steps.tools(async()=>controller.abort(),controller.signal);
 let ran=false;
 await assert.rejects(run('provider',{},()=>{ran=true;}),/abort/i);
 assert.equal(ran,false);
});
test('test discovery pins both modules and the check and refuses ambiguous or external inputs',()=>{
 const dir=temp(),recipient={id:'a',generation:'one'};
 fixture.setup(dir);
 const find=goal=>discoverAgent(dir,goal,recipient);
 const {selection,grant}=find(fixture.goal);
 assert.deepEqual(selection.writePaths,['subtotal.cjs','discount.cjs']);
 validateExecutionContext(dir,selection,grant,recipient);
 const change=text=>writeFileSync(join(dir,'invoice.test.cjs'),text);
 change("require('node:test');require('./subtotal.cjs')");
 assert.throws(()=>validateExecutionContext(dir,selection,grant,recipient),/changed/);
 for(const source of ['../outside.cjs','./missing.cjs','not-installed']){
  change("require('node:test');require('./subtotal.cjs');require('"+source+"')");
  assert.equal(find(fixture.goal),null);
 }
 writeFileSync(join(dir,'extra.test.cjs'),"require('node:test')");
 assert.equal(find('fix calculations'),null);
});
test('refuse empty, partial, skipped, inconsistent and duplicate test reports',()=>{
 const tap='# tests 1\n# pass 1\n# fail 0\n# skipped 0\n# cancelled 0\n# todo 0\n';
 const parse=output=>counted({status:'exited',output});
 assert.equal(parse(tap).counts.pass,1);
 for(const bad of ['',tap+tap,tap.replaceAll('1','0'),tap.replace('skipped 0','skipped 1'),tap.replace('pass 1','pass 0')])
  assert.throws(()=>parse(bad));
});

test('real Node runner rejects zero tests, missing dependency and network access',{skip:process.env.RIVYTT_CHECK_DOCKER!=='1'},async()=>{
 const signal=AbortSignal.timeout(90000),runtime=await diagnose(signal);
 const path='empty.test.cjs';
 const run=text=>runCandidate([{path,text}],path,runtime,signal,true);
 await assert.rejects(run("require('node:test');"),/empty tests|test count/);
 await assert.rejects(run("require('node:test')('dependency',()=>require('absent-dependency'))"),/denied capability/);
 await assert.rejects(run("require('node:test')('network',()=>new Promise((ok,no)=>require('node:net').connect(443,'192.0.2.1',ok).on('error',no)))"),/denied capability/);
});
