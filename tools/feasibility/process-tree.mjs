import assert from 'node:assert/strict';
import { execFileSync, fork } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout } from 'node:timers/promises';

const role = process.argv[2];
if (role === 'leaf') {
  process.send(process.pid);
  await once(process, 'disconnect');
} else if (role === 'worker') {
  const leaf = fork(import.meta.filename, ['leaf']);
  const [pid] = await once(leaf, 'message');
  process.send(pid);
  await once(process, 'disconnect');
  leaf.disconnect();
} else {
  assert.equal(process.platform, 'win32');
  const worker = fork(import.meta.filename, ['worker']);
  try {
    const readiness = AbortSignal.timeout(5000);
    const [leafPid] = await once(worker, 'message', { signal: readiness });
    process.kill(leafPid, 0);
    const exited = once(worker, 'exit', { signal: AbortSignal.timeout(5000) });
    execFileSync('taskkill.exe', ['/PID', String(worker.pid), '/T', '/F'], { timeout: 5000 });
    await exited;
    let leafExited = false;
    for (let attempt = 0; attempt < 30; attempt++) {
      try {
        process.kill(leafPid, 0);
      } catch (error) {
        if (error.code !== 'ESRCH') throw error;
        leafExited = true;
        break;
      }
      await setTimeout(100);
    }
    assert.ok(leafExited, 'Grandchild still exists after cancellation');
    console.log(JSON.stringify({ worker: worker.pid, grandchild: leafPid, bothExited: true }));
  } finally {
    if (worker.connected) worker.disconnect();
  }
}
