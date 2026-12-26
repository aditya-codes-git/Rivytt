import test from 'node:test';
import assert from 'node:assert/strict';
import pages from '../desktop/review-pages.cjs';
test('review batches preserve every byte and fence changed conversation or packet',()=>{
  const store=pages(),diff='x'.repeat(16383)+'🔥'+'line\r\n'.repeat(20000);
  const first=store.open('a',{diff,packetHash:'hash'});
  const parts=Array.from({length:first.pages},(_,i)=>store.page('a',first.token,i));
  assert.ok(parts.length>80&&parts.every(p=>p.length<=16384&&p.isWellFormed()));
  assert.equal(parts.join(''),diff);
  assert.throws(()=>store.page('b',first.token,0));
  assert.throws(()=>store.page('a',first.token,first.pages));
  store.open('a',{diff:'other'});
  assert.throws(()=>store.page('a',first.token,0));
  assert.throws(()=>store.open('a',{diff:'a'.repeat(4194305)}),/limit/);
});
