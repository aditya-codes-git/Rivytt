// Create an isolated native demo. Every provider is a synthetic local process.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import Conversations from '../desktop/conversations.cjs';
const directory = resolve(process.argv[2] || '.desktop/p02-completion/source');
const googleOnly = process.argv.includes('--google-only');
const data = join(directory, 'smoke-user-data'), project = join(directory, 'safe-project');
const home = join(data, 'login-profiles', 'fixture');
mkdirSync(home, { recursive: true }); mkdirSync(project, { recursive: true });
const account = createHash('sha256').update('fixture@example.invalid').digest('hex');
const profiles = {
  ...(!googleOnly && { codex: { provider: 'codex', name: 'Fixture ChatGPT', home, credentials: 'file', account,
    launcher: { executable: process.execPath, args: [resolve('test/p02-provider.mjs'), 'hold-second', '--slow-auth', '--slow-catalog'] } } }),
  google: { provider: 'antigravity', name: 'Fixture Google', account,
    launcher: { executable: process.execPath, args: [resolve('test/p02-google.mjs'), join(directory, 'google-count.txt')] } },
};
writeFileSync(join(data, 'profiles.json'), JSON.stringify(profiles));
const store = new Conversations(join(data, 'conversations-v1.json'));
const row = store.create(project);
row.title = 'P02 synthetic account and stop demo'; store.save();
writeFileSync(join(directory, 'setup.json'), JSON.stringify({ p02: true, race: !googleOnly, googleOnly, directory, home, id: row.id,
  axePath: resolve('node_modules/axe-core/axe.min.js') }));
console.log(directory);
