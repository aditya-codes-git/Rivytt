import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { capabilities } from './contract.ts';
import type { Outcome, Policy, Task } from './contract.ts';
import { runProcess } from './process.ts';
import type { ProcessEvidence } from './process.ts';
import { executeWorker, processFailure } from './workers.ts';
import type { Runner, WorkerObservation } from './workers.ts';
import { operatorEnvironment } from './security.ts';
import { policyCommand } from './contract.ts';

export type CheckEvidence = {
  id: string; status: 'passed' | 'failed' | 'not_run'; reason?: string;
  expectedStdout?: string; process?: ProcessEvidence; resultChecked?: true;
};
export type AttemptReport = {
  version: 1; attemptId: string; task: Task; status: Outcome; reason: string;
  workspace: string; adapterCapabilities: string[]; maxOutputBytes: number;
  startedAt: string; finishedAt: string; worker?: WorkerObservation; checks: CheckEvidence[];
};

export async function runAttempt(task: Task, policy: Policy, signal: AbortSignal, run: Runner = runProcess,
  attemptId: string = randomUUID()): Promise<AttemptReport> {
  const startedAt = new Date().toISOString();
  const deadline = performance.now() + task.timeoutMs;
  const remaining = () => Math.max(0, Math.floor(deadline - performance.now()));
  const checks: CheckEvidence[] = task.checks.map(id => ({ id, status: 'not_run' }));
  let worker: WorkerObservation | undefined;
  const finish = (status: Outcome, reason: string): AttemptReport => ({
    version: 1, attemptId, task, status, reason, workspace: policy.workspace,
    adapterCapabilities: [...capabilities[task.input.adapter]], maxOutputBytes: policy.maxOutputBytes,
    startedAt, finishedAt: new Date().toISOString(), worker, checks,
  });

  if (signal.aborted) return finish('cancelled', 'cancelled');
  worker = await executeWorker(task, policy, remaining(), signal, run);
  if (worker.failure?.status === 'unresolved') return finish('unresolved', worker.failure.reason);
  if (signal.aborted) return finish('cancelled', 'cancelled');
  if (worker.failure) return finish(worker.failure.status, worker.failure.reason);

  for (const check of checks) {
    if (signal.aborted) return finish('cancelled', 'cancelled');
    if (remaining() === 0) return finish('timed_out', 'timed_out');
    const spec = policy.checks.get(check.id)!;
    const evidence = await run(policyCommand(policy, task, spec.command), { cwd: policy.workspace, signal, timeoutMs: remaining(),
      maxOutputBytes: policy.maxOutputBytes, ...(spec.verifyResult && { env: { ...operatorEnvironment(), RIVYTT_WORKER_RESULT: JSON.stringify(worker.result ?? null) } }) });
    check.process = evidence;
    check.expectedStdout = spec.stdoutEquals;
    if (spec.verifyResult) check.resultChecked = true;
    const failure = processFailure(evidence);
    if (failure) {
      check.status = 'failed';
      check.reason = failure.reason;
      return finish(failure.status, failure.reason);
    }
    if (signal.aborted) {
      check.status = 'failed';
      check.reason = 'cancelled';
      return finish('cancelled', 'cancelled');
    }
    if (evidence.exitCode !== 0 || (spec.stdoutEquals !== undefined && evidence.stdout?.trim() !== spec.stdoutEquals)) {
      check.status = 'failed';
      check.reason = evidence.exitCode !== 0 ? 'check_exit_nonzero' : 'check_unexpected_stdout';
      return finish('failed', `verification_failed:${check.id}`);
    }
    check.status = 'passed';
  }
  if (remaining() === 0) return finish('timed_out', 'timed_out');
  return finish('passed', 'verified');
}
