const { createHash, randomBytes } = require('node:crypto');
const { existsSync, readFileSync, writeFileSync, renameSync, rmSync } = require('node:fs');
const { join } = require('node:path');

const project = 'https://sprhwxxnqdudytcecazh.supabase.co';
const publishableKey = 'sb_publishable_2zHQL7-9_XT3yKLK1Klung_9ioLlclW';
const callback = 'rivytt://auth/callback';
const maxBytes = 8 * 1024 * 1024;
const roles = new Set(['user', 'assistant', 'system']);

function chatSnapshot(rows) {
  return rows.map(row => ({
    id: row.id,
    title: String(row.title || 'Restored chat').slice(0, 512),
    messages: row.messages.filter(message => roles.has(message.role) && message.status !== 'pending' && typeof message.text === 'string')
      .map(({ role, text, at }) => ({ role, text, at: Number.isFinite(at) ? at : 0 })),
  })).filter(row => row.messages.length);
}

function verifyBackup(rows) {
  if (!Array.isArray(rows) || rows.length > 200 || Buffer.byteLength(JSON.stringify(rows)) > maxBytes ||
      rows.some(row => !row || !/^[\da-f-]{36}$/i.test(row.id || '') || typeof row.title !== 'string' || row.title.length > 512 ||
        !Array.isArray(row.messages) || row.messages.length > 1000 || row.messages.some(message => !message ||
          !roles.has(message.role) || typeof message.text !== 'string' || !Number.isFinite(message.at)))) {
    throw new Error('The chat backup is invalid or exceeds Rivytt’s limits.');
  }
  return chatSnapshot(rows);
}

function accountSync({ directory, storage, openBrowser, conversations, confirmBackup, onRestore, request = fetch }) {
  const file = join(directory, 'rivytt-sync-session.bin');
  let session, pending, busy = false, notice = '';
  try {
    if (existsSync(file)) session = JSON.parse(storage.decryptString(readFileSync(file)));
  } catch { notice = 'Saved sign-in could not be opened. Sign in again.'; }

  function saveSession(value) {
    if (!value?.user?.id || typeof value.access_token !== 'string' || typeof value.refresh_token !== 'string' || !Number.isFinite(value.expires_in)) {
      throw new Error('Supabase returned an incomplete sign-in.');
    }
    const next = { access: value.access_token, refresh: value.refresh_token, user: value.user.id,
      email: value.user.email || '', expires: Date.now() + value.expires_in * 1000 };
    writeFileSync(file + '.tmp', storage.encryptString(JSON.stringify(next)), { mode: 0o600 });
    renameSync(file + '.tmp', file);
    session = next;
  }

  async function api(path, { method = 'GET', body, token, prefer } = {}) {
    let response;
    try {
      response = await request(project + path, { method, redirect: 'error', signal: AbortSignal.timeout(25000),
        headers: { apikey: publishableKey, 'Content-Type': 'application/json',
          ...(token && { Authorization: 'Bearer ' + token }), ...(prefer && { Prefer: prefer }) },
        ...(body !== undefined && { body: JSON.stringify(body) }) });
    } catch { throw new Error('Could not reach Rivytt sync. Try again when connected.'); }
    if (!response.ok) {
      const error = new Error('Rivytt sync request failed (' + response.status + ').');
      error.status = response.status;
      throw error;
    }
    return response.status === 204 || prefer === 'resolution=merge-duplicates,return=minimal' ? undefined : response.json();
  }

  async function access() {
    if (!session) throw new Error('Sign in to Rivytt first.');
    if (Date.now() + 60_000 < session.expires) return session.access;
    try {
      const refreshed = await api('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: session.refresh } });
      if (refreshed?.user?.id !== session.user) throw new Error('Rivytt account changed. Sign out and sign in again.');
      saveSession(refreshed);
      return session.access;
    } catch (error) {
      if (![400, 401, 403].includes(error.status)) throw error;
      rmSync(file, { force: true });
      session = undefined;
      throw new Error('Rivytt session expired. Sign in again.');
    }
  }

  function status() {
    if (pending?.expires <= Date.now()) { pending = undefined; notice = 'Sign-in expired. Start again.'; }
    return { email: session?.email, signedIn: Boolean(session), pending: Boolean(pending), busy, notice };
  }

  async function run(work) {
    if (busy) throw new Error('Wait for the current Rivytt account action.');
    busy = true;
    notice = '';
    try { await work(); } catch (error) { notice = error.message; }
    finally { busy = false; }
    return status();
  }

  async function receive(raw) {
    let url;
    try { url = new URL(raw); } catch { return; }
    if (url.protocol !== 'rivytt:' || url.host !== 'auth' || url.pathname !== '/callback' || url.username || url.password || url.hash) return;
    if (!status().pending || busy) return;
    const { verifier } = pending;
    pending = undefined;
    await run(async () => {
      const code = url.searchParams.get('code');
      if (!code || code.length > 2048 || url.searchParams.getAll('code').length !== 1) throw new Error('Google sign-in did not complete. Try again.');
      const value = await api('/auth/v1/token?grant_type=pkce', { method: 'POST', body: { auth_code: code, code_verifier: verifier } });
      saveSession(value);
      notice = 'Signed in to Rivytt.';
    });
  }

  async function command(action) {
    if (action === 'status') return status();
    if (action === 'cancel') { pending = undefined; return status(); }
    return run(async () => {
      switch (action) {
        case 'sign-in': {
          if (session) throw new Error('Sign out before switching Rivytt accounts.');
          if (!storage.isEncryptionAvailable()) throw new Error('Secure session storage is unavailable.');
          const verifier = randomBytes(48).toString('base64url');
          const url = new URL('/auth/v1/authorize', project);
          url.search = new URLSearchParams({ provider: 'google', redirect_to: callback,
            code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 's256', prompt: 'select_account' });
          pending = { verifier, expires: Date.now() + 10 * 60_000 };
          try { await openBrowser(url.href); } catch { pending = undefined; throw new Error('Could not open browser sign-in.'); }
          break;
        }
        case 'sign-out': {
          pending = undefined;
          const previous = session;
          rmSync(file, { force: true });
          session = undefined;
          notice = 'Signed out of Rivytt on this device.';
          if (previous) {
            try { await api('/auth/v1/logout?scope=local', { method: 'POST', token: previous.access }); }
            catch { notice += ' Server sign-out could not be confirmed.'; }
          }
          break;
        }
        case 'backup': {
          const rows = verifyBackup(chatSnapshot(conversations.rows));
          if (!rows.length) throw new Error('There are no chats to back up.');
          const token = await access();
          if (!await confirmBackup(rows.length, session.email)) return;
          await api('/rest/v1/rivytt_chat_backups?on_conflict=user_id', { method: 'POST', token,
            prefer: 'resolution=merge-duplicates,return=minimal', body: { user_id: session.user, chats: rows } });
          notice = `Backed up ${rows.length} chats.`;
          break;
        }
        case 'restore': {
          const token = await access();
          const [saved] = await api('/rest/v1/rivytt_chat_backups?select=chats&user_id=eq.' + encodeURIComponent(session.user), { token });
          if (!saved) { notice = 'No backup found for this account.'; return; }
          const count = conversations.restoreChats(verifyBackup(saved.chats), session.user);
          if (count) onRestore();
          notice = count ? `Restored ${count} chats as standalone copies.` : 'These chats are already on this device.';
          break;
        }
        default: throw new Error('Unknown Rivytt account action.');
      }
    });
  }
  return { command, receive };
}

module.exports = { accountSync, chatSnapshot, verifyBackup };
