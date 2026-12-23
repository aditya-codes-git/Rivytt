import { resolve } from 'node:path';
import { runAttempt } from '../attempt.ts';
import { parsePolicy, parseTask } from '../contract.ts';
import { writeArtifact } from './artifacts.ts';
import { Journal } from './journal.ts';

const [file, id, rawFence] = process.argv.slice(2);
const fence = Number(rawFence);
if (!file || !id || !Number.isSafeInteger(fence) || fence < 1) throw new Error('Invalid executor invocation');
const lease = { id, fence };
const journal = new Journal(resolve(file));

try {
  const job = journal.attach(lease, process.pid);
  if (job) {
    const controller = new AbortController();
    const heartbeat = () => {
      try { if (journal.heartbeat(lease) !== 'active') controller.abort(); }
      catch { controller.abort(); }
    };
    const interval = setInterval(heartbeat, Math.floor(job.leaseMs / 4));
    try {
      const policy = parsePolicy(job.policy, job.policyPath);
      if (policy.workspace !== job.workspace) throw new Error('Workspace identity changed after submission');
      const task = parseTask(job.task, policy);
      process.env.RIVYTT_SCHEDULE_RUN_ID = job.runId;
      process.env.RIVYTT_SCHEDULE_TASK_ID = task.id;
      process.env.RIVYTT_SCHEDULE_ATTEMPT_ID = lease.id;
      process.env.RIVYTT_SCHEDULE_FENCE = String(lease.fence);
      heartbeat();
      console.error(JSON.stringify({ at: new Date().toISOString(), event: 'executor.started', adapter: task.input.adapter }));
      const report = await runAttempt(task, policy, controller.signal, undefined, id);
      const evidence = writeArtifact(journal.path, lease, job.task, report);
      journal.seal(lease, evidence);
      console.error(JSON.stringify({ at: new Date().toISOString(), event: 'executor.reported', status: report.status }));
    } finally { clearInterval(interval); }
  }
} finally { journal.close(); }
