import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Journal } from '../scheduler/journal.ts';
import { acceptedCandidates, dependencyBase, digest } from './candidate.ts';
import { assertOwnedPath, Git, GitConflict } from './repository.ts';
import type { Gate, GitRun, IntegrationJournal, Promotion, Publication } from './state.ts';
import { writeNewJson } from './state.ts';
import { verifyChecks } from './verify.ts';
import { evidencePointer, parseReview, readEvidence, reviewPacket, runQuality } from './quality.ts';
import { attemptDir } from './state.ts';

class PublicationApprovalRequired extends Error {}

export function publication(run: GitRun, gate: Gate): Publication {
  return { revision: run.revision ?? 1, ref: run.branch, base: run.base, commit: gate.commit, evidence: gate.evidence };
}

export function publish(run: GitRun, git: Git, db: IntegrationJournal, intent: Promotion, afterRef?: () => void) {
  if (intent.ref !== run.branch || intent.old_oid !== '0'.repeat(run.base.length)) throw new Error('Invalid publication intent');
  db.complete(intent, () => {
    const current = git.readRef(run.branch);
    if (current === intent.new_oid) return;
    if (current !== null || intent.done) throw new Error('Run-owned branch does not match the journal');
    if (git.sourceHead(run.repository) !== run.base) throw new Error('Owner HEAD changed before publication');
    if (run.plan.quality) {
      const gate = db.gate();
      if (!gate || gate.commit !== intent.new_oid || gate.verdict !== 'passed' || !db.canPublish(publication(run, gate))) {
        throw new PublicationApprovalRequired();
      }
      readEvidence(run.state, JSON.parse(gate.evidence));
    }
    git.createRef(run.branch, intent.new_oid);
    afterRef?.();
  });
}

export function integrate(run: GitRun, scheduler: Journal, db: IntegrationJournal, git: Git, afterRef?: () => void) {
  const revision = run.revision ?? 1;
  const candidates = acceptedCandidates(run, scheduler, git);
  if (run.plan.quality) {
    const pending = [];
    const rejected = [];
    for (const task of run.plan.tasks) {
      const candidate = candidates.get(task.id)!;
      const check = evidencePointer(join(attemptDir(run.state, candidate.attempt), 'verification.json'));
      const packet = reviewPacket(run, git, task, candidate, check);
      const receipt = db.review(packet.packetHash);
      if (!receipt) pending.push(task.id);
      else if (parseReview(JSON.parse(receipt), packet).verdict === 'rejected') rejected.push(task.id);
    }
    if (rejected.length || pending.length) return { state: rejected.length ? 'review_rejected' : 'review_required', pending, rejected };
  }
  db.beginIntegration(revision, () => {
    const status = scheduler.status(run.runId);
    return status.state === 'passed' && status.pausedAt === null && scheduler.revision(run.runId).revision === revision;
  });
  const recorded = db.steps();
  let head = run.base;
  for (const [ordinal, task] of run.plan.tasks.entries()) {
    const candidate = candidates.get(task.id)!;
    if (candidate.base !== dependencyBase(run, git, task, candidates)) throw new Error('Task dependency snapshot changed');
    let step = recorded[ordinal];
    if (step) {
      if (step.before_oid !== head || step.candidate !== candidate.commit || step.task_id !== task.id) {
        throw new Error('Recorded integration step does not match candidate ancestry');
      }
    } else {
      const message = `Rivytt integration ${ordinal + 1}: ${task.id}`;
      try {
        const merged = git.merge(head, candidate.commit, message);
        git.checkDelta(head, merged, task, run.plan.protectedPaths);
        step = db.append({ ordinal, task_id: task.id, before_oid: head, candidate: candidate.commit, merged, conflict: null }, run.base);
      } catch (error) {
        if (!(error instanceof GitConflict)) throw error;
        step = db.append({ ordinal, task_id: task.id, before_oid: head, candidate: candidate.commit,
          merged: null, conflict: error.detail }, run.base);
      }
    }
    if (step.conflict !== null) return { state: 'merge_conflict', step };
    head = step.merged!;
  }

  let gate = db.gate();
  if (!gate) {
    const directory = join(run.state, 'final', randomUUID());
    assertOwnedPath(run.state, directory);
    mkdirSync(directory, { recursive: true });
    const tree = join(directory, 'tree');
    git.worktree(head, tree);
    let evidence;
    if (run.plan.quality) {
      const contract = runQuality(run, git, head, tree, 'contract', run.plan.quality.contractChecks);
      const regression = runQuality(run, git, head, tree, 'regression', run.plan.finalChecks);
      evidence = { ...regression, status: contract.verdict === 'passed' ? regression.status : contract.status,
        verdict: contract.verdict === 'passed' ? regression.verdict : 'failed' as const, stages: [contract, regression] };
    } else evidence = verifyChecks(git, head, tree, run.plan.finalChecks);
    const file = join(directory, 'verification.json');
    writeNewJson(file, evidence);
    gate = db.recordGate(head, evidence.verdict, JSON.stringify({ file, hash: digest(readFileSync(file)) }));
  }
  if (gate.commit !== head) throw new Error('Regression evidence refers to a different commit');
  const source = JSON.parse(gate.evidence) as { file: string; hash: string };
  const evidence = readEvidence<{ commit: string; verdict: string; exitCode: number; tests: number; passed: number }>(run.state, source);
  if (evidence.commit !== head || evidence.verdict !== gate.verdict) {
    throw new Error('Regression evidence integrity check failed');
  }
  if (gate.verdict !== 'passed') return { state: 'regression_failed', commit: head, evidence: source.file };
  if (evidence.exitCode !== 0 || evidence.tests < 1 || evidence.tests !== evidence.passed) throw new Error('Missing passing regression evidence');
  const binding = publication(run, gate);
  const approvalRequired = () => ({ state: 'approval_required', commit: head, evidence: source.file,
    approval: { action: 'publish_private_ref', ...binding, lastDecision: db.decision(binding) } });
  if (git.readRef(run.branch) === null) {
    if (git.sourceHead(run.repository) !== run.base) return { state: 'stale_base', commit: head, evidence: source.file };
    if (run.plan.quality && !db.canPublish(binding)) return approvalRequired();
  }
  let intent = db.promotion();
  if (!intent) {
    if (git.sourceHead(run.repository) !== run.base) return { state: 'stale_base', commit: head, evidence: source.file };
    intent = db.intend(run.branch, head, () => git.readRef(run.branch));
  }
  if (intent.new_oid !== head) throw new Error('Publication is for a different candidate');
  if (git.readRef(run.branch) === null && git.sourceHead(run.repository) !== run.base) {
    return { state: 'stale_base', commit: head, evidence: source.file };
  }
  try { publish(run, git, db, intent, afterRef); }
  catch (error) {
    if (error instanceof PublicationApprovalRequired) return approvalRequired();
    throw error;
  }
  return { state: 'passed', branch: run.branch, commit: head, evidence: source.file };
}
