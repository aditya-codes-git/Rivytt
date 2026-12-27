// Summarize the synthetic renderer fixture without task text or identity data.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const name=process.argv[2];
assert.match(name,/^s7-load-[a-zA-Z0-9_-]+$/);
const rows=JSON.parse(readFileSync(resolve('.desktop',name,'result.json'),'utf8'));
assert.equal(rows.length,100,'Incomplete workload');
const summarize=(values,limit)=>{
  assert.ok(values.every(n=>Number.isFinite(n)&&n>=0));
  const sorted=values.toSorted((a,b)=>a-b);
  const q=p=>sorted[Math.ceil(p*values.length)-1];
  const result={count:values.length,median:q(.5),max:q(1),...(values.length>=100?{p95:q(.95)}:{})};
  if(limit&&(result.p95??result.max)>=limit)process.exitCode=1;
  return result;
};
const stops=rows.filter(r=>r['stop-requested']!==undefined);
assert.equal(stops.length,20);
assert.ok(rows.every((r,i)=>r.cursor>(rows[i-1]?.cursor||0)));
console.log(JSON.stringify({
 terminalCharacters:rows.at(-1).cursor,
 acknowledgement:summarize(rows.map(r=>r['acknowledgement-painted']),100),
 delta:summarize(rows.map(r=>r['partial-painted']-r['partial-received']),100),
 stopConfirmation:summarize(stops.map(r=>r['stop-confirmed']-r['stop-requested']),250),
 responseFrame:summarize(rows.filter(r=>r['stop-requested']===undefined).map(r=>r['response-frame']))
},(k,v)=>typeof v==='number'?Math.round(v*10)/10:v,2));
