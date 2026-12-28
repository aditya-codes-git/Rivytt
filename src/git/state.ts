import { closeSync, fsyncSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { join, relative } from 'node:path';
import type { GitPlan } from './plan.ts';
import { Journal } from '../scheduler/journal.ts';
import type { Draft } from '../planner/draft.ts';
import type { EvidencePointer, RepairSource } from './quality.ts';
import { InvalidInput } from '../contract.ts';

export type GitRun = { version: 1; browserCheck?: string; state: string; repository: string; sourceRef: string | null; base: string; git: string;
  stamp: string; branch: string; runId: string; plan: GitPlan; revision?: number; frozen?: EvidencePointer; repair?: RepairSource };
export type Step = { ordinal: number; task_id: string; before_oid: string; candidate: string; merged: string | null; conflict: string | null };
export type Gate = { commit: string; verdict: 'passed' | 'failed'; evidence: string };
export type Promotion = { ref: string; old_oid: string; new_oid: string; done: number };
export type Publication = { revision: number; ref: string; base: string; commit: string; evidence: string };
export class GitCancelled extends Error {}

export const schedulerDb = (state: string) => join(state, 'tasks.sqlite');
export const attemptDir = (state: string, attemptId: string) => {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(attemptId)) throw new Error('Invalid Git attempt identifier');
  return join(state, 'attempts', attemptId);
};

export function writeNewJson(path: string, value: unknown) {
  const file = openSync(path, 'wx', 0o600);
  try { writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`); fsyncSync(file); }
  finally { closeSync(file); }
}

export function readGitRun(state: string): GitRun {
  const run = JSON.parse(readFileSync(join(state, 'run.json'), 'utf8')) as GitRun;
  if (run.version !== 1 || relative(run.state, state) !== '' || !/^refs\/heads\/rivytt\/[0-9a-f-]{36}$/.test(run.branch)) {
    throw new Error('Invalid or moved Git run directory');
  }
  const journal = new Journal(schedulerDb(state));
  try {
    const revision = journal.revision(run.runId);
    const metadata = revision.metadata as Draft | null;
    if (metadata && (!metadata.plan || metadata.base !== run.base)) throw new Error('Git plan revision has the wrong base');
    return { ...run, revision: revision.revision, plan: metadata?.plan ?? run.plan };
  } finally { journal.close(); }
}

export class IntegrationJournal {
  private readonly db: DatabaseSync;

  constructor(state: string) {
    this.db = new DatabaseSync(join(state, 'integration.sqlite'), { timeout: 5000 });
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
      CREATE TABLE IF NOT EXISTS steps(ordinal INTEGER PRIMARY KEY, task_id TEXT NOT NULL UNIQUE, before_oid TEXT NOT NULL,
        candidate TEXT NOT NULL, merged TEXT, conflict TEXT, CHECK ((merged IS NULL) <> (conflict IS NULL))) STRICT;
      CREATE TABLE IF NOT EXISTS gate(id INTEGER PRIMARY KEY CHECK(id=1), commit_oid TEXT NOT NULL,
        verdict TEXT NOT NULL CHECK(verdict IN ('passed','failed')), evidence TEXT NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS promotion(id INTEGER PRIMARY KEY CHECK(id=1), ref TEXT NOT NULL,
        old_oid TEXT NOT NULL, new_oid TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0 CHECK(done IN (0,1))) STRICT;
      CREATE TABLE IF NOT EXISTS cancellation(id INTEGER PRIMARY KEY CHECK(id=1), at INTEGER NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS integration_start(id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS quality_reviews(packet_hash TEXT PRIMARY KEY, receipt TEXT NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS quality_successor(id INTEGER PRIMARY KEY CHECK(id=1), directory TEXT NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS publication_decisions(sequence INTEGER PRIMARY KEY, binding TEXT NOT NULL,
        decision TEXT NOT NULL CHECK(decision IN ('approved','rejected')), at INTEGER NOT NULL, expires INTEGER NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS publication_restore(id INTEGER PRIMARY KEY CHECK(id=1), at INTEGER NOT NULL, sequence INTEGER NOT NULL) STRICT;`);
  }

  close() { this.db.close(); }

  decisions() {
    const rows = this.db.prepare('SELECT * FROM publication_decisions ORDER BY sequence').all() as unknown as
      { sequence: number; binding: string; decision: string; at: number; expires: number }[];
    return rows.map(row => ({
      ...row, binding: JSON.parse(String(row.binding)) as Publication,
    }));
  }

  decision(binding: Publication) {
    return this.db.prepare('SELECT sequence,decision,at,expires FROM publication_decisions WHERE binding=? ORDER BY sequence DESC LIMIT 1')
      .get(JSON.stringify(binding)) as { sequence: number; decision: 'approved' | 'rejected'; at: number; expires: number } | undefined;
  }

  restoreBarrier() { return this.db.prepare('SELECT at,sequence FROM publication_restore WHERE id=1').get() as { at: number; sequence: number } | undefined; }

  requireFreshPublicationAfterRestore() {
    this.transaction(() => {
      this.db.prepare('INSERT OR REPLACE INTO publication_restore SELECT 1,?,coalesce(max(sequence),0) FROM publication_decisions').run(Date.now());
    });
  }

  canPublish(binding: Publication) {
    const decision = this.decision(binding);
    return decision?.decision === 'approved' && decision.sequence > (this.restoreBarrier()?.sequence ?? 0) && decision.expires > Date.now();
  }

  decide(binding: Publication, decision: 'approved' | 'rejected', verify: () => boolean) {
    return this.transaction(() => {
      if (this.isCancelled() || this.promotion()?.done || !verify()) throw new InvalidInput('Publication is cancelled, complete, or stale');
      const gate = this.gate();
      if (gate?.verdict !== 'passed' || gate.commit !== binding.commit || gate.evidence !== binding.evidence) {
        throw new InvalidInput('Current verified candidate does not match the approval');
      }
      const now = Date.now();
      const previous = this.decision(binding);
      if (previous?.decision === decision && previous.sequence > (this.restoreBarrier()?.sequence ?? 0) && previous.expires > now) return previous;
      const expires = now + 60 * 60 * 1000;
      this.db.prepare('INSERT INTO publication_decisions(binding,decision,at,expires) VALUES (?,?,?,?)')
        .run(JSON.stringify(binding), decision, now, expires);
      return { decision, at: now, expires };
    });
  }

  review(hash: string) {
    return this.db.prepare('SELECT receipt FROM quality_reviews WHERE packet_hash=?').get(hash)?.receipt as string | undefined;
  }

  recordReview(hash: string, receipt: string) {
    this.transaction(() => {
      if (this.isCancelled()) throw new InvalidInput('Cancelled run cannot accept a review');
      this.db.prepare('INSERT OR IGNORE INTO quality_reviews VALUES (?,?)').run(hash, receipt);
      if (this.review(hash) !== receipt) throw new InvalidInput('This review packet already has a decision');
    });
  }

  successor() { return this.db.prepare('SELECT directory FROM quality_successor WHERE id=1').get()?.directory as string | undefined; }

  recordSuccessor(directory: string, create: () => void) {
    this.transaction(() => {
      if (this.isCancelled() || this.promotion() || this.successor()) throw new InvalidInput('Run cannot open another repair');
      create();
      this.db.prepare('INSERT INTO quality_successor VALUES (1,?)').run(directory);
    });
  }

  steps() { return this.db.prepare('SELECT * FROM steps ORDER BY ordinal').all() as unknown as Step[]; }

  append(step: Step, base: string): Step {
    return this.transaction(() => {
      const previous = this.db.prepare('SELECT * FROM steps WHERE ordinal=?').get(step.ordinal) as unknown as Step | undefined;
      if (previous) {
        if (previous.task_id !== step.task_id || previous.before_oid !== step.before_oid || previous.candidate !== step.candidate
          || previous.merged !== step.merged || Boolean(previous.conflict) !== Boolean(step.conflict)) {
          throw new Error('Nonmatching integration replay');
        }
        return previous;
      }
      const tail = this.db.prepare('SELECT * FROM steps ORDER BY ordinal DESC LIMIT 1').get() as unknown as Step | undefined;
      if (step.ordinal !== (tail ? tail.ordinal + 1 : 0) || tail?.conflict || step.before_oid !== (tail?.merged ?? base)) {
        throw new Error('Integration order or merge parent changed');
      }
      this.db.prepare('INSERT INTO steps VALUES (?,?,?,?,?,?)').run(step.ordinal, step.task_id, step.before_oid,
        step.candidate, step.merged, step.conflict);
      return step;
    });
  }

  gate(): Gate | undefined {
    return this.db.prepare('SELECT commit_oid AS "commit",verdict,evidence FROM gate WHERE id=1').get() as unknown as Gate | undefined;
  }

  recordGate(commit: string, verdict: Gate['verdict'], evidence: string): Gate {
    return this.transaction(() => {
      this.db.prepare('INSERT OR IGNORE INTO gate VALUES (1,?,?,?)').run(commit, verdict, evidence);
      const existing = this.gate()!;
      if (existing.commit !== commit) throw new Error('Regression gate is for a different candidate');
      return existing;
    });
  }

  promotion(): Promotion | undefined {
    return this.db.prepare('SELECT ref,old_oid,new_oid,done FROM promotion WHERE id=1').get() as unknown as Promotion | undefined;
  }

  intend(ref: string, commit: string, readBranch: () => string | null): Promotion {
    return this.transaction(() => {
      if (this.isCancelled()) throw new GitCancelled('Git run cancelled');
      const gate = this.gate();
      if (gate?.verdict !== 'passed' || gate.commit !== commit) throw new Error('Missing passing regression evidence');
      if (!this.promotion()) {
        if (readBranch() !== null) throw new Error('Run-owned branch already exists without publication intent');
        this.db.prepare('INSERT INTO promotion (id,ref,old_oid,new_oid) VALUES (1,?,?,?)').run(ref, '0'.repeat(commit.length), commit);
      }
      const intent = this.promotion()!;
      if (intent.ref !== ref || intent.new_oid !== commit) throw new Error('Publication intent mismatch');
      return intent;
    });
  }

  complete(intent: Promotion, mutate: () => void) {
    this.transaction(() => {
      if (this.isCancelled()) throw new GitCancelled('Git run cancelled');
      const stored = this.promotion();
      if (!stored || stored.ref !== intent.ref || stored.old_oid !== intent.old_oid || stored.new_oid !== intent.new_oid) {
        throw new Error('Publication intent mismatch');
      }
      mutate();
      this.db.prepare('UPDATE promotion SET done=1 WHERE id=1').run();
    });
  }

  isCancelled() { return this.db.prepare('SELECT id FROM cancellation WHERE id=1').get() !== undefined; }

  beforeIntegration<T>(apply: () => T) {
    return this.transaction(() => {
      if (this.isCancelled() || this.steps().length || this.gate() || this.promotion()
        || this.db.prepare('SELECT id FROM integration_start WHERE id=1').get()) throw new Error('Revision is closed after integration starts or is cancelled');
      return apply();
    });
  }

  beginIntegration(revision: number, validate: () => boolean) {
    this.transaction(() => {
      if (this.isCancelled()) throw new GitCancelled('Git run cancelled');
      if (!validate()) throw new Error('Integration requires the current verified and unpaused revision');
      this.db.prepare('INSERT OR IGNORE INTO integration_start VALUES (1,?)').run(revision);
      if (this.db.prepare('SELECT revision FROM integration_start WHERE id=1').get()?.revision !== revision) throw new Error('Integration revision mismatch');
    });
  }

  cancel(readBranch: () => string | null) {
    return this.transaction(() => {
      if (readBranch() !== null || this.isCancelled() || this.successor()) return false;
      this.db.prepare('INSERT INTO cancellation VALUES (1,?)').run(Date.now());
      return true;
    });
  }

  private transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      if (this.db.isTransaction) this.db.exec('ROLLBACK');
      throw error;
    }
  }
}
