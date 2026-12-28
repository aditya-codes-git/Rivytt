import { randomUUID } from 'node:crypto';
import { mkdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { InvalidInput, parsePolicy, readJson } from '../contract.ts';
import { Journal } from '../scheduler/journal.ts';
import { parsePlan } from '../scheduler/plan.ts';
import { withArtifacts, work } from '../scheduler/work.ts';
import { acceptedCandidates, digest } from './candidate.ts';
import { integrate, publication } from './integrate.ts';
import { parseGitPlan, pathKey } from './plan.ts';
import { assertOwnedPath, canonicalDestination, findGit, Git, inside, samePath } from './repository.ts';
import { attemptDir, GitCancelled, IntegrationJournal, readGitRun, schedulerDb, writeNewJson } from './state.ts';
import type { GitRun } from './state.ts';
import { verifyChecks } from './verify.ts';
import type { GitPlan } from './plan.ts';
import type { Draft } from '../planner/draft.ts';
import { applyRepair, diagnosis, evidencePointer, freezeQuality, parseReview, readEvidence, reviewPacket } from './quality.ts';
import type { RepairSource } from './quality.ts';

export const gitUsage = `Isolated Git tasks:
  node src/cli.ts git submit --state <new-directory> --repository <owner-checkout> --plan <file>
  node src/cli.ts git work|status|cancel --state <directory>
  node src/cli.ts git approve|reject --state <directory> --commit <verified-commit>
  node src/cli.ts git review --state <directory> --task <id> [--receipt <json>]
  node src/cli.ts git diagnose --state <directory> --task <id>
  node src/cli.ts git repair --state <directory> --task <id> --proposal <json>`;

const helper = fileURLToPath(new URL('./task-worker.ts', import.meta.url));

function print(value: unknown) { console.log(JSON.stringify(value, null, 2)); }

export function gitSchedule(state: string, plan: GitPlan) {
  const policy = { version: 1, workspace: state, maxTimeoutMs: 120_000, maxOutputBytes: 65536,
    commands: Object.fromEntries(plan.tasks.map(task => [task.id, { executable: 'node', args: [helper, state, task.id, 'prepare'] }])),
    checks: Object.fromEntries(plan.tasks.map(task => [task.id, { command: { executable: 'node', args: [helper, state, task.id, 'verify'] } }])),
  };
  const policyFile = join(state, 'policy.json');
  const parsed = parsePolicy(policy, policyFile);
  const graph = parsePlan({ version: 1, maxParallel: plan.maxParallel, leaseMs: 10_000, launchLeaseMs: 20_000, tasks: plan.tasks.map(task => ({
    dependsOn: task.dependsOn, maxRetries: 1,
    resources: [...task.writePaths.map(path => `git-${digest(pathKey(path)).slice(0, 59)}`), ...task.resources],
    task: { version: 1, id: task.id, goal: `Prepare and verify Git task ${task.id}`, readPaths: [], writePaths: [],
      requiredCapabilities: ['command'], timeoutMs: 120_000, checks: [task.id], input: { adapter: 'deterministic', command: task.id } },
  })) }, parsed);
  return { policy, policyFile, workspace: parsed.workspace, graph };
}

export function submitGit(stateInput: string, ownerInput: string, plan: GitPlan, draft?: Draft, repair?: RepairSource, expectedBase?: string, browserCheck?: string) {
  const state = canonicalDestination(stateInput);
  const repository = realpathSync(resolve(ownerInput));
  if (!statSync(repository).isDirectory()) throw new InvalidInput('Repository must be a directory');
  const gitExe = findGit();
  const stamp = new Date().toISOString();
  const git = new Git(state, gitExe, stamp);
  const top = realpathSync(git.text(['rev-parse', '--show-toplevel'], { cwd: repository }));
  const gitDir = realpathSync(git.text(['rev-parse', '--absolute-git-dir'], { cwd: repository }));
  const common = realpathSync(git.text(['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: repository }));
  if (!samePath(top, repository) || [top, gitDir, common].some(path => inside(path, state))) {
    throw new InvalidInput('Use the checkout root and a new state directory outside the checkout and its Git metadata');
  }
  const base = git.sourceHead(repository);
  if ((draft && draft.base !== base) || (expectedBase && expectedBase !== base)) throw new InvalidInput('Approved plan base no longer matches HEAD');
  const sourceRef = git.text(['symbolic-ref', '-q', 'HEAD'], { cwd: repository, allow: [0, 1] }) || null;
  const format = git.text(['rev-parse', '--show-object-format'], { cwd: repository });
  if (format !== 'sha1' && format !== 'sha256') throw new InvalidInput(`Unsupported Git object format: ${format}`);
  mkdirSync(dirname(state), { recursive: true });
  mkdirSync(state, { mode: 0o700 });
  writeFileSync(join(state, 'empty-config'), '', { flag: 'wx' });
  mkdirSync(join(state, 'empty-hooks'));
  git.initialize(repository, base, format);
  const baseFiles = git.files(base);
  const draftChecks = plan.quality ? draft?.scope.checks ?? [] : [];
  for (const check of [...plan.finalChecks, ...plan.tasks.flatMap(task => task.checks), ...(plan.quality?.contractChecks ?? []), ...draftChecks]) {
    if (!baseFiles.has(check) || /[\[\]{}]/.test(check) || !/(?:\.(?:mjs|cjs|js)|^test_\w+\.py|^[A-Za-z]\w*_test\.go)$/.test(check)) {
      throw new InvalidInput(`Check must be a tracked supported test at the original base: ${check}`);
    }
  }
  const baseline = join(state, 'baseline-tree');
  git.worktree(base, baseline);
  const frozen = plan.quality ? freezeQuality(plan, git, base, state, baseline, draftChecks) : undefined;
  const baselineEvidence = frozen?.regression ?? verifyChecks(git, base, baseline, plan.finalChecks);
  writeNewJson(join(state, 'baseline.json'), baselineEvidence);
  if (baselineEvidence.tests === 0) throw new InvalidInput('The baseline verifier did not run any tests. See baseline.json.');

  const { policy, policyFile, workspace, graph } = gitSchedule(state, plan);
  writeNewJson(policyFile, policy);
  const scheduler = new Journal(schedulerDb(state));
  try {
    const runId = scheduler.submit(graph, policy, policyFile, workspace, draft);
    const run: GitRun = { version: 1, ...(browserCheck && {browserCheck}), state, repository, sourceRef, base, git: gitExe, stamp,
      branch: `refs/heads/rivytt/${runId}`, runId, plan, ...(frozen && { frozen: frozen.pointer }), ...(repair && { repair }) };
    writeNewJson(join(state, 'run.json'), run);
    return { state: 'submitted', directory: state, runId, base, branch: run.branch, baseline: baselineEvidence.verdict };
  } finally { scheduler.close(); }
}

export function repairHistory(run: GitRun): RepairSource[] {
  const history = [];
  let current = run;
  while (current.repair) {
    if (history.length >= 3) throw new Error('Invalid repair lineage');
    const source = current.repair;
    const parent = readGitRun(source.parent);
    if (!samePath(dirname(parent.state), dirname(current.state)) || !/^rivytt-repair-[a-f0-9]{16}$/.test(basename(current.state))) {
      throw new InvalidInput('Repair successor must use a run-owned sibling directory');
    }
    const db = new IntegrationJournal(parent.state);
    try {
      if (db.successor() !== current.state || db.isCancelled() || parent.base !== run.base || parent.runId !== source.runId) {
        throw new InvalidInput('Repair successor lacks a current parent authorization');
      }
    } finally { db.close(); }
    readEvidence(parent.state, source.failure);
    history.push(source);
    current = parent;
  }
  return history;
}

export function cancelGit(run: GitRun, scheduler: Journal, journal: IntegrationJournal, git: Git) {
  const changed = journal.cancel(() => git.readRef(run.branch));
  if (journal.isCancelled()) scheduler.cancel(run.runId);
  return changed;
}

export function decidePublication(run: GitRun, scheduler: Journal, journal: IntegrationJournal, git: Git,
  commit: string, action: 'approve' | 'reject') {
  repairHistory(run);
  const gate = journal.gate();
  if (!run.plan.quality || !gate || gate.verdict !== 'passed' || gate.commit !== commit) {
    throw new InvalidInput('Expected the exact current verified commit for private publication');
  }
  readEvidence(run.state, JSON.parse(gate.evidence));
  const binding = publication(run, gate);
  if (action === 'approve' && run.browserCheck) {
    const file = join(run.state, 'browser-' + commit + '.json');
    assertOwnedPath(run.state, file);
    let receipt;
    try { receipt = readJson(file) as {check:string;commit:string}; }
    catch { throw new InvalidInput('Replay the integrated browser check in the original desktop task first.'); }
    if (receipt?.check !== run.browserCheck || receipt.commit !== commit) throw new InvalidInput('Browser evidence changed.');
  }
  const decision = journal.decide(binding, action === 'approve' ? 'approved' : 'rejected', () =>
    git.readRef(run.branch) === null && git.sourceHead(run.repository) === run.base && scheduler.revision(run.runId).revision === binding.revision);
  return { action: 'publish_private_ref', ...binding, ...decision };
}

export function reviewGit(run: GitRun, scheduler: Journal, journal: IntegrationJournal, git: Git, taskId: string, receipt?: unknown) {
  if (receipt !== undefined) repairHistory(run);
  const task = run.plan.tasks.find(item => item.id === taskId);
  if (!run.plan.quality || !task || scheduler.status(run.runId).tasks.find(item => item.id === taskId)?.state !== 'passed') {
    throw new InvalidInput('Review requires a quality candidate with passing independent task checks');
  }
  const candidate = acceptedCandidates(run, scheduler, git, new Set([taskId])).get(taskId)!;
  const packet = reviewPacket(run, git, task, candidate, evidencePointer(join(attemptDir(run.state, candidate.attempt), 'verification.json')));
  if (receipt !== undefined) journal.recordReview(packet.packetHash, JSON.stringify(parseReview(receipt, packet)));
  const recorded = journal.review(packet.packetHash);
  return { ...packet, receipt: recorded ? parseReview(JSON.parse(recorded), packet) : null };
}

export async function gitCli(args: string[]) {
  const [action, ...rest] = args;
  if (action === '--help' || action === '-h') { console.log(gitUsage); return 0; }
  if (!['submit','work','status','cancel','approve','reject','review','diagnose','repair'].includes(action)) throw new InvalidInput(gitUsage);
  const names = action === 'submit' ? ['state','repository','plan'] : action === 'repair' ? ['state','task','proposal']
    : action === 'review' || action === 'diagnose' ? ['state','task'] : action === 'approve' || action === 'reject' ? ['state','commit'] : ['state'];
  let values: Record<string, unknown>;
  try {
    const flags = action === 'review' ? [...names, 'receipt'] : names;
    values = parseArgs({ args: rest, options: Object.fromEntries(flags.map(name => [name, { type: 'string', multiple: true } as const])) }).values;
  } catch (error) { throw new InvalidInput((error as Error).message); }
  const options = Object.fromEntries([...names, ...(values.receipt === undefined ? [] : ['receipt'])].map(name => {
    const value = values[name];
    if (!Array.isArray(value) || value.length !== 1 || typeof value[0] !== 'string' || !value[0]) throw new InvalidInput(`Expected one --${name}`);
    return [name, value[0]];
  }));
  if (action === 'submit') {
    print(submitGit(options.state, options.repository, parseGitPlan(readJson(resolve(options.plan)))));
    return 0;
  }
  const run = readGitRun(realpathSync(resolve(options.state)));
  const scheduler = new Journal(schedulerDb(run.state));
  const journal = new IntegrationJournal(run.state);
  const git = new Git(run.state, run.git, run.stamp);
  try {
    const snapshot = () => ({ version: 1, runId: run.runId, repository: run.repository, base: run.base,
      branch: run.branch, branchHead: git.readRef(run.branch), steps: journal.steps(),
      gate: journal.gate(), promotion: journal.promotion(), cancelled: journal.isCancelled(), revision: scheduler.revision(run.runId).revision,
      ...(run.plan.quality && { frozen: run.frozen, repair: run.repair, successor: journal.successor(), publicationDecisions: journal.decisions(),
        publicationRestore: journal.restoreBarrier() }),
      tasks: withArtifacts(scheduler.path, scheduler.status(run.runId)) });
    if (action === 'status') { print(snapshot()); return 0; }
    if (action === 'cancel') {
      const changed = cancelGit(run, scheduler, journal, git);
      print({ changed, ...snapshot() });
      return 0;
    }
    if (options.commit) {
      print(decidePublication(run, scheduler, journal, git, options.commit, action === 'approve' ? 'approve' : 'reject'));
      return 0;
    }
    const history = repairHistory(run);
    if (options.task) {
      const task = run.plan.tasks.find(item => item.id === options.task);
      if (!run.plan.quality || !task) throw new InvalidInput('Expected a task in a quality-enabled Git run');
      if (action === 'review') {
        print(reviewGit(run, scheduler, journal, git, task.id, options.receipt ? readJson(resolve(options.receipt)) : undefined));
        return 0;
      }
      const failed = diagnosis(run, git, scheduler, journal, task);
      const repeated = history.some(item => item.signature === failed.signature);
      const remaining = run.plan.quality.maxRepairs - history.length;
      if (action === 'diagnose') { print({ ...failed, repeated, remaining }); return 0; }
      if (!failed.repairable || repeated || remaining <= 0) {
        throw new InvalidInput(!failed.repairable ? 'Failure needs clarification or environment recovery'
          : repeated ? 'Repair circuit breaker: failure signature repeated' : 'Repair budget exhausted');
      }
      const { plan, reason } = applyRepair(run, git, task, failed, readJson(resolve(options.proposal)));
      const directory = join(dirname(run.state), `rivytt-repair-${randomUUID().replaceAll('-', '').slice(0, 16)}`);
      assertOwnedPath(dirname(run.state), directory);
      let submitted: ReturnType<typeof submitGit> | undefined;
      journal.recordSuccessor(directory, () => {
        submitted = submitGit(directory, run.repository, plan, undefined,
          { parent: run.state, runId: run.runId, task: task.id, commit: failed.commit, failure: failed.failure, signature: failed.signature, reason }, run.base);
      });
      print({ ...submitted, parent: run.runId, remaining: remaining - 1 });
      return 0;
    }
    const abort = new AbortController();
    const stop = () => abort.abort();
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
    if (process.platform === 'win32') process.on('SIGBREAK', stop);
    try {
      const result = await work(scheduler, run.runId, ['deterministic'], abort.signal);
      if (abort.signal.aborted) { print({ state: 'interrupted', ...snapshot() }); return 130; }
      if (result.state !== 'passed') {
        print({ state: result.state, ...snapshot() });
        return result.state === 'cancelled' ? 130 : result.state === 'failed' ? 1 : 3;
      }
      let merged;
      try {
        if (journal.isCancelled()) throw new GitCancelled('Git run cancelled');
        if (scheduler.status(run.runId).pausedAt !== null) { print({ state: 'paused', ...snapshot() }); return 3; }
        merged = integrate(readGitRun(run.state), scheduler, journal, git);
      } catch (error) {
        if (!(error instanceof GitCancelled)) throw error;
        print({ state: 'cancelled', ...snapshot() });
        return 130;
      }
      print({ ...snapshot(), ...merged });
      return merged.state === 'passed' ? 0 : merged.state === 'regression_failed' ? 1 : 3;
    } finally {
      process.off('SIGINT', stop);
      process.off('SIGTERM', stop);
      if (process.platform === 'win32') process.off('SIGBREAK', stop);
    }
  } finally { journal.close(); scheduler.close(); }
}
