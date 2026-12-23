import { InvalidInput, parseTask } from '../contract.ts';
import type { Policy, Task } from '../contract.ts';
import { createHash } from 'node:crypto';

export type ScheduledTask = {
  task: Task; dependsOn: string[]; resources: string[]; maxRetries: number;
};
export type Plan = { version: 1; maxParallel: number; leaseMs: number; launchLeaseMs?: number; retryBaseMs: number; tasks: ScheduledTask[] };

function object(value: unknown, allowed: string[], field: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new InvalidInput(`${field} must be an object`);
  const result = value as Record<string, unknown>;
  for (const key of Object.keys(result)) if (!allowed.includes(key)) throw new InvalidInput(`${field}.${key} is unsupported`);
  return result;
}

function names(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.length > 64 || value.some(name => typeof name !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(name))) {
    throw new InvalidInput(`${field} must contain up to 64 identifiers`);
  }
  if (new Set(value).size !== value.length) throw new InvalidInput(`${field} contains duplicates`);
  return value;
}

function integer(value: unknown, min: number, max: number, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new InvalidInput(`${field} must be an integer between ${min} and ${max}`);
  }
  return value;
}

export function parsePlan(value: unknown, policy: Policy): Plan {
  const plan = object(value, ['version', 'maxParallel', 'leaseMs', 'launchLeaseMs', 'retryBaseMs', 'tasks'], 'plan');
  if (plan.version !== 1) throw new InvalidInput('plan.version must be 1');
  if (!Array.isArray(plan.tasks) || plan.tasks.length < 1 || plan.tasks.length > 256) {
    throw new InvalidInput('plan.tasks must contain between 1 and 256 tasks');
  }
  const tasks = plan.tasks.map(entry => {
    const input = object(entry, ['task', 'dependsOn', 'resources', 'maxRetries'], 'plan task');
    const task = parseTask(input.task, policy);
    const assigned = task.input.adapter === 'codex' && task.input.profile ? policy.codexProfiles?.get(task.input.profile) : undefined;
    const profileResource = assigned ? ['codex-' + createHash('sha256')
      .update(assigned.account).digest('hex').slice(0, 56)] : task.input.adapter==='antigravity'&&policy.antigravityAccount?['google-'+policy.antigravityAccount.slice(0,56)]:[];
    return { task, dependsOn: names(input.dependsOn ?? [], `${task.id}.dependsOn`),
      resources: [...new Set([...names(input.resources ?? [], `${task.id}.resources`), ...profileResource])],
      maxRetries: integer(input.maxRetries ?? 0, 0, 5, `${task.id}.maxRetries`) };
  });
  const byId = new Map(tasks.map(task => [task.task.id, task]));
  if (byId.size !== tasks.length) throw new InvalidInput('Duplicate task ID');
  for (const task of tasks) {
    for (const id of task.dependsOn) if (!byId.has(id)) throw new InvalidInput(`${task.task.id} depends on unknown task ${id}`);
  }
  const active = new Set<string>();
  const visited = new Set<string>();
  const visit = (id: string) => {
    if (active.has(id)) throw new InvalidInput(`Dependency cycle at ${id}`);
    if (visited.has(id)) return;
    active.add(id);
    for (const dependency of byId.get(id)!.dependsOn) visit(dependency);
    active.delete(id);
    visited.add(id);
  };
  for (const id of byId.keys()) visit(id);
  return { version: 1, tasks, maxParallel: integer(plan.maxParallel ?? 1, 1, 32, 'plan.maxParallel'),
    leaseMs: integer(plan.leaseMs ?? 6000, 1000, 60_000, 'plan.leaseMs'),
    ...(plan.launchLeaseMs !== undefined && { launchLeaseMs: integer(plan.launchLeaseMs, 1000, 60_000, 'plan.launchLeaseMs') }),
    retryBaseMs: integer(plan.retryBaseMs ?? 1000, 50, 60_000, 'plan.retryBaseMs') };
}
