import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {meter} from './subscription-pilot.mjs';

test('subscription meter allows probes, enforces a shared cap and fences excess RPC turns',()=>{
  const root=mkdtempSync(join(tmpdir(),'rivytt-meter-'));
  const peer=join(root,'peer.cjs');
  writeFileSync(peer,`
    if (process.argv.includes('app-server')) {
      require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
        const {id}=JSON.parse(line);
        console.log(JSON.stringify({id,result:'forwarded'}));
      });
    } else console.log('forwarded');
  `);
  const profiles=Object.fromEntries(['codex','antigravity'].map(provider=>
    [provider,{provider,launcher:{executable:process.execPath,args:[peer]}}]));
  const observed=meter(root,profiles,2);
  const run=(provider,args,input='')=>spawnSync(profiles[provider].launcher.executable,[...profiles[provider].launcher.args,...args],
    {input,encoding:'utf8',timeout:5000});
  assert.equal(run('antigravity',['models']).status,0);
  assert.deepEqual(observed(),[]);
  const messages=[{id:1,method:'initialize'},{id:2,method:'turn/start'},{id:3,method:'turn/start'},{id:4,method:'turn/start'}];
  const codex=run('codex',['app-server'],messages.map(message=>JSON.stringify(message)).join('\n')+'\n');
  assert.equal(codex.status,0);
  const replies=codex.stdout.trim().split('\n').map(JSON.parse).sort((a,b)=>a.id-b.id);
  assert.deepEqual(replies.slice(0,3).map(reply=>reply.result),['forwarded','forwarded','forwarded']);
  assert.match(replies[3].error.message,/cap reached/);
  assert.equal(run('antigravity',['--input-format','stream-json']).status,78);
  assert.deepEqual(observed().map(call=>call.provider),['codex','codex']);
});
