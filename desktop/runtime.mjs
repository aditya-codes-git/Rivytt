import { startDashboard } from '../src/dashboard/server.ts';
const [kind, path] = process.argv.slice(2);
if (!['db', 'state'].includes(kind) || !path || !process.send) throw new Error('Desktop runtime requires an IPC parent and selected state');
const server = await startDashboard({ [kind]: path, port: 0 });
process.send({ url: server.url });
const {watch}=await import('node:fs');
const {basename,dirname}=await import('node:path');
const database=kind==='db'?path:(await import('../src/git/state.ts')).schedulerDb(path);
let pending,watcher;
try{
  watcher=watch(dirname(database),(_event,name)=>{
    if(name&&!name.startsWith(basename(database))&&!name.includes('integration'))return;
    if(!pending)pending=setTimeout(()=>{pending=undefined;if(process.connected)process.send({changed:true},()=>{});},150);
  });
  watcher.on('error',()=>watcher.close());
}catch{/* Desktop recovery refresh also covers missing native file notifications. */}
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  watcher?.close();clearTimeout(pending);
  await server.close();
  process.disconnect?.();
}
process.on('message', message => { if (message === 'close') void stop(); });
process.on('disconnect', () => { void stop(); });
