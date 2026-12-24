const { relative, isAbsolute, join, sep } = require('node:path');

function presentProfile(id, value, userData) {
  const provider = value.provider || 'codex';
  const path = value.home && relative(join(userData, 'login-profiles'), value.home);
  const managed = typeof path === 'string' && path !== '' && path !== '..' && !path.startsWith('..' + sep) && !isAbsolute(path);
  return { id, provider, name: value.name || id, plan: value.plan, verifiedAt: value.verifiedAt,
    session: provider === 'antigravity' ? 'google' : managed && value.credentials === 'file' ? 'rivytt' : 'external' };
}

function assertLoginIdentity(verified, expected) {
  if (expected && verified.account !== expected) {
    throw new Error('You signed in to a different ChatGPT account. Your saved account was not changed. Retry with the intended account.');
  }
}

module.exports = { presentProfile, assertLoginIdentity };
