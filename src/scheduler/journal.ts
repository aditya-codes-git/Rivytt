import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { InvalidInput } from '../contract.ts';
import type { Adapter, Outcome, Task } from '../contract.ts';
import type { Plan } from './plan.ts';
import { revisions, schema } from './schema.ts';
import { isDeepStrictEqual } from 'node:util';

type TaskState = 'pending' | 'leased' | 'running' | 'reported' | 'retry_wait' | 'passed' | 'failed' | 'blocked' | 'cancelled' | 'skipped';
type Phase = 'leased' | 'running' | 'reported' | 'finished' | 'expired' | 'quarantined';
type RunRow = { id: string; created_at: number; cancelled_at: number | null; paused_at: number | null; workspace: string; plan_json: string;
  policy_json: string; policy_path: string; max_parallel: number; lease_ms: number; retry_base_ms: number };
type TaskRow = { run_id: string; id: string; state: TaskState; task_json: string; adapter: Adapter; timeout_ms: number;
  fence: number; failures: number; max_retries: number; due_at: number; reason: string | null };
export type AttemptRow = { id: string; run_id: string; task_id: string; fence: number; phase: Phase;
  plan_revision: number;
  expires_at: number; deadline_at: number | null; owner_pid: number | null; outcome: Outcome | null;
  reason: string | null; report_hash: string | null; report_bytes: number | null;
  claimed_at: number; started_at: number | null; ended_at: number | null; heartbeat_at: number | null };
export type Lease = { id: string; fence: number };
export type Receipt = { hash: string; bytes: number; outcome: Outcome; reason: string };

const active = "('leased','running','reported')";
const applicationId = 0x52565954;
const states: Record<TaskState, readonly TaskState[]> = {
  pending: ['leased', 'cancelled', 'skipped'], retry_wait: ['leased', 'cancelled', 'skipped'],
  leased: ['running', 'retry_wait', 'failed', 'cancelled'], running: ['reported', 'blocked'],
  reported: ['passed', 'failed', 'retry_wait', 'blocked', 'cancelled'],
  blocked: ['pending', 'cancelled'], passed: [], failed: [], cancelled: [], skipped: [],
};
const retryReasons = new Set(['launch_lease_expired', 'worker_exit_nonzero', 'invalid_worker_result', 'timed_out',
  'codex_invalid_result', 'unexpected_codex_value', 'antigravity_invalid_result', 'unexpected_antigravity_value']);

const ready = `FROM tasks t WHERE t.run_id = ? AND t.current=1 AND t.state IN ('pending','retry_wait')
  AND NOT EXISTS (SELECT 1 FROM dependencies d JOIN tasks prerequisite
    ON prerequisite.run_id = d.run_id AND prerequisite.id = d.dependency_id
    WHERE d.run_id = t.run_id AND d.task_id = t.id AND prerequisite.state <> 'passed')`;
const resourceCondition = (phases: string) => `AND NOT EXISTS (
  SELECT 1 FROM task_resources wanted JOIN task_resources held ON held.resource = wanted.resource
    JOIN attempts a ON a.run_id = held.run_id AND a.task_id = held.task_id
  WHERE wanted.run_id = t.run_id AND wanted.task_id = t.id
    AND a.phase IN ${phases})
  AND (t.adapter NOT IN ('ollama','codex','antigravity') OR NOT EXISTS (
    SELECT 1 FROM attempts a JOIN tasks held ON held.run_id=a.run_id AND held.id=a.task_id
    WHERE held.adapter=t.adapter AND a.phase IN ${phases}
      AND (t.adapter IN ('ollama','antigravity') OR json_extract(t.task_json,'$.input.profile') IS NULL
        OR json_extract(held.task_json,'$.input.profile') IS NULL)))`;
const availableResources = resourceCondition("('leased','running','reported','quarantined')");
const noQuarantinedResources = resourceCondition("('quarantined')");

export class Journal {
  readonly path: string;
  private readonly db: DatabaseSync;
  private readonly clock: () => number;

  constructor(path: string, clock = Date.now) {
    if (existsSync(path + '.restoring')) throw new InvalidInput('State restoration is incomplete');
    this.path = path;
    this.clock = clock;
    this.db = new DatabaseSync(path, { timeout: 5000 });
    try {
      const identity = () => ({
        version: this.get<{ user_version: number }>('PRAGMA user_version')!.user_version,
        application: this.get<{ application_id: number }>('PRAGMA application_id')!.application_id,
      });
      const existing = identity();
      if ((existing.version !== 0 || existing.application !== 0) && existing.application !== applicationId) {
        throw new InvalidInput('Database does not belong to Rivytt');
      }
      if (existing.version === 0 && this.get('SELECT name FROM sqlite_schema LIMIT 1') && identity().application !== applicationId) {
        throw new InvalidInput('Database does not belong to Rivytt');
      }
      this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;');
      if (existing.version !== 2) {
        this.transaction(() => {
          const { version, application } = identity();
          if (version === 0 && application === 0 && !this.get('SELECT name FROM sqlite_schema LIMIT 1')) {
            this.db.exec(`${schema} ${revisions} PRAGMA application_id = ${applicationId}; PRAGMA user_version = 2;`);
          }
          else if (version === 1 && application === applicationId) this.db.exec(`${revisions} PRAGMA user_version = 2;`);
          else if (version !== 2) throw new InvalidInput(`Unsupported scheduler database version ${version}`);
        });
      }
    } catch (error) { this.db.close(); throw error; }
  }

  close() { this.db.close(); }

  submit(plan: Plan, policy: unknown, policyPath: string, workspace: string, metadata?: unknown): string {
    return this.transaction(now => {
      const id = randomUUID();
      this.run('INSERT INTO runs VALUES (?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?)', id, now,
        JSON.stringify(plan), JSON.stringify(policy), policyPath, workspace, plan.maxParallel, plan.leaseMs, plan.retryBaseMs);
      this.run('INSERT INTO plan_revisions VALUES (?,1,?,?,?)', id, now, JSON.stringify(plan), metadata === undefined ? null : JSON.stringify(metadata));
      for (const [ordinal, item] of plan.tasks.entries()) {
        this.run(`INSERT INTO tasks (run_id,id,ordinal,task_json,adapter,timeout_ms,state,max_retries,due_at)
          VALUES (?,?,?,?,?,?,'pending',?,?)`, id, item.task.id, ordinal, JSON.stringify(item.task), item.task.input.adapter,
        item.task.timeoutMs, item.maxRetries, now);
      }
      for (const item of plan.tasks) {
        for (const dependency of item.dependsOn) this.run('INSERT INTO dependencies VALUES (?,?,?)', id, item.task.id, dependency);
        for (const resource of item.resources) this.run('INSERT INTO task_resources VALUES (?,?,?)', id, item.task.id, resource);
      }
      this.event(now, id, 'run.submitted', null, null, { planVersion: plan.version, taskCount: plan.tasks.length });
      return id;
    });
  }

  revision(runId: string, revision?: number) {
    this.requireRun(runId);
    const row = this.get<{ revision: number; at: number; metadata: string | null }>(
      `SELECT revision,at,metadata FROM plan_revisions WHERE run_id=? ${revision === undefined ? '' : 'AND revision=?'}
      ORDER BY revision DESC LIMIT 1`, runId, ...(revision === undefined ? [] : [revision]));
    if (!row) throw new InvalidInput('Unknown plan revision');
    return { ...row, metadata: row.metadata === null ? null : JSON.parse(row.metadata) as unknown };
  }

  revise(runId: string, expected: number, plan: Plan, policy: unknown, metadata: unknown, changed: string[]) {
    return this.transaction(now => {
      const run = this.requireRun(runId);
      if (this.revision(runId).revision !== expected || run.cancelled_at !== null || run.paused_at === null
        || this.activeCount(runId) !== 0 || this.get("SELECT id FROM attempts WHERE run_id=? AND phase='quarantined' LIMIT 1", runId)) {
        throw new InvalidInput('Revision requires the expected paused plan, drained attempts, and no quarantine');
      }
      const before = JSON.parse(run.plan_json) as Plan;
      const prior = new Map(before.tasks.map(entry => [entry.task.id, entry]));
      const dirty = new Set(changed);
      const previousPolicy = JSON.parse(run.policy_json) as { commands?: Record<string, unknown>; checks?: Record<string, unknown> };
      const nextPolicy = policy as typeof previousPolicy;
      for (const entry of plan.tasks) {
        const input = entry.task.input;
        if (!isDeepStrictEqual(prior.get(entry.task.id), entry)
          || (input.adapter === 'deterministic' && !isDeepStrictEqual(previousPolicy.commands?.[input.command], nextPolicy.commands?.[input.command]))
          || entry.task.checks.some(check => !isDeepStrictEqual(previousPolicy.checks?.[check], nextPolicy.checks?.[check]))) dirty.add(entry.task.id);
      }
      let size: number;
      do {
        size = dirty.size;
        for (const entry of plan.tasks) if (entry.dependsOn.some(id => dirty.has(id))) dirty.add(entry.task.id);
      } while (size !== dirty.size);
      const existing = new Map(this.all<TaskRow>('SELECT * FROM tasks WHERE run_id=?', runId).map(task => [task.id, task]));
      const retained: string[] = [];
      const invalidated: string[] = [];
      const removed = before.tasks.map(entry => entry.task.id).filter(id => !plan.tasks.some(entry => entry.task.id === id));
      this.run('UPDATE tasks SET current=0 WHERE run_id=?', runId);
      this.run('DELETE FROM dependencies WHERE run_id=?', runId);
      // Quarantine is excluded above, so obsolete resource declarations can be replaced safely.
      this.run('DELETE FROM task_resources WHERE run_id=?', runId);
      for (const [ordinal, entry] of plan.tasks.entries()) {
        const id = entry.task.id;
        const keep = !dirty.has(id) && existing.get(id)?.state === 'passed';
        if (keep) retained.push(id);
        else if (prior.has(id)) invalidated.push(id);
        this.run(`INSERT INTO tasks (run_id,id,ordinal,task_json,adapter,timeout_ms,state,max_retries,due_at)
          VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(run_id,id) DO UPDATE SET current=1, ordinal=excluded.ordinal,
          task_json=excluded.task_json,adapter=excluded.adapter,timeout_ms=excluded.timeout_ms,state=excluded.state,
          max_retries=excluded.max_retries,due_at=excluded.due_at,failures=0,reason=NULL`, runId, id, ordinal,
        JSON.stringify(entry.task), entry.task.input.adapter, entry.task.timeoutMs, keep ? 'passed' : 'pending', entry.maxRetries, now);
      }
      for (const entry of plan.tasks) {
        for (const id of entry.dependsOn) this.run('INSERT INTO dependencies VALUES (?,?,?)', runId, entry.task.id, id);
        for (const resource of entry.resources) this.run('INSERT INTO task_resources VALUES (?,?,?)', runId, entry.task.id, resource);
      }
      const revision = expected + 1;
      const pause = this.get<{ detail: string }>(`SELECT detail FROM events WHERE run_id=? AND kind='run.paused' AND at=?
        ORDER BY sequence DESC LIMIT 1`, runId, run.paused_at);
      const dispatchResumed = pause !== undefined && (JSON.parse(pause.detail) as { forRevision?: boolean }).forRevision === true;
      this.run(`UPDATE runs SET plan_json=?,policy_json=?,max_parallel=?,lease_ms=?,retry_base_ms=?,paused_at=? WHERE id=?`,
        JSON.stringify(plan), JSON.stringify(policy), plan.maxParallel, plan.leaseMs, plan.retryBaseMs,
        dispatchResumed ? null : run.paused_at, runId);
      this.run('INSERT INTO plan_revisions VALUES (?,?,?,?,?)', runId, revision, now, JSON.stringify(plan), JSON.stringify(metadata));
      const result = { revision, retained, invalidated, removed, dispatchResumed };
      this.event(now, runId, 'run.revised', null, null, result);
      return result;
    });
  }

  claim(runId: string, adapters: readonly Adapter[]): Lease | undefined {
    return this.transaction(now => {
      const run = this.requireRun(runId);
      const eligible = this.localOnly(runId) ? adapters.filter(adapter => adapter !== 'codex' && adapter !== 'antigravity') : adapters;
      if (run.cancelled_at !== null || run.paused_at !== null || !eligible.length || this.activeCount(runId) >= run.max_parallel) return undefined;
      const marks = eligible.map(() => '?').join(',');
      const task = this.get<TaskRow>(`SELECT t.* ${ready} ${availableResources}
        AND t.due_at <= ? AND t.adapter IN (${marks}) ORDER BY t.due_at, t.ordinal LIMIT 1`, runId, now, ...eligible);
      if (!task) return undefined;
      const lease = { id: randomUUID(), fence: task.fence + 1 };
      const revision = this.get<{ revision: number }>('SELECT max(revision) AS revision FROM plan_revisions WHERE run_id=?', runId)!.revision;
      const launchLease = this.get<{ ms: number }>(
        "SELECT coalesce(json_extract(plan_json, '$.launchLeaseMs'), lease_ms) AS ms FROM runs WHERE id=?", runId)!.ms;
      const expiresAt = now + launchLease;
      this.run(`INSERT INTO attempts (id,run_id,task_id,fence,phase,claimed_at,expires_at,plan_revision)
        VALUES (?,?,?,?,'leased',?,?,?)`, lease.id, runId, task.id, lease.fence, now, expiresAt, revision);
      this.run('UPDATE tasks SET fence = ? WHERE run_id = ? AND id = ?', lease.fence, runId, task.id);
      this.transition(task, 'leased', null, now);
      this.event(now, runId, 'attempt.leased', task.id, lease.id, { fence: lease.fence, revision, expiresAt });
      return lease;
    });
  }

  localOnly(runId: string): boolean {
    return this.get<{ local_only: number | null }>("SELECT json_extract(policy_json, '$.localOnly') AS local_only FROM runs WHERE id=?", runId)?.local_only === 1;
  }

  attach(lease: Lease, pid: number) {
    return this.transaction(now => {
      const row = this.current(lease, 'leased', now);
      if (!row) return undefined;
      const run = this.requireRun(row.run_id);
      if (run.cancelled_at !== null) return undefined;
      const task = this.requireTask(row);
      const deadline = now + task.timeout_ms + 10_000;
      this.run(`UPDATE attempts SET phase='running', owner_pid=?, started_at=?, heartbeat_at=?, deadline_at=?, expires_at=? WHERE id=?`,
        pid, now, now, deadline, Math.min(deadline, now + run.lease_ms), row.id);
      this.transition(task, 'running', null, now);
      this.event(now, row.run_id, 'attempt.started', row.task_id, row.id, { pid, fence: row.fence });
      return { runId: run.id, task: JSON.parse(task.task_json) as Task, policy: JSON.parse(run.policy_json) as unknown,
        policyPath: run.policy_path, workspace: run.workspace, leaseMs: run.lease_ms };
    });
  }

  heartbeat(lease: Lease): 'active' | 'cancel' | 'stale' {
    return this.transaction(now => {
      const row = this.current(lease, 'running', now);
      if (!row) return 'stale';
      const run = this.requireRun(row.run_id);
      this.run('UPDATE attempts SET heartbeat_at=?, expires_at=? WHERE id=?', now,
        Math.min(row.deadline_at!, now + run.lease_ms), row.id);
      return run.cancelled_at === null ? 'active' : 'cancel';
    });
  }

  seal(lease: Lease, receipt: Receipt): 'sealed' | 'duplicate' | 'stale' {
    return this.transaction(now => {
      const known = this.get<AttemptRow>('SELECT * FROM attempts WHERE id=? AND fence=?', lease.id, lease.fence);
      if (known?.report_hash) return known.report_hash === receipt.hash ? 'duplicate' : 'stale';
      const row = this.current(lease, 'running', now);
      if (!row) return 'stale';
      const run = this.requireRun(row.run_id);
      const cancelled = run.cancelled_at !== null && receipt.outcome !== 'unresolved';
      const outcome = cancelled ? 'cancelled' : receipt.outcome;
      const reason = cancelled ? 'cancelled_before_report' : receipt.reason;
      this.run(`UPDATE attempts SET phase='reported', report_hash=?, report_bytes=?, outcome=?, reason=? WHERE id=?`,
        receipt.hash, receipt.bytes, outcome, reason, row.id);
      this.transition(this.requireTask(row), 'reported', null, now);
      this.event(now, row.run_id, 'attempt.reported', row.task_id, row.id, { fence: row.fence, outcome, hash: receipt.hash });
      return 'sealed';
    });
  }

  finalize(lease: Lease, validatedHash: string | null): boolean {
    return this.transaction(now => {
      const row = this.current(lease, 'reported');
      if (!row) return false;
      const task = this.requireTask(row);
      const run = this.requireRun(row.run_id);
      if (row.report_hash !== validatedHash) {
        this.end(row, 'quarantined', 'unresolved', 'artifact_integrity_failed', now);
        this.transition(task, 'blocked', 'artifact_integrity_failed', now);
      } else if (row.outcome === 'unresolved') {
        this.end(row, 'quarantined', 'unresolved', row.reason!, now);
        this.transition(task, 'blocked', row.reason, now);
      } else {
        this.end(row, 'finished', row.outcome!, row.reason!, now);
        if (row.outcome === 'passed') this.transition(task, 'passed', null, now);
        else if (row.outcome === 'cancelled') this.transition(task, 'cancelled', row.reason, now);
        else if (row.outcome === 'blocked_auth' || row.outcome === 'blocked_capacity' || row.outcome === 'blocked_local') {
          this.transition(task, run.cancelled_at === null ? 'blocked' : 'cancelled', row.outcome === 'blocked_local' ? row.reason : row.outcome, now);
        } else if (run.cancelled_at !== null) this.transition(task, 'cancelled', 'run_cancelled', now);
        else this.retry(task, run, row.reason!, now);
      }
      this.propagate(row.run_id, now);
      return true;
    });
  }

  expire() {
    this.transaction(now => {
      for (const row of this.all<AttemptRow>(`SELECT * FROM attempts WHERE phase IN ('leased','running') AND expires_at <= ?`, now)) {
        const task = this.requireTask(row);
        const run = this.requireRun(row.run_id);
        if (row.phase === 'running') {
          this.end(row, 'quarantined', 'unresolved', 'worker_lost_unconfirmed', now);
          this.transition(task, 'blocked', 'worker_lost_unconfirmed', now);
        } else {
          this.end(row, 'expired', 'timed_out', 'launch_lease_expired', now);
          if (run.cancelled_at !== null) this.transition(task, 'cancelled', 'run_cancelled', now);
          else this.retry(task, run, 'launch_lease_expired', now);
        }
        this.propagate(row.run_id, now);
      }
    });
  }

  cancel(runId: string): boolean {
    return this.transaction(now => this.cancelRun(runId, now, false));
  }

  stopAll() {
    return this.transaction(now => this.all<{ id: string }>('SELECT id FROM runs ORDER BY created_at')
      .filter(run => this.cancelRun(run.id, now, true)).map(run => run.id));
  }

  cancellingRuns() {
    return this.all<{ id: string }>(`SELECT id FROM runs r WHERE cancelled_at IS NOT NULL
      AND EXISTS (SELECT 1 FROM attempts a WHERE a.run_id=r.id AND a.phase IN ${active})`).map(run => run.id);
  }

  private cancelRun(runId: string, now: number, emergency: boolean) {
    const run = this.requireRun(runId);
    if (run.cancelled_at !== null) return false;
    const tasks = this.all<TaskRow>('SELECT * FROM tasks WHERE run_id=? AND current=1', runId);
    if (tasks.every(task => ['passed','failed','cancelled','skipped'].includes(task.state))) return false;
    this.run('UPDATE runs SET cancelled_at=? WHERE id=?', now, runId);
    this.event(now, runId, 'run.cancel_requested', null, null, { emergency });
    for (const task of tasks) {
      if (task.state === 'pending' || task.state === 'retry_wait' || (task.state === 'blocked' && this.providerBlocked(task))) {
        this.transition(task, 'cancelled', 'run_cancelled', now);
      } else if (task.state === 'leased') {
        const attempt = this.get<AttemptRow>('SELECT * FROM attempts WHERE run_id=? AND task_id=? AND fence=?', runId, task.id, task.fence)!;
        this.end(attempt, 'finished', 'cancelled', 'cancelled_before_launch', now);
        this.transition(task, 'cancelled', 'cancelled_before_launch', now);
      }
    }
    return true;
  }

  pause(runId: string, forRevision = false): boolean {
    return this.transaction(now => {
      const run = this.requireRun(runId);
      if (run.cancelled_at !== null || run.paused_at !== null) return false;
      const unfinished = this.get<{ count: number }>(`SELECT count(*) AS count FROM tasks WHERE run_id=? AND current=1
        AND state NOT IN ('passed','failed','cancelled','skipped')`, runId)!.count;
      if (!unfinished && !forRevision) return false;
      this.run('UPDATE runs SET paused_at=? WHERE id=?', now, runId);
      this.event(now, runId, 'run.paused', null, null, { forRevision });
      return true;
    });
  }

  resume(runId: string): number {
    return this.transaction(now => {
      const run = this.requireRun(runId);
      if (run.cancelled_at !== null) return 0;
      const blocked = this.all<TaskRow>("SELECT * FROM tasks WHERE run_id=? AND current=1 AND state='blocked'", runId).filter(task => this.providerBlocked(task));
      for (const task of blocked) {
        this.run('UPDATE tasks SET due_at=? WHERE run_id=? AND id=?', now, runId, task.id);
        this.transition(task, 'pending', null, now);
      }
      if (run.paused_at !== null) this.run('UPDATE runs SET paused_at=NULL WHERE id=?', runId);
      if (blocked.length || run.paused_at !== null) this.event(now, runId, 'run.resumed', null, null, { tasks: blocked.map(task => task.id) });
      return blocked.length;
    });
  }

  recoveryRows() {
    return this.all<AttemptRow>("SELECT * FROM attempts WHERE phase IN ('running','reported') ORDER BY claimed_at");
  }

  runs(before: number = Number.MAX_SAFE_INTEGER) {
    return this.all<{ id: string; created_at: number; ordinal: number }>(
      'SELECT id,created_at,rowid AS ordinal FROM runs WHERE rowid < ? ORDER BY rowid DESC LIMIT 50', before);
  }

  graph(runId: string) {
    this.requireRun(runId);
    return this.all<Pick<TaskRow, 'id' | 'task_json'>>('SELECT id,task_json FROM tasks WHERE run_id=? AND current=1 ORDER BY ordinal', runId)
      .map(row => {
        const task = JSON.parse(row.task_json) as Task;
        return { id: row.id, goal: task.goal, workload: task.workload, timeoutMs: task.timeoutMs,
          dependsOn: this.all<{ dependency_id: string }>('SELECT dependency_id FROM dependencies WHERE run_id=? AND task_id=? ORDER BY dependency_id', runId, row.id).map(item => item.dependency_id) };
      });
  }

  taskEnvelope(row: AttemptRow): Task {
    const snapshot = this.get<{ plan_json: string }>('SELECT plan_json FROM plan_revisions WHERE run_id=? AND revision=?', row.run_id, row.plan_revision);
    const task = snapshot && (JSON.parse(snapshot.plan_json) as Plan).tasks.find(entry => entry.task.id === row.task_id);
    if (!task) throw new Error('Attempt revision is missing its task envelope');
    return task.task;
  }

  readyTasks(runId: string, resources: 'any' | 'available' | 'recoverable') {
    const filter = resources === 'available' ? availableResources : resources === 'recoverable' ? noQuarantinedResources : '';
    return this.all<Pick<TaskRow, 'id' | 'adapter' | 'due_at'>>(`SELECT t.id,t.adapter,t.due_at ${ready}
      ${filter} ORDER BY t.due_at, t.ordinal`, runId);
  }

  status(runId: string) {
    return this.transaction(() => {
      const run = this.requireRun(runId);
      const tasks = this.all<Pick<TaskRow, 'id' | 'state' | 'adapter' | 'fence' | 'failures' | 'due_at' | 'reason'>>(
        'SELECT id,state,adapter,fence,failures,due_at,reason FROM tasks WHERE run_id=? AND current=1 ORDER BY ordinal', runId);
      const attempts = this.all<AttemptRow>('SELECT * FROM attempts WHERE run_id=? ORDER BY claimed_at, rowid', runId);
      const inFlight = tasks.some(task => ['leased','running','reported'].includes(task.state));
      const waiting = tasks.some(task => ['pending','retry_wait'].includes(task.state));
      const blocked = tasks.some(task => task.state === 'blocked');
      let state: string;
      if (run.cancelled_at !== null) state = inFlight ? 'cancel_requested' : blocked ? 'unresolved' : 'cancelled';
      else if (inFlight) state = 'running';
      else if (tasks.every(task => task.state === 'passed')) state = 'passed';
      else if (run.paused_at !== null && (waiting || blocked)) state = 'paused';
      else if (blocked) state = 'blocked';
      else if (waiting) state = 'pending';
      else state = 'failed';
      return { version: 1, runId, state, inFlight, workspace: run.workspace, createdAt: run.created_at,
        cancelledAt: run.cancelled_at, pausedAt: run.paused_at, maxParallel: run.max_parallel,
        localOnly: this.localOnly(runId), tasks, attempts };
    }, false);
  }

  events(runId: string, after: number, limit = 1000) {
    this.requireRun(runId);
    return this.all<{ sequence: number; at: number; kind: string; task_id: string | null; attempt_id: string | null; detail: string }>(
      'SELECT sequence,at,kind,task_id,attempt_id,detail FROM events WHERE run_id=? AND sequence>? ORDER BY sequence LIMIT ?', runId, after, limit)
      .map(event => ({ ...event, detail: JSON.parse(event.detail) as unknown }));
  }

  operations(runId: string) {
    return this.transaction(() => {
      this.requireRun(runId);
      const resources = this.all<{ task: string; resource: string; attempt: string; phase: string }>(
        `SELECT a.task_id AS task, r.resource, a.id AS attempt, a.phase FROM attempts a JOIN task_resources r
        ON r.run_id=a.run_id AND r.task_id=a.task_id WHERE a.run_id=? AND a.phase IN ('leased','running','reported','quarantined')`, runId);
      const latest = this.get<{ sequence: number }>('SELECT max(sequence) AS sequence FROM events WHERE run_id=?', runId);
      const counters = this.all<{ kind: string; count: number }>('SELECT kind,count(*) AS count FROM events WHERE run_id=? GROUP BY kind', runId);
      const waits = this.all<{ task: string; readyAt: number }>(`SELECT d.task_id AS task,max(e.at) AS readyAt FROM dependencies d
        JOIN events e ON e.run_id=d.run_id AND e.task_id=d.dependency_id AND e.kind='task.passed'
        WHERE d.run_id=? GROUP BY d.task_id`, runId);
      return { resources, cursor: latest?.sequence ?? 0, counters, waits };
    }, false);
  }

  auditLogCleanup(runId: string, attempt: string, hash: string, stage: 'approved' | 'removed') {
    return this.transaction(now => {
      const row = this.get<AttemptRow>('SELECT * FROM attempts WHERE id=? AND run_id=?', attempt, runId);
      if (!row || (row.phase !== 'finished' && row.phase !== 'expired')) throw new InvalidInput('Expected a terminal owned attempt');
      const kind = 'log.cleanup_' + stage;
      const existing = this.get('SELECT 1 FROM events WHERE run_id=? AND attempt_id=? AND kind=? AND detail=?',
        runId, attempt, kind, JSON.stringify({ hash }));
      if (!existing) this.event(now, runId, kind, row.task_id, attempt, { hash });
    });
  }

  approvedLogCleanup(runId: string, attempt: string, hash: string) {
    return Boolean(this.get('SELECT 1 FROM events WHERE run_id=? AND attempt_id=? AND kind=? AND detail=?',
      runId, attempt, 'log.cleanup_approved', JSON.stringify({ hash })));
  }

  private activeCount(runId: string) {
    return this.get<{ count: number }>(`SELECT count(*) AS count FROM attempts WHERE run_id=? AND phase IN ${active}`, runId)!.count;
  }

  private current(lease: Lease, phase: Phase, now?: number): AttemptRow | undefined {
    const row = this.get<AttemptRow>(`SELECT a.* FROM attempts a JOIN tasks t ON t.run_id=a.run_id AND t.id=a.task_id
      WHERE a.id=? AND a.fence=? AND a.phase=? AND t.fence=a.fence AND t.state=a.phase`, lease.id, lease.fence, phase);
    return row && (now === undefined || row.expires_at > now) ? row : undefined;
  }

  private retry(task: TaskRow, run: RunRow, reason: string, now: number) {
    const failures = task.failures + 1;
    this.run('UPDATE tasks SET failures=? WHERE run_id=? AND id=?', failures, task.run_id, task.id);
    if (failures <= task.max_retries && retryReasons.has(reason)) {
      const dueAt = now + run.retry_base_ms * (2 ** (failures - 1));
      this.run('UPDATE tasks SET due_at=? WHERE run_id=? AND id=?', dueAt, task.run_id, task.id);
      this.transition(task, 'retry_wait', reason, now, { dueAt, retriesUsed: failures });
    } else this.transition(task, 'failed', reason, now);
  }

  private propagate(runId: string, now: number) {
    while (true) {
      const blocked = this.all<TaskRow>(`SELECT t.* FROM tasks t WHERE t.run_id=? AND t.current=1 AND t.state IN ('pending','retry_wait')
        AND EXISTS (SELECT 1 FROM dependencies d JOIN tasks p ON p.run_id=d.run_id AND p.id=d.dependency_id
          WHERE d.run_id=t.run_id AND d.task_id=t.id AND p.state IN ('failed','cancelled','skipped'))`, runId);
      if (!blocked.length) return;
      for (const task of blocked) this.transition(task, 'skipped', 'dependency_unsatisfied', now);
    }
  }

  private providerBlocked(task: TaskRow) {
    return task.reason === 'blocked_auth' || task.reason === 'blocked_capacity'
      || (task.reason?.startsWith('local_') && !task.reason.endsWith('_unconfirmed') && task.adapter === 'ollama');
  }

  private transition(task: TaskRow, state: TaskState, reason: string | null, now: number, detail = {}) {
    if (!states[task.state].includes(state)) throw new Error(`Invalid task transition ${task.state} to ${state}`);
    const updated = this.run('UPDATE tasks SET state=?, reason=? WHERE run_id=? AND id=? AND state=?',
      state, reason, task.run_id, task.id, task.state);
    if (updated.changes !== 1) throw new Error('Task changed during a transition');
    this.event(now, task.run_id, `task.${state}`, task.id, null, { from: task.state, reason, ...detail });
  }

  private end(row: AttemptRow, phase: Phase, outcome: Outcome, reason: string, now: number) {
    this.run('UPDATE attempts SET phase=?, outcome=?, reason=?, ended_at=? WHERE id=?', phase, outcome, reason, now, row.id);
    this.event(now, row.run_id, `attempt.${phase}`, row.task_id, row.id, { outcome, reason, fence: row.fence });
  }

  private event(now: number, runId: string, kind: string, taskId: string | null, attemptId: string | null, detail: unknown) {
    this.run('INSERT INTO events (run_id, task_id, attempt_id, kind, at, detail) VALUES (?,?,?,?,?,?)',
      runId, taskId, attemptId, kind, now, JSON.stringify(detail));
  }

  private requireRun(id: string): RunRow {
    const run = this.get<RunRow>('SELECT * FROM runs WHERE id=?', id);
    if (!run) throw new InvalidInput(`Unknown run ${id}`);
    return run;
  }

  private requireTask(row: AttemptRow): TaskRow {
    const task = this.get<TaskRow>('SELECT * FROM tasks WHERE run_id=? AND id=?', row.run_id, row.task_id);
    if (!task) throw new Error('Attempt task is missing');
    return task;
  }

  private transaction<T>(operation: (now: number) => T, write = true): T {
    this.db.exec(write ? 'BEGIN IMMEDIATE' : 'BEGIN');
    try {
      const result = operation(this.clock());
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      if (this.db.isTransaction) this.db.exec('ROLLBACK');
      throw error;
    }
  }

  private get<T>(sql: string, ...args: (string | number | null)[]): T | undefined {
    return this.db.prepare(sql).get(...args) as T | undefined;
  }
  private all<T>(sql: string, ...args: (string | number | null)[]): T[] {
    return this.db.prepare(sql).all(...args) as T[];
  }
  private run(sql: string, ...args: (string | number | null)[]) { return this.db.prepare(sql).run(...args); }
}
