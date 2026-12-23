import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { InvalidInput } from '../contract.ts';
import type { Journal } from '../scheduler/journal.ts';
import { digest, readCandidate } from './candidate.ts';
import type { Candidate } from './candidate.ts';
import { checkWriteScope, gitPath } from './plan.ts';
import type { GitPlan, GitTask } from './plan.ts';
import { assertOwnedPath } from './repository.ts';
import type { Git } from './repository.ts';
import { attemptDir, writeNewJson } from './state.ts';
import type { GitRun, IntegrationJournal } from './state.ts';
import { qualityCheck } from './verify.ts';
import type { QualityEvidence } from './verify.ts';

export type EvidencePointer = { file: string; hash: string };
export type RepairSource = { parent: string; runId: string; task: string; commit: string; failure: EvidencePointer; signature: string; reason: string };
type Frozen = { base: string; policy: string; files: { path: string; oid: string; mode: string }[]; baselines: QualityEvidence[] };
type Review = { task: string; commit: string; packetHash: string; reviewer: string; verdict: 'approved' | 'rejected'; notes: string };

export function evidencePointer(file: string): EvidencePointer { return { file, hash: digest(readFileSync(file)) }; }

export function readEvidence<T>(state: string, pointer: EvidencePointer): T {
  assertOwnedPath(state, pointer.file);
  const bytes = readFileSync(pointer.file);
  if (digest(bytes) !== pointer.hash) throw new Error('Quality evidence hash mismatch');
  return JSON.parse(bytes.toString('utf8')) as T;
}

export function freezeQuality(plan: GitPlan, git: Git, base: string, state: string, tree: string, approvedTaskChecks: string[] = []) {
  const policy = plan.quality!;
  const taskChecks = new Set([...approvedTaskChecks, ...plan.tasks.flatMap(task => task.checks)]);
  const stages = [['contract', policy.contractChecks], ['regression', plan.finalChecks],
    ...[...taskChecks].map(path => [`task-check:${path}`, [path]])] as [string, string[]][];
  const baseFiles = git.files(base);
  const paths = new Set([...policy.frozenPaths, ...stages.flatMap(([, checks]) => checks)]);
  const files = [...paths].map(path => {
    const entry = baseFiles.get(path);
    if (!entry) throw new InvalidInput(`Frozen quality file must be tracked at submission: ${path}`);
    return entry;
  });
  const baselines = stages.map(([id, checks]) => qualityCheck(git, base, tree, id, checks));
  const file = join(state, 'frozen-quality.json');
  writeNewJson(file, { base, policy: digest(JSON.stringify(policy)), files, baselines } satisfies Frozen);
  if (baselines.some(evidence => !evidence.covered || evidence.status === 'inconclusive' || evidence.skipped || evidence.todo)) {
    throw new InvalidInput('Quality baseline requires a completed test in each frozen check. See frozen-quality.json.');
  }
  return { pointer: evidencePointer(file), regression: baselines.find(evidence => evidence.id === 'regression')! };
}

export function runQuality(run: GitRun, git: Git, commit: string, tree: string, id: string, checks: string[]) {
  if (!run.frozen) throw new Error('Quality run has no frozen manifest');
  const frozen = readEvidence<Frozen>(run.state, run.frozen);
  if (frozen.base !== run.base || frozen.policy !== digest(JSON.stringify(run.plan.quality))) throw new Error('Frozen quality policy changed');
  const files = git.files(commit);
  for (const entry of frozen.files) {
    const actual = files.get(entry.path);
    if (actual?.oid !== entry.oid || actual.mode !== entry.mode) throw new InvalidInput(`Frozen check input changed: ${entry.path}`);
  }
  if (id.startsWith('task:')) {
    const baselines = checks.map(path => frozen.baselines.find(evidence => evidence.id === `task-check:${path}`));
    if (baselines.every(evidence => evidence !== undefined)) {
      const coverage = baselines.flatMap(evidence => evidence.coverage).sort();
      const failureDetails = baselines.flatMap(evidence => evidence.failureDetails).sort();
      return qualityCheck(git, commit, tree, id, checks, { coverage, failureDetails });
    }
  }
  const baseline = frozen.baselines.find(evidence => evidence.id === id);
  if (!baseline || JSON.stringify(baseline.checks) !== JSON.stringify(checks)) throw new Error(`Frozen checks changed for ${id}`);
  return qualityCheck(git, commit, tree, id, checks, baseline);
}

export function reviewPacket(run: GitRun, git: Git, task: GitTask, candidate: Candidate, check: EvidencePointer) {
  if (!run.plan.quality || !run.frozen) throw new InvalidInput('Review requires a quality-enabled Git plan');
  const diff = git.git(['diff', '--no-ext-diff', '--no-textconv', '--no-renames', candidate.base, candidate.commit, '--']).stdout;
  if (diff.length > 256 * 1024) throw new InvalidInput('Candidate diff exceeds the 256 KiB review limit');
  const packet = { version: 1, runId: run.runId, revision: run.revision ?? 1, task: task.id,
    requirements: run.plan.quality.requirements, base: candidate.base, commit: candidate.commit, diff: diff.toString('utf8'),
    frozen: run.frozen, check, repair: run.repair };
  return { ...packet, packetHash: digest(JSON.stringify(packet)) };
}

export function parseReview(value: unknown, packet: ReturnType<typeof reviewPacket>): Review {
  const review = value as Partial<Review> | null;
  if (!review || Object.keys(review).length !== 6 || review.task !== packet.task || review.commit !== packet.commit
    || review.packetHash !== packet.packetHash || (review.verdict !== 'approved' && review.verdict !== 'rejected')
    || typeof review.reviewer !== 'string' || !review.reviewer.trim() || review.reviewer.length > 128
    || typeof review.notes !== 'string' || !review.notes.trim() || review.notes.length > 4000) {
    throw new InvalidInput('Review must identify the exact packet and commit, reviewer, verdict, and findings');
  }
  return { task: review.task, commit: review.commit, packetHash: review.packetHash, reviewer: review.reviewer,
    verdict: review.verdict, notes: review.notes };
}

export function failedQuality(run: GitRun, git: Git, scheduler: Journal, db: IntegrationJournal, task: GitTask) {
  const gate = db.gate();
  if (gate) {
    if (gate.verdict !== 'failed') throw new InvalidInput('A passing gate is ineligible for repair');
    const failure = JSON.parse(gate.evidence) as EvidencePointer;
    const evidence = readEvidence<{ commit: string; verdict: string; stages: QualityEvidence[] }>(run.state, failure);
    if (evidence.commit !== gate.commit || evidence.verdict !== gate.verdict) throw new Error('Repair evidence disagrees with integration gate');
    return { commit: gate.commit, failure, stages: evidence.stages };
  }
  const status = scheduler.status(run.runId);
  const current = status.tasks.find(item => item.id === task.id);
  const row = status.attempts.find(item => item.task_id === task.id && item.fence === current?.fence);
  if (current?.state !== 'failed' || row?.phase !== 'finished' || !row.report_hash) {
    throw new InvalidInput('Repair requires a current failed task check or integrated gate');
  }
  const candidate = readCandidate(run, git, task, row);
  const failure = evidencePointer(join(attemptDir(run.state, row.id), 'verification.json'));
  const evidence = readEvidence<QualityEvidence>(run.state, failure);
  const artifact = readEvidence<{ report: { checks: { process?: { stdout?: string } }[] } }>(run.state,
    { file: join(`${scheduler.path}.artifacts`, `${row.id}.json`), hash: row.report_hash });
  if (evidence.commit !== candidate.commit || artifact.report.checks[0]?.process?.stdout?.trim() !== `rejected ${candidate.commit} ${failure.hash}`) {
    throw new Error('Repair evidence is missing its independent check receipt');
  }
  return { commit: candidate.commit, failure, stages: [evidence] };
}

export function diagnosis(run: GitRun, git: Git, scheduler: Journal, db: IntegrationJournal, task: GitTask) {
  if (!run.plan.quality) throw new InvalidInput('Repair requires a quality-enabled Git plan');
  const failed = failedQuality(run, git, scheduler, db, task);
  const stages = failed.stages.filter(stage => stage.status !== 'passed');
  const repairable = stages.length > 0 && stages.every(stage => stage.classification === 'deterministic' && stage.failures.length > 0);
  const signature = digest(JSON.stringify(stages.map(stage => [stage.id, stage.classification, stage.failures])));
  return { ...failed, task: task.id, repairable, signature };
}

export function applyRepair(run: GitRun, git: Git, task: GitTask, failed: ReturnType<typeof diagnosis>, value: unknown) {
  const proposal = value as { commit?: unknown; evidenceHash?: unknown; reason?: unknown; edits?: unknown } | null;
  if (!proposal || Object.keys(proposal).length !== 4 || proposal.commit !== failed.commit || proposal.evidenceHash !== failed.failure.hash
    || typeof proposal.reason !== 'string' || !proposal.reason.trim() || proposal.reason.length > 4000
    || !Array.isArray(proposal.edits) || proposal.edits.length < 1 || proposal.edits.length > task.edits.length) {
    throw new InvalidInput('Repair requires exact failed commit, evidence hash, reason, and scoped replacement edits');
  }
  const edits = structuredClone(task.edits);
  const changed = new Set<string>();
  const files = git.files(failed.commit);
  for (const row of proposal.edits) {
    if (!row || Object.keys(row).length !== 3) throw new InvalidInput('Repair edit must include path, before, and after');
    const path = gitPath(row.path);
    checkWriteScope(task, run.plan.protectedPaths, path);
    const edit = edits.find(item => item.path === path);
    const file = files.get(path);
    const current = file ? new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(git.git(['cat-file', 'blob', file.oid]).stdout) : null;
    if (!edit || changed.has(path) || edit.after !== current || row.before !== current || current === row.after
      || (row.after !== null && (typeof row.after !== 'string' || row.after.includes('\0') || Buffer.byteLength(row.after) > 128 * 1024))
      || (current === null) !== (row.after === null)) {
      throw new InvalidInput(`Repair edit does not match the failed content or changes the approved file operation: ${path}`);
    }
    changed.add(path);
    edit.after = row.after;
  }
  const updated = edits.filter(edit => edit.before !== edit.after);
  if (!updated.length) throw new InvalidInput('Repair must keep an implementation change');
  const plan = { ...run.plan, tasks: run.plan.tasks.map(item => item.id === task.id ? { ...task, edits: updated } : item) };
  return { plan, reason: proposal.reason };
}
