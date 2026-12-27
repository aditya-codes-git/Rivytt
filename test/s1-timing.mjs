import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

// Match the five-turn packaged race fixture. Never export text, account IDs or task paths.
const results=process.argv.slice(2).map(dir=>{
  const run=JSON.parse(readFileSync(join(dir,'result.json'),'utf8'));
  assert.ok(run.passed&&run.packaged&&run.realAccountsUsed===false);
  assert.ok(run.phases.includes('queue-during-turn-reset-reload-stale-correction'));
  const groups=Array.from(Map.groupBy(run.timings,row=>row.requestId).values());
  assert.equal(groups.length,5);
  const rows=groups.map(group=>Object.fromEntries(group.map(({stage,ms})=>[stage,Math.round(ms)])));
  const [,cold,warm,google]=rows;
  for(const row of [cold,warm])assert.ok(row['partial-response-frame']>0&&row['partial-response-frame']<row['response-frame']);
  assert.ok(!google['partial-response-frame']&&google['response-frame']>0);
  assert.equal(rows.filter(r=>r['stop-confirmed']!==undefined).length,3);
  return {scale:dir.match(/scale-(\d+)-/)?.[1],coldFirstText:cold['partial-response-frame'],coldFinalFrame:cold['response-frame'],
    warmFirstTextBeforeStop:warm['partial-response-frame'],googleBufferedFinalFrame:google['response-frame']};
});
assert.ok(results.length);
console.log(JSON.stringify(results,null,2));
