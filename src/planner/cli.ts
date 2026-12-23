import { readFileSync, realpathSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { isDeepStrictEqual } from 'node:util';
import { InvalidInput, readJson } from '../contract.ts';
import { gitSchedule, submitGit } from '../git/cli.ts';
import { samePath } from '../git/repository.ts';
import { IntegrationJournal, readGitRun, schedulerDb, writeNewJson } from '../git/state.ts';
import { Journal } from '../scheduler/journal.ts';
import { work } from '../scheduler/work.ts';
import { compileDraft, parseScope, planningContext, taskKey } from './draft.ts';
import type { Draft } from './draft.ts';
import { packet } from './context.ts';
import { propose } from './provider.ts';
import { discover } from './repository.ts';

export const plannerUsage = `Planning:
  node src/cli.ts plan map --repository <checkout>
  node src/cli.ts plan draft --repository <checkout> --goal <text> --scope <json> --out <new-file> [--model <name> | --proposal <json>]
  node src/cli.ts plan submit --draft <json> --state <new-directory>
  node src/cli.ts plan context --state <directory> --task <id> [--revision <number>]
  node src/cli.ts plan revise --state <directory> --draft <json> --revision <expected-number>`;

const flags = { map: ['repository'], draft: ['repository','goal','scope','out','model','proposal'], submit: ['draft','state'],
  context: ['state','task','revision'], revise: ['state','draft','revision'] } as const;

function number(value: string | undefined) {
  const revision = Number(value);
  if (!value || !/^\d+$/.test(value) || !Number.isSafeInteger(revision) || revision < 1) throw new InvalidInput('Expected a positive revision number');
  return revision;
}

function print(value: unknown) { console.log(JSON.stringify(value, null, 2)); }

export function loadDraft(file: string) {
  if (statSync(file).size > 1024 * 1024) throw new InvalidInput('Draft exceeds 1 MiB');
  let stored: Draft;
  try { stored = JSON.parse(readFileSync(file, 'utf8')); }
  catch { throw new InvalidInput('Draft is not valid JSON'); }
  if (stored?.version !== 1 || typeof stored.repository !== 'string' || typeof stored.source !== 'string') throw new InvalidInput('Invalid draft');
  const repo = discover(stored.repository);
  if (repo.base !== stored.base) throw new InvalidInput('Draft base no longer matches committed HEAD');
  const draft = compileDraft(repo, stored.request, parseScope(stored.scope, repo), stored.proposal, stored.source);
  if (!draft.plan) throw new InvalidInput('Draft needs clarification before submission');
  if (!isDeepStrictEqual(draft.plan, stored.plan) || !isDeepStrictEqual(draft.intents, Object.assign(Object.create(null), stored.intents))
    || !isDeepStrictEqual(draft.references, stored.references)) throw new InvalidInput('Draft contents do not match the validated proposal');
  return { ...draft, plan: draft.plan };
}

export async function plannerCli(args: string[]) {
  const [requested, ...rest] = args;
  if (requested === '--help' || requested === '-h') { console.log(plannerUsage); return 0; }
  if (!requested || !Object.hasOwn(flags, requested)) throw new InvalidInput(plannerUsage);
  const action = requested as keyof typeof flags;
  const names = flags[action];
  let parsed: Record<string, unknown>;
  try {
    parsed = parseArgs({ args: rest, options: Object.fromEntries(names.map(flag => [flag, { type: 'string', multiple: true } as const])) }).values;
  } catch (error) { throw new InvalidInput((error as Error).message); }
  const values = new Map<string, string>();
  for (const flag of names) {
    const found = parsed[flag];
    if (Array.isArray(found) && found.length === 1 && typeof found[0] === 'string' && found[0]) values.set(flag, found[0]);
    else if (found !== undefined || !['model','proposal',...(action === 'context' ? ['revision'] : [])].includes(flag)) {
      throw new InvalidInput(`Expected one --${flag}`);
    }
  }
  if (action === 'map') {
    const repo = discover(values.get('repository')!);
    print({ version: 1, repository: repo.root, base: repo.base, branch: repo.branch, dirty: repo.dirty, ...repo.overview });
    return 0;
  }
  if (action === 'draft') {
    const repo = discover(values.get('repository')!);
    const goal = values.get('goal')!;
    const scope = parseScope(readJson(values.get('scope')!), repo);
    const context = planningContext(repo, goal, scope);
    const input = values.get('proposal');
    const model = values.get('model');
    if (input && model) throw new InvalidInput('Use --proposal for an offline draft or --model to override the Codex model');
    const proposal = input ? readJson(input) : await propose(context, model);
    const draft = compileDraft(repo, goal, scope, proposal, input ? 'imported' : `codex-chatgpt:${model ?? 'default'}`);
    writeNewJson(resolve(values.get('out')!), draft);
    print({ state: draft.plan ? 'drafted' : 'clarification_required', base: draft.base,
      tasks: draft.plan?.tasks.length ?? 0, questions: draft.questions, draft: resolve(values.get('out')!) });
    return draft.plan ? 0 : 3;
  }
  if (action === 'submit') {
    const draft = loadDraft(values.get('draft')!);
    print(submitGit(values.get('state')!, draft.repository, draft.plan, draft));
    return 0;
  }

  const run = readGitRun(realpathSync(resolve(values.get('state')!)));
  const scheduler = new Journal(schedulerDb(run.state));
  try {
    if (action === 'context') {
      const record = scheduler.revision(run.runId, values.has('revision') ? number(values.get('revision')) : undefined);
      if (!record.metadata) throw new InvalidInput('This run was submitted without a planner packet');
      print(packet(record.metadata as Draft, values.get('task')!, record.revision, scheduler, run.runId));
      return 0;
    }
    const expected = number(values.get('revision'));
    const prior = scheduler.revision(run.runId);
    if (prior.revision !== expected || !prior.metadata) throw new InvalidInput('Expected a current planner revision');
    const previous = prior.metadata as Draft;
    const draft = loadDraft(values.get('draft')!);
    if (!samePath(draft.repository, run.repository) || draft.base !== run.base || !isDeepStrictEqual(draft.scope, previous.scope)) {
      throw new InvalidInput('Revision must keep the pinned base, repository and authorized scope');
    }
    const integration = new IntegrationJournal(run.state);
    const abort = new AbortController();
    const stop = () => abort.abort();
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
    try {
      integration.beforeIntegration(() => {
        if (scheduler.revision(run.runId).revision !== expected || scheduler.status(run.runId).cancelledAt !== null) {
          throw new InvalidInput('The expected revision changed or was cancelled');
        }
        scheduler.pause(run.runId, true);
      });
      if (scheduler.status(run.runId).inFlight) await work(scheduler, run.runId, [], abort.signal);
      if (abort.signal.aborted) return 130;
      const { graph, policy } = gitSchedule(run.state, draft.plan);
      const changed = draft.plan.tasks.filter(task => !previous.plan?.tasks.some(entry => entry.id === task.id)
        || taskKey(previous, task.id) !== taskKey(draft, task.id)).map(task => task.id);
      const result = integration.beforeIntegration(() => scheduler.revise(run.runId, expected, graph, policy, draft, changed));
      print({ state: 'revised', runId: run.runId, ...result });
      return 0;
    } finally {
      process.off('SIGINT', stop);
      process.off('SIGTERM', stop);
      integration.close();
    }
  } finally { scheduler.close(); }
}
