import test from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import state from '../desktop/account-state.cjs';

test('account UI exposes session scope without credentials and rejects a different replacement identity',()=>{
  const root=resolve('.desktop/account-state-fixture');
  const value={home:join(root,'login-profiles','one'),credentials:'file',account:'private-fingerprint',name:'Personal',secret:'never expose',verifiedAt:42};
  const profile=state.presentProfile('one',value,root);
  assert.equal(profile.session,'rivytt');
  assert.equal(profile.provider,'codex');
  assert.equal(profile.verifiedAt,42);
  for(const key of ['home','credentials','account','secret'])assert.equal(key in profile,false);
  for(const home of [resolve('.codex'),join(root,'login-profiles-other','one'),join(root,'login-profiles','..','outside')]){
    assert.equal(state.presentProfile('one',{...value,home},root).session,'external');
  }
  assert.equal(state.presentProfile('one',{...value,credentials:'auto'},root).session,'external');
  assert.equal(state.presentProfile('g',{...value,provider:'antigravity'},root).session,'google');
  assert.throws(()=>state.assertLoginIdentity({account:'other'},value.account),/different ChatGPT account/);
  state.assertLoginIdentity({account:value.account},value.account);
  state.assertLoginIdentity({account:'new'},undefined);
});
