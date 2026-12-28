import test from 'node:test';
import assert from 'node:assert/strict';
import {compile,diagnose} from '../desktop/browser-flow.cjs';
import {goal} from './t5-fixture.cjs';
import {classify} from '../desktop/goals.cjs';
test('Auto browser steps stay bounded, literal and distinct from instructions',()=>{
 const flow=compile(goal);
 assert.deepEqual(flow.steps.map(s=>s.action),['click','enter','select','click']);
 assert.equal(flow.expected,'Order placed');
 assert.equal(compile('Fix checkout. Clicking Pay should show Done').steps[0].label,'Pay');
 assert.equal(compile('Fix a failing unit test'),undefined);
 assert.equal(classify('Explain only. '+goal).intent,'ask');
 assert.equal(classify('Offline only. '+goal).intent,'blocked');
 assert.throws(()=>compile('Fix checkout. Click Pay, enter abc in Password, click Pay, expect Done'));
 assert.throws(()=>compile('Fix checkout. Click Pay, enter 123456 in Name, click Pay, expect Done'));
 assert.throws(()=>compile('Fix checkout. Click Pay, run script, click Pay, expect Done'));
 assert.throws(()=>compile('Fix checkout. '+ 'Click Pay, '.repeat(9)+'expect Done'));
});
test('cancel before first probe creates no preview',async()=>{
 await assert.rejects(diagnose({previewApp:()=>assert.fail()}, {},compile(goal),AbortSignal.abort()),/abort/i);
});
