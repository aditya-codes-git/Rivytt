// Isolated context demo with two synthetic profiles and a recording local provider.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import Conversations from '../desktop/conversations.cjs';
const t6 = process.argv.includes('--t6');
const directory = resolve(process.argv[2] || '.desktop/p03-completion/source');
const data = join(directory, 'smoke-user-data'), project = join(directory, 'safe-project');
const home = join(data, 'login-profiles', 'fixture'), capture = join(directory, 'provider-input.txt');
mkdirSync(home, { recursive: true }); mkdirSync(project, { recursive: true });
const lines = Array.from({ length: 1800 }, (_, index) => '// ordinary line ' + index);
lines[1499] = 'export function validation(input) { return input.length > 0; }';
writeFileSync(join(project, 'validation.js'), lines.join('\n'));
writeFileSync(join(project, 'validation.test.js'), '// independent fixture check for validation');
writeFileSync(join(project, 'innocent.js'), 'const password="dummy-secret-not-for-model";');
writeFileSync(join(project, '.env'), 'TOKEN=never-send');
writeFileSync(join(project, '.gitignore'), 'ignored.js\n');
writeFileSync(join(project, 'ignored.js'), 'ignored body');
const profile = { provider: 'codex', name: 'Fixture account', home, credentials: 'file',
  account: createHash('sha256').update('fixture@example.invalid').digest('hex'),
  launcher: { executable: process.execPath, args: [resolve('test/p03-provider.mjs'), capture, '--hold-revocation'] } };
writeFileSync(join(data, 'profiles.json'), JSON.stringify({ fixture: profile, other: { ...profile, name: 'Other fixture' } }));
const store = new Conversations(join(data, 'conversations-v1.json')), row = store.create(project);
row.title = t6?'T6 project context and continuity':'P03 approved context demo'; store.save();
writeFileSync(join(directory, 'setup.json'), JSON.stringify({ p03: true, t6, directory, project, capture, id: row.id,
  accountSwap: true, activeRevoke: true, fixtureHash: createHash('sha256').update(lines.join('\n')).digest('hex'), axePath: resolve('node_modules/axe-core/axe.min.js') }));
console.log(directory);
