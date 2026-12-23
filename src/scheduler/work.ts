import { spawn } from 'node:child_process';
import { closeSync, mkdirSync, openSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import type { Adapter } from '../contract.ts';
import { artifactPath, readArtifact } from './artifacts.ts';
import type { Journal, Lease, Receipt } from './journal.ts';

export function recover(journal: Journal) {
  for (const row of journal.recoveryRows()) {
    const lease = { id: row.id, fence: row.fence };
    let receipt: Receipt | undefined;
    try { receipt = readArtifact(journal.path, lease, journal.taskEnvelope(row)); }
    catch (error) {
      // Transient file access errors must not invalidate an otherwise sealed result.
      if ((error as NodeJS.ErrnoException).code) throw error;
    }
    if (row.phase === 'reported') journal.finalize(lease, receipt?.hash ?? null);
    else if (receipt && journal.seal(lease, receipt) === 'sealed') journal.finalize(lease, receipt.hash);
  }
  journal.expire();
}

function launch(journal: Journal, lease: Lease) {
  const executor = fileURLToPath(new URL('./executor.ts', import.meta.url));
  mkdirSync(`${journal.path}.artifacts`, { recursive: true, mode: 0o700 });
  const log = openSync(`${artifactPath(journal.path, lease.id)}.log`, 'wx', 0o600);
  try {
    const child = spawn(process.execPath, [executor, journal.path, lease.id, String(lease.fence)],
      { detached: true, stdio: ['ignore', 'ignore', log], windowsHide: true, shell: false });
    // An executor that never attaches leaves a recoverable launch lease.
    child.on('error', () => {});
    child.unref();
  } finally { closeSync(log); }
}

export async function work(journal: Journal, runId: string, adapters: readonly Adapter[], signal: AbortSignal) {
  const eligible = journal.localOnly(runId) ? adapters.filter(adapter => adapter !== 'codex' && adapter !== 'antigravity') : adapters;
  while (!signal.aborted) {
    recover(journal);
    let lease;
    while (!signal.aborted && (lease = journal.claim(runId, eligible))) launch(journal, lease);
    const status = journal.status(runId);
    if (!status.inFlight) {
      if (status.state === 'paused') return status;
      const pending = journal.readyTasks(runId, 'any');
      const canContinue = journal.readyTasks(runId, 'recoverable').some(task => eligible.includes(task.adapter));
      if (!canContinue) {
        const dispatchBlocked = pending.length === 0 ? undefined
          : pending.some(task => eligible.includes(task.adapter)) ? 'resource_reserved' : 'no_eligible_worker';
        return { ...status, state: dispatchBlocked ? 'blocked' : status.state, dispatchBlocked,
          unavailableTasks: pending.filter(task => !eligible.includes(task.adapter)).map(task => task.id) };
      }
    }
    try { await setTimeout(75, undefined, { signal }); }
    catch (error) { if (!signal.aborted) throw error; }
  }
  return { ...journal.status(runId), interrupted: true };
}

export function withArtifacts<T extends { attempts: { id: string; report_hash: string | null }[] }>(database: string, view: T) {
  return { ...view, attempts: view.attempts.map(attempt => ({ ...attempt,
    artifact: artifactPath(database, attempt.id), executorLog: `${artifactPath(database, attempt.id)}.log` })) };
}
