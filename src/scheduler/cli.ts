import { mkdirSync, realpathSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { capabilities, InvalidInput, parsePolicy, readJson } from '../contract.ts';
import type { Adapter } from '../contract.ts';
import { Journal } from './journal.ts';
import { parsePlan } from './plan.ts';
import { recover, withArtifacts, work } from './work.ts';

export const scheduleUsage = `Durable scheduling:
  node src/cli.ts schedule submit --db <file> --policy <file> --plan <file>
  node src/cli.ts schedule work --db <file> --run <id> [--adapters fake,deterministic,codex,antigravity,ollama|none] [--local-only]
  node src/cli.ts schedule status|pause|resume|cancel --db <file> --run <id>
  node src/cli.ts schedule events --db <file> --run <id> [--after <sequence>]`;

const definitions = {
  submit: ['db', 'policy', 'plan'], work: ['db', 'run', 'adapters', 'local-only'], status: ['db', 'run'],
  pause: ['db', 'run'], resume: ['db', 'run'], cancel: ['db', 'run'], events: ['db', 'run', 'after'],
} as const;

function optionValues(action: keyof typeof definitions, args: string[]) {
  const options = Object.fromEntries(definitions[action].map(name => [name,
    { type: name === 'local-only' ? 'boolean' : 'string', multiple: true } as const]));
  const values = parseArgs({ args, options }).values;
  const result = new Map<string, string>();
  for (const name of definitions[action]) {
    const value = values[name];
    if (Array.isArray(value) && value.length === 1 && value[0]) result.set(name, String(value[0]));
    else if (value !== undefined || !['adapters','after','local-only'].includes(name)) throw new InvalidInput(`Expected one --${name} value`);
  }
  return result;
}

function output(result: unknown) { console.log(JSON.stringify(result, null, 2)); }

function makeJournal(path: string, create: boolean) {
  const absolute = resolve(path);
  try {
    if (create) mkdirSync(dirname(absolute), { recursive: true });
    let canonical: string;
    try { canonical = realpathSync(absolute); }
    catch (error) {
      if (!create || (error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      canonical = resolve(realpathSync(dirname(absolute)), basename(absolute));
    }
    return new Journal(canonical);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new InvalidInput(`Scheduler database does not exist: ${path}`);
    throw error;
  }
}

export async function schedule(args: string[]): Promise<number> {
  const [requested, ...rest] = args;
  if (requested === '--help' || requested === '-h') { console.log(scheduleUsage); return 0; }
  if (!Object.hasOwn(definitions, requested)) throw new InvalidInput(scheduleUsage);
  const action = requested as keyof typeof definitions;
  let values: Map<string, string>;
  try { values = optionValues(action, rest); }
  catch (error) { throw new InvalidInput((error as Error).message); }
  const path = values.get('db')!;
  if (action === 'submit') {
    const policyPath = realpathSync(resolve(values.get('policy')!));
    const rawPolicy = readJson(policyPath);
    const policy = parsePolicy(rawPolicy, policyPath);
    const plan = parsePlan(readJson(values.get('plan')!), policy);
    const journal = makeJournal(path, true);
    try { output({ version: 1, runId: journal.submit(plan, rawPolicy, policyPath, policy.workspace), database: journal.path }); }
    finally { journal.close(); }
    return 0;
  }

  const runId = values.get('run')!;
  const journal = makeJournal(path, false);
  try {
    if (action === 'status') output(withArtifacts(journal.path, journal.status(runId)));
    else if (action === 'events') {
      const raw = values.get('after') ?? '0';
      const after = Number(raw);
      if (!/^\d+$/.test(raw) || !Number.isSafeInteger(after)) throw new InvalidInput('--after must be a nonnegative event sequence');
      output({ version: 1, runId, events: journal.events(runId, after) });
    } else if (action === 'pause') {
      output({ changed: journal.pause(runId), ...withArtifacts(journal.path, journal.status(runId)) });
    } else if (action === 'resume') {
      output({ requeued: journal.resume(runId), ...withArtifacts(journal.path, journal.status(runId)) });
    } else if (action === 'cancel') {
      journal.status(runId);
      recover(journal);
      output({ changed: journal.cancel(runId), ...withArtifacts(journal.path, journal.status(runId)) });
    } else {
      const configured = values.get('adapters') ?? Object.keys(capabilities).join(',');
      const adapters = configured === 'none' ? [] : configured.split(',');
      if (new Set(adapters).size !== adapters.length || adapters.some(adapter => !Object.hasOwn(capabilities, adapter))) {
        throw new InvalidInput('--adapters must be a unique comma-separated adapter list or none');
      }
      journal.status(runId);
      const abort = new AbortController();
      const stop = () => abort.abort();
      process.on('SIGINT', stop);
      process.on('SIGTERM', stop);
      if (process.platform === 'win32') process.on('SIGBREAK', stop);
      try {
        const eligible = values.has('local-only') ? adapters.filter(adapter => adapter !== 'codex' && adapter !== 'antigravity') : adapters;
        const result = await work(journal, runId, eligible as Adapter[], abort.signal);
        output(withArtifacts(journal.path, result));
        if (abort.signal.aborted) return 130;
        if (result.state === 'passed') return 0;
        if (result.state === 'cancelled') return 130;
        if (result.state === 'unresolved') return 5;
        return result.state === 'failed' ? 1 : 3;
      } finally {
        process.off('SIGINT', stop);
        process.off('SIGTERM', stop);
        if (process.platform === 'win32') process.off('SIGBREAK', stop);
      }
    }
    return 0;
  } finally { journal.close(); }
}
