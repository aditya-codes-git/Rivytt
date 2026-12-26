import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {auditFile} from '../desktop/release-audit.mjs';
test('release refuses debug files, opaque archives, credentials and private key markers',()=>{
  for(const name of ['a.OBJ','test.pdb','app.asar','a/.env.local','user/profiles.json','a.db'])assert.throws(()=>auditFile('',name),/Unexpected/);
  const dir=mkdtempSync(join(tmpdir(),'release-test-'));
  writeFileSync(join(dir,'bundle.js'),'-----BEGIN PRIVATE KEY-----');
  assert.throws(()=>auditFile(dir,'bundle.js'),/marker/);
});

import diagnostics from '../desktop/diagnostics.cjs';
test('support summaries disclose only defined counts, even when logs contain private fields',()=>{
 const dir=mkdtempSync(join(tmpdir(),'support-'));
 const sentinel='test-private-address@example.invalid';
 writeFileSync(join(dir,'desktop-lifecycle.jsonl'),[
  JSON.stringify({event:'renderer-error',message:sentinel,url:'https://example.invalid',path:dir}),
  JSON.stringify({event:sentinel}),'{truncated'].join('\n'));
 const summary=diagnostics(dir).summary();
 assert.equal(summary.counts['renderer-error'],1);
 assert.ok(!JSON.stringify(summary).includes(sentinel)&&!JSON.stringify(summary).includes(dir));
});
