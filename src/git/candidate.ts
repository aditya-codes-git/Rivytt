import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readArtifact } from '../scheduler/artifacts.ts';
import type { AttemptRow, Journal } from '../scheduler/journal.ts';
import type { GitTask } from './plan.ts';
import { Git, oid } from './repository.ts';
import { attemptDir, schedulerDb } from './state.ts';
import type { GitRun } from './state.ts';

export type Candidate = { attempt: string; fence: number; task: string; base: string; commit: string };
export const digest = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex');

export function readCandidate(run: GitRun, git: Git, task: GitTask, row: AttemptRow): Candidate {
  const dir = attemptDir(run.state, row.id);
  const candidate = JSON.parse(readFileSync(join(dir, 'candidate.json'), 'utf8')) as Candidate;
  if (candidate.task !== task.id || candidate.attempt !== row.id || candidate.fence !== row.fence
    || git.readRef(`refs/rivytt/candidates/${row.id}`) !== oid(candidate.commit)) throw new Error('Candidate provenance mismatch');
  git.checkCandidate(oid(candidate.base), candidate.commit, task, run.plan.protectedPaths);
  return candidate;
}

export function acceptedCandidates(run: GitRun, journal: Journal, git: Git, taskIds?: ReadonlySet<string>) {
  const view = journal.status(run.runId);
  const found = new Map<string, Candidate>();
  for (const task of run.plan.tasks) {
    if (taskIds && !taskIds.has(task.id)) continue;
    const status = view.tasks.find(item => item.id === task.id);
    const row = view.attempts.find(attempt => attempt.task_id === task.id && attempt.fence === status?.fence);
    if (status?.state !== 'passed' || row?.phase !== 'finished' || row.outcome !== 'passed') throw new Error(`Task ${task.id} is not verified`);
    const candidate = readCandidate(run, git, task, row);
    const receipt = readArtifact(schedulerDb(run.state), row, journal.taskEnvelope(row));
    if (!receipt || receipt.hash !== row.report_hash) throw new Error(`Scheduler evidence changed for ${task.id}`);
    const path = join(attemptDir(run.state, row.id), 'verification.json');
    const bytes = readFileSync(path);
    const evidence = JSON.parse(bytes.toString('utf8'));
    if (evidence.commit !== candidate.commit || evidence.verdict !== 'passed' || evidence.exitCode !== 0
      || evidence.tests < 1 || evidence.passed !== evidence.tests) throw new Error(`Verification evidence mismatch for ${task.id}`);
    const artifact = JSON.parse(readFileSync(join(`${schedulerDb(run.state)}.artifacts`, `${row.id}.json`), 'utf8'));
    const marker = `verified ${candidate.commit} ${digest(bytes)}`;
    if (artifact.report.checks[0]?.process?.stdout?.trim() !== marker) throw new Error(`Verification receipt mismatch for ${task.id}`);
    found.set(task.id, candidate);
  }
  return found;
}

export function dependencyIds(run: GitRun, task: GitTask) {
  const found = new Set<string>();
  const visit = (id: string) => {
    if (found.has(id)) return;
    found.add(id);
    for (const dependency of run.plan.tasks.find(item => item.id === id)!.dependsOn) visit(dependency);
  };
  for (const dependency of task.dependsOn) visit(dependency);
  return found;
}

export function dependencyBase(run: GitRun, git: Git, task: GitTask, candidates: ReadonlyMap<string, Candidate>) {
  const deps = dependencyIds(run, task);
  let head = run.base;
  for (const dependency of run.plan.tasks.filter(item => deps.has(item.id))) {
    const candidate = candidates.get(dependency.id);
    if (!candidate) throw new Error(`Missing dependency candidate ${dependency.id}`);
    const after = git.merge(head, candidate.commit, `Rivytt dependency ${dependency.id} for ${task.id}`);
    git.checkDelta(head, after, dependency, run.plan.protectedPaths);
    head = after;
  }
  return head;
}
