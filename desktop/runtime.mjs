import { startDashboard } from '../src/dashboard/server.ts';
const [kind, path] = process.argv.slice(2);
if (!['db', 'state'].includes(kind) || !path || !process.send) throw new Error('Desktop runtime requires an IPC parent and selected state');
const server = await startDashboard({ [kind]: path, port: 0 });
process.send({ url: server.url });
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  await server.close();
  process.disconnect?.();
}
process.on('message', message => { if (message === 'close') void stop(); });
process.on('disconnect', () => { void stop(); });
