import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const [destination] = process.argv.slice(2);
if (!destination) throw new Error('Usage: node fixtures/m3/create.mjs <new-checkout>');
const checkout = resolve(destination);
if (existsSync(checkout)) throw new Error(`Fixture already exists: ${checkout}`);
mkdirSync(dirname(checkout), { recursive: true });
cpSync(new URL('./base/', import.meta.url), checkout, { recursive: true, errorOnExist: true, force: false });
const git = (...args) => execFileSync('git', ['-c', 'core.hooksPath=NUL', '-c', 'commit.gpgSign=false', ...args],
  { cwd: checkout, stdio: 'pipe', timeout: 10_000 });
git('init', '-b', 'main');
git('config', 'user.name', 'Rivytt Fixture');
git('config', 'user.email', 'fixture@local.invalid');
git('config', 'core.autocrlf', 'false');
git('add', '.');
git('commit', '-m', 'Record original API, web view and frozen checks');
writeFileSync(join(checkout, 'owner-notes.txt'), 'owner staged change\n');
git('add', 'owner-notes.txt');
writeFileSync(join(checkout, 'owner-notes.txt'), 'owner staged change\nowner unstaged change\n');
writeFileSync(join(checkout, 'owner-untracked.txt'), 'owner untracked change\n');
console.log(checkout);
