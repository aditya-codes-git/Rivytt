import { InvalidInput } from '../contract.ts';
import { sensitivePath } from '../security.ts';

export type Edit = { path: string; before: string | null; after: string | null };
export type GitTask = { id: string; dependsOn: string[]; resources: string[]; writePaths: string[]; edits: Edit[]; checks: string[] };
export type QualityPolicy = { requirements: string[]; contractChecks: string[]; frozenPaths: string[]; maxRepairs: number };
export type GitPlan = { version: 1; maxParallel: number; protectedPaths: string[]; finalChecks: string[]; tasks: GitTask[]; quality?: QualityPolicy };

function object(value: unknown, allowed: string[], label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new InvalidInput(`${label} must be an object`);
  const fields = value as Record<string, unknown>;
  for (const key of Object.keys(fields)) if (!allowed.includes(key)) throw new InvalidInput(`${label}.${key} is unsupported`);
  return fields;
}

function array(value: unknown, label: string, min = 0, max = 64): unknown[] {
  if (!Array.isArray(value) || value.length < min || value.length > max) throw new InvalidInput(`${label} requires ${min}–${max} entries`);
  return value;
}

function id(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(value)) throw new InvalidInput('Invalid task or resource identifier');
  return value;
}

export const pathKey = (path: string) => path.normalize('NFC').toLowerCase();
export const overlaps = (left: string, right: string) => left === right || left.startsWith(`${right}/`) || right.startsWith(`${left}/`);

export function gitPath(value: unknown): string {
  if (typeof value !== 'string' || !value || value.length > 240 || value.normalize('NFC') !== value) throw new InvalidInput('Invalid Git path');
  for (const segment of value.split('/')) {
    if (!segment || /[\\:*?"<>|\x00-\x1f]/.test(segment) || /[. ]$/.test(segment)
      || /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]|conin\$|conout\$)(\.|$)/i.test(segment)
      || /^\.git$/i.test(segment) || /~\d/.test(segment)) throw new InvalidInput(`Unsafe Git path: ${value}`);
  }
  return value;
}

function unique<T>(items: T[], key: (item: T) => string = String): T[] {
  if (new Set(items.map(key)).size !== items.length) throw new InvalidInput('Duplicate or aliased plan entry');
  return items;
}

const protectedNames = new Set(['agents.md', '.gitattributes', '.gitmodules', '.gitignore', 'package.json', 'package-lock.json',
  'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lock', 'bun.lockb', 'pyproject.toml', 'uv.lock', 'poetry.lock',
  'requirements.txt', 'cargo.toml', 'cargo.lock', 'go.mod', 'go.sum', 'composer.json', 'composer.lock']);

export function checkWriteScope(task: GitTask, protectedPaths: readonly string[], path: string) {
  const key = pathKey(gitPath(path));
  if (!task.writePaths.includes(path)) throw new InvalidInput(`Path is outside task ${task.id} write scope: ${path}`);
  if (sensitivePath(key) || key.split('/').some(part => protectedNames.has(part) || part === '.env' || part.startsWith('.env.')
    || ['.agents', '.codex', '.github'].includes(part))
    || ['tests/acceptance', ...protectedPaths].some(blocked => overlaps(key, pathKey(blocked)))) {
    throw new InvalidInput(`Protected or frozen path: ${path}`);
  }
}

export function parseQualityPolicy(value: unknown): QualityPolicy {
  const row = object(value, ['requirements', 'contractChecks', 'frozenPaths', 'maxRepairs'], 'quality');
  const maxRepairs = row.maxRepairs ?? 3;
  if (typeof maxRepairs !== 'number' || !Number.isInteger(maxRepairs) || maxRepairs < 0 || maxRepairs > 3) {
    throw new InvalidInput('quality.maxRepairs must be between 0 and 3');
  }
  const requirements = array(row.requirements, 'quality.requirements', 1, 16).map(value => {
    if (typeof value !== 'string' || !value.trim() || value.length > 1024) throw new InvalidInput('Invalid quality requirement');
    return value;
  });
  return { requirements, maxRepairs, contractChecks: unique(array(row.contractChecks, 'quality.contractChecks', 1, 16).map(gitPath), pathKey),
    frozenPaths: unique(array(row.frozenPaths ?? [], 'quality.frozenPaths').map(gitPath), pathKey) };
}

export function parseGitPlan(value: unknown): GitPlan {
  const input = object(value, ['version', 'maxParallel', 'protectedPaths', 'finalChecks', 'tasks', 'quality'], 'Git plan');
  if (input.version !== 1) throw new InvalidInput('Git plan.version must be 1');
  const maxParallel = input.maxParallel ?? 1;
  if (typeof maxParallel !== 'number' || !Number.isInteger(maxParallel) || maxParallel < 1 || maxParallel > 16) {
    throw new InvalidInput('Git plan.maxParallel must be between 1 and 16');
  }
  const finalChecks = unique(array(input.finalChecks, 'finalChecks', 1, 16).map(gitPath), pathKey);
  const quality = input.quality === undefined ? undefined : parseQualityPolicy(input.quality);
  const tasks = unique(array(input.tasks, 'tasks', 1, 64).map(value => {
    const row = object(value, ['id', 'dependsOn', 'resources', 'writePaths', 'edits', 'checks'], 'Git task');
    const edits = unique(array(row.edits, 'edits', 1).map(value => {
      const edit = object(value, ['path', 'before', 'after'], 'edit');
      const { before, after } = edit;
      if ((before !== null && typeof before !== 'string') || (after !== null && typeof after !== 'string') || before === after
        || before?.includes('\0') || after?.includes('\0')) throw new InvalidInput('An edit must change exact text or use null for an absent file');
      return { path: gitPath(edit.path), before, after };
    }), edit => pathKey(edit.path));
    return { id: id(row.id), edits, writePaths: unique(array(row.writePaths, 'writePaths', 1, 32).map(gitPath), pathKey),
      dependsOn: unique(array(row.dependsOn ?? [], 'dependsOn').map(id)), resources: unique(array(row.resources ?? [], 'resources', 0, 32).map(id)),
      checks: unique(array(row.checks, 'checks', 1, 16).map(gitPath), pathKey) };
  }), task => task.id);
  const protectedPaths = [...new Set([
    ...array(input.protectedPaths ?? [], 'protectedPaths').map(gitPath), ...finalChecks, ...tasks.flatMap(task => task.checks),
    ...(quality?.contractChecks ?? []), ...(quality?.frozenPaths ?? []),
  ])];
  const names = new Map<string, string>();
  for (const task of tasks) {
    for (const path of task.writePaths) {
      checkWriteScope(task, protectedPaths, path);
      const key = pathKey(path);
      const previous = names.get(key);
      if (previous && previous !== path) throw new InvalidInput(`Aliased write paths: ${previous} and ${path}`);
      names.set(key, path);
    }
    for (const edit of task.edits) checkWriteScope(task, protectedPaths, edit.path);
  }
  for (const left of names.keys()) for (const right of names.keys()) {
    if (left !== right && overlaps(left, right)) throw new InvalidInput(`Overlapping file and directory scopes: ${left}, ${right}`);
  }
  const sorted: GitTask[] = [];
  const active = new Set<string>();
  const done = new Set<string>();
  const byId = new Map(tasks.map(task => [task.id, task]));
  function visit(task: GitTask) {
    if (active.has(task.id)) throw new InvalidInput(`Git task dependency cycle at ${task.id}`);
    if (done.has(task.id)) return;
    active.add(task.id);
    for (const dependency of task.dependsOn) {
      const upstream = byId.get(dependency);
      if (!upstream) throw new InvalidInput(`Unknown Git task dependency: ${dependency}`);
      visit(upstream);
    }
    active.delete(task.id);
    done.add(task.id);
    sorted.push(task);
  }
  for (const task of tasks) visit(task);
  return { version: 1, maxParallel, protectedPaths, finalChecks, tasks: sorted, ...(quality && { quality }) };
}
