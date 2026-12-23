import { fork } from 'node:child_process';
import { once } from 'node:events';

const scenario = process.argv[2];
if (scenario === 'success') {
  console.log(JSON.stringify({ version: 1, value: 'fixture passed' }));
} else if (scenario === 'nonzero') {
  console.error('Fixture worker failed');
  process.exitCode = 7;
} else if (scenario === 'malformed') {
  console.log('{malformed');
} else if (scenario === 'hanging') {
  const grandchild = fork(import.meta.filename, ['descendant'], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
  const [pid] = await once(grandchild, 'message');
  console.log(JSON.stringify({ parent: process.pid, descendant: pid }));
  await once(grandchild, 'exit');
} else if (scenario === 'descendant') {
  process.send?.(process.pid);
  const keepAlive = setInterval(() => {}, 1000);
  process.once('disconnect', () => clearInterval(keepAlive));
} else {
  process.exitCode = 64;
}
