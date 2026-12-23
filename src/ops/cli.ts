import { existsSync, lstatSync, realpathSync, unlinkSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { InvalidInput } from '../contract.ts';
import { assertOwnedPath } from '../git/repository.ts';
import { artifactPath, readAttemptArtifact } from '../scheduler/artifacts.ts';
import { Journal } from '../scheduler/journal.ts';
import { recover } from '../scheduler/work.ts';
import { assertSchedulerDatabase, createArchive, fingerprint, readArchive, restoreArchive } from './archive.ts';

export const opsUsage = 'Operations:\n'
  + '  node src/cli.ts ops backup --db <file>|--state <git-run> --to <new-directory>\n'
  + '  node src/cli.ts ops verify-backup --from <directory>\n'
  + '  node src/cli.ts ops restore --from <directory> --to <original-unoccupied-path>\n'
  + '  node src/cli.ts ops inspect --db <file> --run <id>\n'
  + '  node src/cli.ts ops stop --db <file> [--wait-ms <0-65000>]\n'
  + '  node src/cli.ts ops log-info --db <file> --run <id> --attempt <id>\n'
  + '  node src/cli.ts ops cleanup-log --db <file> --run <id> --attempt <id> --approve-hash <hash>';

const flags: Record<string, string[]> = {
  backup: ['db', 'state', 'to'], 'verify-backup': ['from'], restore: ['from', 'to'], inspect: ['db', 'run'],
  stop: ['db', 'wait-ms'], 'log-info': ['db', 'run', 'attempt'], 'cleanup-log': ['db', 'run', 'attempt', 'approve-hash'],
};
const print = (value: unknown) => console.log(JSON.stringify(value, null, 2));

export function inspect(journal: Journal, runId: string) {
  const operational = journal.operations(runId);
  const status = journal.status(runId);
  const readiness = journal.readyTasks(runId, 'any');
  const attempts = status.attempts.map(row => {
    const task = journal.taskEnvelope(row);
    let artifact;
    try {
      const found = row.report_hash && readAttemptArtifact(journal.path, row, task);
      if (found && found.receipt.hash === row.report_hash) artifact = found.report;
    } catch { /* Report a broken receipt without using its data. */ }
    return { id: row.id, task: row.task_id, fence: row.fence, revision: row.plan_revision, phase: row.phase,
      adapter: task.input.adapter, workload: task.workload, outcome: row.outcome, reason: row.reason, claimedAt: row.claimed_at,
      profile: task.input.adapter === 'codex' ? task.input.profile : task.input.adapter==='antigravity'?'google':undefined, authentication: artifact?.worker?.authentication,
      queueWaitMs: Math.max(0, row.claimed_at - Math.max(status.createdAt, operational.waits.find(item => item.task === row.task_id)?.readyAt ?? 0)),
      launchMs: row.started_at === null ? null : row.started_at - row.claimed_at,
      durationMs: row.ended_at === null ? null : row.ended_at - (row.started_at ?? row.claimed_at),
      evidence: row.report_hash ? { verified: Boolean(artifact), hash: row.report_hash, bytes: row.report_bytes } : null,
      checks: artifact?.checks.map(check => ({ id: check.id, status: check.status, reason: check.reason, durationMs: check.process?.durationMs })),
      inference: artifact?.worker?.inference, terminationConfirmed: artifact?.worker?.process.terminationConfirmed };
  });
  const count = (kind: string) => operational.counters.find(item => item.kind === kind)?.count ?? 0;
  const completedAt = !status.inFlight && ['passed','failed','cancelled','unresolved'].includes(status.state)
    ? Math.max(status.createdAt, status.cancelledAt ?? 0, ...status.attempts.map(row => row.ended_at ?? 0)) : null;
  const current = status.tasks.length;
  const passed = status.tasks.filter(task => task.state === 'passed').length;
  const firstPass = status.tasks.filter(task => task.state === 'passed' && status.attempts.filter(row => row.task_id === task.id).length === 1).length;
  return { version: 1, runId, state: status.state, revision: journal.revision(runId).revision, cursor: operational.cursor,
    startedAt: status.createdAt, completedAt, durationMs: (completedAt ?? Date.now()) - status.createdAt, localOnly: status.localOnly,
    queueDepth: readiness.length, tasks: status.tasks.map(task => ({ id: task.id, state: task.state, adapter: task.adapter, reason: task.reason })),
    attempts, reservations: operational.resources, counters: operational.counters,
    summary: { tasks: current, passed, completionRate: current ? passed / current : null,
      firstPassVerificationRate: passed ? firstPass / passed : null, finalized: count('attempt.finished'),
      expired: count('attempt.expired'), quarantined: count('attempt.quarantined'), providerCost: null } };
}

export async function opsCli(args: string[]) {
  const [action, ...rest] = args;
  if (action === '--help' || action === '-h') { console.log(opsUsage); return 0; }
  if (!Object.hasOwn(flags, action)) throw new InvalidInput(opsUsage);
  let parsed;
  try {
    parsed = parseArgs({ args: rest, options: Object.fromEntries(flags[action].map(flag => [flag, { type: 'string', multiple: true }])) });
  } catch (error) { throw new InvalidInput((error as Error).message); }
  const values = Object.fromEntries(flags[action].flatMap(flag => {
    const value = parsed.values[flag];
    if (Array.isArray(value) && value.length === 1 && typeof value[0] === 'string' && value[0]) return [[flag, value[0]]];
    if (value === undefined && action === 'backup' && ['db','state'].includes(flag)) return [];
    if (value === undefined && flag === 'wait-ms') return [];
    throw new InvalidInput('Expected one --' + flag);
  }));
  if (action === 'backup') {
    if (Boolean(values.db) === Boolean(values.state)) throw new InvalidInput('Select exactly one --db or --state');
    print(createArchive(values.db ?? values.state, values.to, values.state ? 'git' : 'scheduler'));
    return 0;
  }
  if (action === 'verify-backup') {
    const result = readArchive(values.from);
    print({ verified: result.archive, files: result.manifest.files.length, bytes: result.bytes, kind: result.manifest.kind });
    return 0;
  }
  if (action === 'restore') { print(restoreArchive(values.from, values.to)); return 0; }
  const dbPath = realpathSync(resolve(values.db));
  if (!lstatSync(dbPath).isFile()) throw new InvalidInput('Expected a Rivytt scheduler database file');
  assertSchedulerDatabase(dbPath);
  const journal = new Journal(dbPath);
  try {
    if (action === 'inspect') print(inspect(journal, values.run));
    else if (action === 'stop') {
      if (basename(dbPath) === 'tasks.sqlite' && existsSync(join(dirname(dbPath), 'run.json'))) {
        throw new InvalidInput('Use git cancel on the run state so Git publication is fenced as well');
      }
      const wait = values['wait-ms'] ?? '25000';
      if (!/^\d{1,5}$/.test(wait) || Number(wait) > 65000) throw new InvalidInput('Invalid emergency stop wait');
      const cancelled = journal.stopAll();
      const affected = [...new Set([...cancelled, ...journal.cancellingRuns()])];
      const deadline = performance.now() + Number(wait);
      for (;;) {
        recover(journal);
        if (performance.now() >= deadline || !journal.cancellingRuns().length) break;
        await delay(100);
      }
      const states = affected.map(run => ({ run, state: journal.status(run).state }));
      print({ cancelled, states });
      return states.some(run => run.state === 'unresolved') ? 5 : states.some(run => run.state === 'cancel_requested') ? 3 : 0;
    } else {
      const status = journal.status(values.run);
      const row = status.attempts.find(attempt => attempt.id === values.attempt);
      if (!row || (row.phase !== 'finished' && row.phase !== 'expired')) throw new InvalidInput('Expected a terminal owned attempt');
      const path = artifactPath(dbPath, row.id) + '.log';
      assertOwnedPath(dirname(dbPath), path);
      const expected = values['approve-hash'];
      if (!existsSync(path)) {
        if (action !== 'cleanup-log' || !journal.approvedLogCleanup(values.run, row.id, expected)) throw new InvalidInput('Owned executor log is absent');
        journal.auditLogCleanup(values.run, row.id, expected, 'removed');
        print({ attempt: row.id, absent: true, hash: expected });
        return 0;
      }
      const actual = fingerprint(path, 16 * 1024 * 1024);
      if (action === 'log-info') print({ attempt: row.id, action: 'remove_executor_log', ...actual });
      else {
        if (expected !== actual.hash) throw new InvalidInput('Cleanup approval must match the current owned log hash');
        journal.auditLogCleanup(values.run, row.id, expected, 'approved');
        if (fingerprint(path, 16 * 1024 * 1024).hash !== expected) throw new InvalidInput('Log changed after approval');
        unlinkSync(path);
        journal.auditLogCleanup(values.run, row.id, expected, 'removed');
        print({ attempt: row.id, removed: true, hash: expected });
      }
    }
    return 0;
  } finally { journal.close(); }
}
