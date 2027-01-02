import assert from 'node:assert/strict';
import test from 'node:test';
import sync from '../desktop/transcript.cjs';
import {watchTranscript} from '../desktop/ui/src/watch-transcript.ts';
test('cursor excludes active output, detects changed history, epoch, wrong task and gaps',()=>{
  const view={sourceEpoch:'a',id:'a',messages:[{text:'one'},{text:'two',status:'pending'}]};
  const {cursor}=sync(view);
  assert.equal(cursor.afterSequence,1);
  assert.deepEqual(sync(view,cursor).conversation.messages,[view.messages[1]]);
  assert.equal(sync({...view,id:'b'},cursor).offset,0);
  assert.equal(sync({...view,sourceEpoch:'c'},cursor).offset,0);
  assert.equal(sync({...view,messages:[]},cursor).offset,0);
  view.messages[0].text='edited';
  assert.equal(sync(view,cursor).offset,0);
});
test('continuous events yield frames before the burst ends and settle exactly',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const view={sourceEpoch:'a',id:'task',messages:[{text:'header'},{text:'',status:'pending'}]};
  const results=[];
  const watcher=watchTranscript(()=>view.id,async(_,cursor)=>structuredClone(sync(view,cursor)),v=>results.push(v));
  for(let i=0;i<100;i++){
    view.messages[1].text+='x';watcher.changed('task');t.mock.timers.tick(4);await Promise.resolve();
  }
  assert.ok(results.length>=20);
  view.messages[1].status='complete';watcher.changed('task');await Promise.resolve();t.mock.timers.tick(50);await Promise.resolve();
  assert.deepEqual(results.at(-1),view);
  watcher.stop();
});
