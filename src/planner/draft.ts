import { posix } from 'node:path';
import { InvalidInput } from '../contract.ts';
import { gitPath, parseGitPlan, parseQualityPolicy, pathKey } from '../git/plan.ts';
import type { GitPlan, QualityPolicy } from '../git/plan.ts';
import { digest } from '../git/candidate.ts';
import { safeText, sensitivePath } from './repository.ts';
import type { Repository, SourceRef } from './repository.ts';

export type Scope = { readPaths: string[]; writePaths: string[]; checks: string[]; finalChecks: string[];
  protectedPaths: string[]; maxParallel: number; allowDelete: boolean; quality?: QualityPolicy };
type Intent = { goal: string; acceptance: string[]; readPaths: string[] };
export type Draft = { version: 1; repository: string; base: string; request: string; scope: Scope;
  source: string; proposal: unknown; plan: GitPlan | null; questions: string[]; intents: Record<string, Intent>; references: SourceRef[]; finalReply?: string };

export function providerFinalReply(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim() && Buffer.byteLength(value) <= 4096 && safeText(value)) return value;
}

function fields(value: unknown, allowed: string[], label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new InvalidInput(`${label} must be an object`);
  const result = value as Record<string, unknown>;
  for (const key of Object.keys(result)) if (!allowed.includes(key)) throw new InvalidInput(`Unexpected ${label} field ${key}`);
  return result;
}

function list<T>(value: unknown, label: string, min: number, max: number, parse: (item: unknown) => T): T[] {
  if (!Array.isArray(value) || value.length < min || value.length > max) throw new InvalidInput(`${label} requires ${min}–${max} entries`);
  return value.map(parse);
}

function string(value: unknown, label: string, max = 1024) {
  if (typeof value !== 'string' || !value.trim() || value.length > max || !safeText(value)) throw new InvalidInput(`Invalid or sensitive ${label}`);
  return value;
}

function paths(value: unknown, label: string, min: number, max: number) {
  const selected = list(value, label, min, max, gitPath);
  if (new Set(selected.map(pathKey)).size !== selected.length || selected.some(sensitivePath)) {
    throw new InvalidInput(`Duplicate, aliased or sensitive ${label}`);
  }
  return selected;
}

export function parseScope(value: unknown, repo: Repository): Scope {
  const data = fields(value, ['readPaths','writePaths','checks','finalChecks','protectedPaths','maxParallel','allowDelete','quality'], 'scope');
  const readPaths = paths(data.readPaths, 'read paths', 0, 24);
  const writePaths = paths(data.writePaths, 'write paths', 1, 32);
  const checks = paths(data.checks, 'check paths', 1, 16);
  const finalChecks = paths(data.finalChecks, 'final checks', 1, 16);
  const protectedPaths = paths(data.protectedPaths ?? [], 'protected paths', 0, 32);
  const maxParallel = data.maxParallel ?? 2;
  if (typeof maxParallel !== 'number' || !Number.isInteger(maxParallel) || maxParallel < 1 || maxParallel > 16
    || (data.allowDelete !== undefined && typeof data.allowDelete !== 'boolean')) throw new InvalidInput('Invalid scope limits');
  const quality = data.quality === undefined ? undefined : parseQualityPolicy(data.quality);
  const contractChecks = quality?.contractChecks ?? [];
  if (quality) {
    quality.requirements.forEach(requirement => string(requirement, 'quality requirement'));
    if ([...contractChecks, ...quality.frozenPaths].some(sensitivePath)) throw new InvalidInput('Sensitive quality check path');
  }
  for (const path of [...readPaths, ...checks, ...finalChecks, ...contractChecks, ...(quality?.frozenPaths ?? [])]) {
    if (!repo.files.has(path)) throw new InvalidInput(`Scope path is not tracked: ${path}`);
  }
  const existing = new Map(Array.from(repo.files.keys(), path => [pathKey(path), path]));
  for (const path of writePaths) {
    if (existing.has(pathKey(path)) && existing.get(pathKey(path)) !== path) throw new InvalidInput(`Write path aliases committed spelling: ${path}`);
    if (repo.files.has(path) && !readPaths.includes(path)) throw new InvalidInput(`Existing write path requires explicit read approval: ${path}`);
  }
  for (const check of [...checks, ...finalChecks, ...contractChecks]) if (!/(?:\.(?:mjs|cjs|js)|^test_\w+\.py|^[A-Za-z]\w*_test\.go)$/.test(check)) throw new InvalidInput(`Unsupported check: ${check}`);
  return { readPaths, writePaths, checks, finalChecks, protectedPaths, maxParallel, allowDelete: data.allowDelete === true, ...(quality && { quality }) };
}

export function planningContext(repo: Repository, goal: string, scope: Scope) {
  string(goal, 'request', 4096);
  let bytes = 0;
  const sources = scope.readPaths.map(path => {
    const file = repo.read(path);
    bytes += Buffer.byteLength(file.text!);
    if (bytes > 64 * 1024) throw new InvalidInput('Approved source exceeds 64 KiB of planner context');
    return file;
  });
  const edges = sources.flatMap(source => Array.from(source.text!.matchAll(/(?:from\s+|import\s*(?:\(\s*)?|require\(\s*)['"](\.\.?\/[^'"\n]+)['"]/g), match => {
    const target = posix.normalize(posix.join(posix.dirname(source.path), match[1]));
    const known = ['', '.js', '.mjs', '.ts', '/index.js', '/index.ts'].map(suffix => target + suffix).find(path => repo.files.has(path));
    return known ? [{ from: source.path, to: known }] : [];
  }).flat()).slice(0, 128);
  return { request: goal, base: repo.base, dirty: repo.dirty, inventory: repo.overview, scope, sources, edges };
}

export function compileDraft(repo: Repository, goal: string, scope: Scope, proposal: unknown, source: string): Draft {
  const context = planningContext(repo, goal, scope);
  const data = fields(proposal, ['version','questions','tasks','finalReply'], 'proposal');
  if (data.version !== 1) throw new InvalidInput('Proposal version must be 1');
  const questions = list(data.questions, 'questions', 0, 12, item => string(item, 'question'));
  const entries = list(data.tasks, 'tasks', questions.length ? 0 : 1, 32, item => item);
  if (questions.length && entries.length) throw new InvalidInput('A proposal awaiting clarification must have no tasks');
  const intents: Record<string, Intent> = Object.create(null);
  const refs = new Map(context.sources.map(file => [file.path, file]));
  const tasks = entries.map(item => {
    const task = fields(item, ['id','goal','acceptance','dependsOn','readPaths','checks','edits'], 'proposed task');
    const id = string(task.id, 'task identifier', 64);
    if (Object.hasOwn(intents, id)) throw new InvalidInput(`Duplicate planned task ${id}`);
    const readPaths = paths(task.readPaths, 'task read paths', 0, 24);
    if (readPaths.some(path => !refs.has(path))) throw new InvalidInput(`Task ${id} requested unapproved source`);
    const checks = paths(task.checks, 'task checks', 1, 16);
    if (checks.some(path => !scope.checks.includes(path))) throw new InvalidInput(`Task ${id} requested an unapproved check`);
    intents[id] = { goal: string(task.goal, 'task goal'), acceptance: list(task.acceptance, 'acceptance criteria', 1, 12,
      item => string(item, 'acceptance criterion')), readPaths };
    const edits = list(task.edits, 'task edits', 1, 16, value => {
      const edit = fields(value, ['path','after'], 'edit');
      const path = gitPath(edit.path);
      if (!scope.writePaths.includes(path)) throw new InvalidInput(`Write path is not approved: ${path}`);
      const before = refs.get(path)?.text ?? null;
      if (before !== null && !readPaths.includes(path)) throw new InvalidInput(`Task ${id} omitted the edited file from its read scope: ${path}`);
      const after = edit.after;
      if (after === null ? !scope.allowDelete : typeof after !== 'string' || Buffer.byteLength(after) > 8192 || !safeText(after)) {
        throw new InvalidInput(`Unapproved deletion or invalid edit content at ${path}`);
      }
      return { path, before, after };
    });
    return { id, dependsOn: task.dependsOn, writePaths: edits.map(edit => edit.path), checks, edits };
  });
  const plan = questions.length ? null : parseGitPlan({ version: 1, finalChecks: scope.finalChecks, maxParallel: scope.maxParallel,
    protectedPaths: [...new Set([...scope.protectedPaths, ...scope.checks])], tasks, ...(scope.quality && { quality: scope.quality }) });
  const { finalReply: reply, ...structured } = data;
  const finalReply = plan ? providerFinalReply(reply) : undefined;
  return { version: 1, repository: repo.root, base: repo.base, request: goal, scope, source,
    proposal: { ...structured, ...(finalReply && { finalReply }) }, plan, questions, intents, ...(finalReply && { finalReply }),
    references: context.sources.map(({ path, oid, lines }) => ({ path, oid, lines })) };
}

export function taskKey(draft: Draft, id: string) {
  const plan = draft.plan!;
  const task = plan.tasks.find(task => task.id === id)!;
  const ancestors = new Set<string>();
  function visit(dependency: string) {
    if (ancestors.has(dependency)) return;
    ancestors.add(dependency);
    for (const upstream of plan.tasks.find(task => task.id === dependency)!.dependsOn) visit(upstream);
  }
  for (const dependency of task.dependsOn) visit(dependency);
  return digest(JSON.stringify({ task, intent: draft.intents[id], dependencyOrder: plan.tasks.filter(item => ancestors.has(item.id)).map(item => item.id) }));
}
