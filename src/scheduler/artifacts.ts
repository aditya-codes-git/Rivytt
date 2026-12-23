import { createHash } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { AttemptReport } from '../attempt.ts';
import type { Outcome, Task } from '../contract.ts';
import type { Lease, Receipt } from './journal.ts';

const maxBytes = 128 * 1024 * 1024;
const outcomes: Outcome[] = ['passed', 'failed', 'blocked_auth', 'blocked_capacity', 'blocked_local', 'cancelled', 'timed_out', 'unresolved'];

export function artifactPath(database: string, attemptId: string) {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(attemptId)) throw new Error('Invalid attempt artifact identifier');
  return join(`${database}.artifacts`, `${attemptId}.json`);
}

function validated(bytes: Buffer, lease: Lease, task: Task) {
  if (bytes.length > maxBytes) throw new Error('Attempt report exceeds artifact limit');
  const payload = JSON.parse(bytes.toString('utf8')) as { version: number; fence: number; report: AttemptReport };
  const report = payload.report;
  if (payload.version !== 1 || payload.fence !== lease.fence || report?.version !== 1 || report.attemptId !== lease.id
    || !isDeepStrictEqual(report.task, task) || !outcomes.includes(report.status)
    || typeof report.reason !== 'string' || !report.reason || report.reason.length > 256
    || !isDeepStrictEqual(report.checks?.map(check => check.id), task.checks)) {
    throw new Error('Attempt report does not match the leased task');
  }
  if (report.status === 'passed' && (report.reason !== 'verified' || !report.worker || report.worker.failure
    || report.worker.process.exitCode !== 0 || report.worker.process.stopReason || report.worker.process.spawnError
    || (task.input.adapter === 'fake' && !report.worker.result)
    || (task.input.adapter === 'codex' && report.worker.result?.value !== task.input.expectedValue)
    || (task.input.adapter === 'antigravity' && (report.worker.result?.value !== task.input.expectedValue
      ||report.worker.authentication?.provider!=='antigravity'||!report.worker.authentication.before||!report.worker.authentication.after))
    || (task.input.adapter === 'codex' && task.input.profile && (!report.worker.authentication?.before
      || !report.worker.authentication.after || report.worker.authentication.profile !== task.input.profile))
    || (task.input.adapter === 'ollama' && (!report.worker.result || !report.worker.inference?.digest
      || report.worker.inference.purpose !== task.input.purpose
      || !report.checks.some(check => check.resultChecked === true)
      || (task.input.expectedValue !== undefined && report.worker.result.value !== task.input.expectedValue)))
    || report.checks.some(check => check.status !== 'passed' || check.process?.exitCode !== 0
      || check.process.stopReason || check.process.spawnError
      || (check.expectedStdout !== undefined && check.process.stdout?.trim() !== check.expectedStdout)))) {
    throw new Error('Passing attempt lacks independent verification evidence');
  }
  const receipt: Receipt = { hash: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length, outcome: report.status, reason: report.reason };
  return { receipt, report };
}

export function writeArtifact(database: string, lease: Lease, task: Task, report: AttemptReport): Receipt {
  const bytes = Buffer.from(`${JSON.stringify({ version: 1, fence: lease.fence, report })}\n`);
  const { receipt: result } = validated(bytes, lease, task);
  const target = artifactPath(database, lease.id);
  mkdirSync(`${database}.artifacts`, { recursive: true, mode: 0o700 });
  const pending = `${target}.tmp`;
  const file = openSync(pending, 'wx', 0o600);
  try {
    try {
      // The exclusive temporary name is held through publication by this writer.
      if (existsSync(target)) throw new Error('Attempt artifact is already published');
      writeFileSync(file, bytes);
      fsyncSync(file);
    }
    finally { closeSync(file); }
    renameSync(pending, target);
  } catch (error) {
    unlinkSync(pending);
    throw error;
  }
  return result;
}

export function readArtifact(database: string, lease: Lease, task: Task): Receipt | undefined {
  return readAttemptArtifact(database, lease, task)?.receipt;
}

export function readAttemptArtifact(database: string, lease: Lease, task: Task) {
  const path = artifactPath(database, lease.id);
  let stat;
  try { stat = lstatSync(path); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
  if (!stat.isFile() || stat.size > maxBytes) throw new Error('Invalid attempt artifact');
  const bytes = readFileSync(path);
  return validated(bytes, lease, task);
}
