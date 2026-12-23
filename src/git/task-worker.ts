import { mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { Journal } from '../scheduler/journal.ts';
import { acceptedCandidates, dependencyBase, dependencyIds, digest, readCandidate } from './candidate.ts';
import { assertOwnedPath, Git } from './repository.ts';
import { attemptDir, readGitRun, schedulerDb, writeNewJson } from './state.ts';
import { verifyChecks } from './verify.ts';
import { runQuality } from './quality.ts';
import { packet } from '../planner/context.ts';
import type { Draft } from '../planner/draft.ts';

const [state, taskId, action] = process.argv.slice(2);
const run = readGitRun(realpathSync(state));
const id = process.env.RIVYTT_SCHEDULE_ATTEMPT_ID;
const fence = Number(process.env.RIVYTT_SCHEDULE_FENCE);
const task = run.plan.tasks.find(task => task.id === taskId);
if (!task || !id || process.env.RIVYTT_SCHEDULE_TASK_ID !== taskId || process.env.RIVYTT_SCHEDULE_RUN_ID !== run.runId) {
  throw new Error('Git worker must be attached to a scheduled attempt');
}
const journal = new Journal(schedulerDb(run.state));
try {
  const row = journal.status(run.runId).attempts.find(row => row.task_id === taskId && row.id === id && row.fence === fence);
  if (!row || row.phase !== 'running' || row.expires_at <= Date.now()) throw new Error('Git worker lease is stale');
  const git = new Git(run.state, run.git, run.stamp);
  const dir = attemptDir(run.state, id);
  const worktree = join(dir, 'tree');
  const dependencies = acceptedCandidates(run, journal, git, dependencyIds(run, task));
  const base = dependencyBase(run, git, task, dependencies);
  if (action === 'prepare') {
    const owner = join(run.state, 'attempts');
    assertOwnedPath(run.state, dir);
    mkdirSync(owner, { recursive: true });
    mkdirSync(dir);
    const revision = journal.revision(run.runId);
    if (revision.metadata) writeNewJson(join(dir, 'context.json'), packet(revision.metadata as Draft, task.id, revision.revision, journal, run.runId));
    if (run.repair) writeNewJson(join(dir, 'repair-source.json'), run.repair);
    const commit = git.edit(base, task, run.plan.protectedPaths, join(dir, 'candidate.index'));
    git.createRef(`refs/rivytt/candidates/${id}`, commit);
    git.worktree(commit, worktree);
    writeNewJson(join(dir, 'candidate.json'), { attempt: id, fence, task: taskId, base, commit });
    console.log(commit);
  } else if (action === 'verify') {
    const candidate = readCandidate(run, git, task, row);
    if (candidate.base !== base) throw new Error('Candidate uses a different dependency snapshot');
    const evidence = run.plan.quality ? runQuality(run, git, candidate.commit, worktree, `task:${task.id}`, task.checks)
      : verifyChecks(git, candidate.commit, worktree, task.checks);
    const file = join(dir, 'verification.json');
    writeNewJson(file, evidence);
    if (evidence.verdict !== 'passed') {
      if (run.plan.quality) console.log(`rejected ${candidate.commit} ${digest(readFileSync(file))}`);
      console.error(`Required checks failed on ${candidate.commit}. Evidence: ${file}`);
      process.exitCode = 1;
    } else console.log(`verified ${candidate.commit} ${digest(readFileSync(file))}`);
  } else throw new Error('Unknown Git worker action');
} finally { journal.close(); }
