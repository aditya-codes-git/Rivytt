import { basename, join } from 'node:path';
import { existsSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const home = process.env.CODEX_HOME;
const name = basename(home);
if (process.env.OPENAI_API_KEY) throw new Error('API key must be absent');
if (process.argv.includes('login')) { console.log('Logged in using ChatGPT'); }
else if (process.argv.includes('app-server')) {
  const lines = createInterface({ input: process.stdin });
  lines.on('line', line => {
    const message = JSON.parse(line);
    if (message.id === 0) console.log(JSON.stringify({ id: 0, result: {} }));
    if (message.id === 1) console.log(JSON.stringify({ id: 1, result: { account: { type: 'chatgpt', planType: 'plus',
      email: (existsSync(join(home, 'changed')) ? 'changed' : name) + '@fixture.invalid' } } }));
  });
} else {
  process.stdin.resume();
  const emit = value => console.log(JSON.stringify(value));
  emit({ type: 'thread.started' });
  emit({ type: 'turn.started' });
  setTimeout(() => {
    if (existsSync(join(home, 'change-after'))) writeFileSync(join(home, 'changed'), 'fixture');
    emit({ type: 'item.completed', item: { id: 'final', type: 'agent_message', text: JSON.stringify({ version: 1, value: name }) } });
    emit({ type: 'turn.completed' });
  }, 1400);
}
