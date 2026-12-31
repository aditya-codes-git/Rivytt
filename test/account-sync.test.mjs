import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import test from 'node:test';
import Conversations from '../desktop/conversations.cjs';
import syncModule from '../desktop/account-sync.cjs';

test('Rivytt sign-in owns its session, backs up text and restores isolated copies', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'rivytt-account-sync-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const conversations = new Conversations(join(directory, 'conversations.json'));
  const source = conversations.create('/private/example');
  source.contextGrant = { private: true };
  conversations.message(source, 'user', 'An example prompt');
  const user = randomUUID();
  let authorize, backup, restored = 0, signedOut = false;
  const storage = {
    isEncryptionAvailable: () => true,
    encryptString: value => Buffer.from('fixture:' + Buffer.from(value).toString('base64')),
    decryptString: bytes => Buffer.from(bytes.toString().slice(8), 'base64').toString(),
  };
  const sync = syncModule.accountSync({ directory, conversations, storage,
    openBrowser: async url => { authorize = new URL(url); },
    confirmBackup: async (count, email) => count === 1 && email === 'sync@example.invalid',
    onRestore: () => { restored++; },
    request: async (url, options) => {
      const body = options.body && JSON.parse(options.body);
      if (url.includes('grant_type=pkce')) {
        assert.equal(body.auth_code, 'fixture-code');
        assert.equal(createHash('sha256').update(body.code_verifier).digest('base64url'), authorize.searchParams.get('code_challenge'));
        return Response.json({ access_token: 'fixture-access', refresh_token: 'fixture-refresh', expires_in: 3600,
          user: { id: user, email: 'sync@example.invalid' } });
      }
      assert.equal(options.headers.Authorization, 'Bearer fixture-access');
      if (url.includes('/logout?scope=local')) { signedOut = true; return new Response(null, { status: 204 }); }
      if (body) { backup = body; return new Response(null, { status: 204 }); }
      return Response.json([{ chats: backup.chats }]);
    },
  });
  assert.equal((await sync.command('sign-in')).pending, true);
  assert.equal(authorize.searchParams.get('redirect_to'), 'rivytt://auth/callback');
  await sync.receive('https://auth/callback?code=wrong');
  assert.equal((await sync.command('status')).signedIn, false);
  await sync.receive('rivytt://auth/callback?code=fixture-code');
  const state = await sync.command('status');
  assert.equal(state.email, 'sync@example.invalid');
  assert.doesNotMatch(JSON.stringify(state), /fixture-access|fixture-refresh/);
  assert.doesNotMatch(readFileSync(join(directory, 'rivytt-sync-session.bin'), 'utf8'), /fixture-access/);
  assert.equal((await sync.command('backup')).notice, 'Backed up 1 chats.');
  assert.equal(backup.user_id, user);
  assert.deepEqual(backup.chats[0].messages.map(({role,text})=>({role,text})), [{ role:'user', text:'An example prompt' }]);
  assert.doesNotMatch(JSON.stringify(backup), /private\/example|contextGrant/);
  assert.equal((await sync.command('restore')).notice, 'These chats are already on this device.');
  conversations.message(source, 'assistant', 'A newer local reply');
  assert.equal((await sync.command('restore')).notice, 'Restored 1 chats as standalone copies.');
  assert.equal(conversations.rows[0].standalone, true);
  assert.equal(conversations.rows[0].project, '');
  assert.equal(source.messages.length, 2);
  assert.equal((await sync.command('restore')).notice, 'These chats are already on this device.');
  assert.equal(restored, 1);
  assert.equal((await sync.command('sign-out')).signedIn, false);
  assert.equal(signedOut, true);
});
