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
