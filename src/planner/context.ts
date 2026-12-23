import type { Draft } from './draft.ts';
import type { Journal } from '../scheduler/journal.ts';
import { artifactPath } from '../scheduler/artifacts.ts';
import { InvalidInput } from '../contract.ts';

export function packet(draft: Draft, taskId: string, revision: number, journal?: Journal, runId?: string) {
  const task = draft.plan?.tasks.find(candidate => candidate.id === taskId);
  const intent = draft.intents[taskId];
  if (!task || !intent) throw new InvalidInput(`Unknown task ${taskId} in plan revision ${revision}`);
  const current = journal && runId && journal.revision(runId).revision === revision ? journal.status(runId) : undefined;
  const dependencyEvidence = task.dependsOn.map(id => {
    const state = current?.tasks.find(row => row.id === id);
    const attempt = state?.state === 'passed' ? current?.attempts.find(row => row.task_id === id && row.fence === state.fence
      && row.phase === 'finished' && row.outcome === 'passed') : undefined;
    return { taskId: id, state: state?.state, attemptId: attempt?.id, revision: attempt?.plan_revision, hash: attempt?.report_hash,
      artifact: attempt && journal ? artifactPath(journal.path, attempt.id) : undefined };
  });
  const earlierFailures = current?.attempts.filter(row => row.task_id === taskId && row.outcome !== 'passed' && row.reason)
    .slice(-5).map(row => ({ attemptId: row.id, revision: row.plan_revision, reason: row.reason, outcome: row.outcome })) ?? [];
  return { version: 1, revision, runId, base: draft.base, request: draft.request, taskId, goal: intent.goal,
    acceptance: intent.acceptance, readPaths: intent.readPaths, writePaths: task.writePaths, checks: task.checks,
    sources: draft.references.filter(source => intent.readPaths.includes(source.path)), dependencyEvidence, earlierFailures,
    restrictions: { protectedPaths: draft.plan!.protectedPaths, finalChecks: draft.scope.finalChecks,
      allowDelete: draft.scope.allowDelete, snapshot: 'committed', execution: 'declarative Git edits' } };
}
