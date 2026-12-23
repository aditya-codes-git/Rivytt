import { readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { parseOllama, workloads } from './ollama/config.ts';
import type { LocalWork, OllamaPolicy, Workload } from './ollama/config.ts';
import { safeText, sensitivePath } from './security.ts';

export type Adapter = 'fake' | 'deterministic' | 'codex' | 'antigravity' | 'ollama';
export type Capability = 'fixture' | 'command' | 'reasoning' | 'provider-read-only' | 'local-inference' | LocalWork;
export type Outcome = 'passed' | 'failed' | 'blocked_auth' | 'blocked_capacity' | 'blocked_local' | 'cancelled' | 'timed_out' | 'unresolved';
export const capabilities: Record<Adapter, readonly Capability[]> = {
  fake: ['fixture'], deterministic: ['command'], codex: ['reasoning', 'provider-read-only'],
  antigravity: ['reasoning', 'provider-read-only'],
  ollama: ['local-inference', 'summary', 'code', 'provider-read-only'],
};

export const fakeCases = ['success', 'nonzero', 'malformed', 'hanging'] as const;
export type FakeCase = typeof fakeCases[number];
export type Command = { executable: string; args: string[] };
export type Check = { command: Command; stdoutEquals?: string; verifyResult?: boolean };
export type CodexProfile = { home: string; account: string; credentials: 'file' | 'auto' };
export type TaskInput = { adapter: 'fake'; scenario: FakeCase }
  | { adapter: 'deterministic'; command: string }
  | { adapter: 'codex'; expectedValue: string; profile?: string }
  | { adapter: 'antigravity'; expectedValue: string }
  | { adapter: 'ollama'; purpose: LocalWork; expectedValue?: string };
export type Task = {
  version: 1; id: string; goal: string; readPaths: string[]; writePaths: [];
  requiredCapabilities: Capability[]; timeoutMs: number; checks: string[]; input: TaskInput;
  workload?: Workload;
};
export type Policy = {
  workspace: string; commands: Map<string, Command>; checks: Map<string, Check>;
  codex?: Command; codexProfiles?: Map<string, CodexProfile>; antigravity?:Command; antigravityAccount?:string; ollama?: OllamaPolicy; localOnly?: boolean; sandbox?: 'node-read-only'; maxTimeoutMs: number; maxOutputBytes: number;
};
export type WorkerResult = { version: 1; value: string };
export type WorkerEvent = { type: string; kind: 'lifecycle' | 'item' | 'unknown' | 'provider_error' };

export class InvalidInput extends Error {}

function invalid(message: string): never { throw new InvalidInput(message); }

function object(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) invalid(`${label} must be an object`);
  return value as Record<string, unknown>;
}

function fields(value: unknown, label: string, allowed: string[]) {
  const record = object(value, label);
  for (const key of Object.keys(record)) if (!allowed.includes(key)) invalid(`${label}.${key} is unsupported`);
  return record;
}

function string(value: unknown, label: string, max = 4096): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max || value.includes('\0')) {
    invalid(`${label} must be a nonempty string of at most ${max} characters`);
  }
  return value;
}

function identifier(value: unknown, label: string) {
  const id = string(value, label, 64);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(id)) invalid(`${label} must contain letters, numbers, hyphens or underscores`);
  return id;
}

function list(value: unknown, label: string, max: number): unknown[] {
  if (!Array.isArray(value) || value.length > max) invalid(`${label} must be an array of at most ${max} items`);
  return value;
}

function integer(value: unknown, label: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    invalid(`${label} must be an integer between ${min} and ${max}`);
  }
  return value;
}

function version(value: unknown, label: string): 1 {
  if (value !== 1) invalid(`${label}.version must be 1`);
  return 1;
}

function entries<T>(value: unknown, label: string, parse: (entry: unknown, label: string) => T): Map<string, T> {
  return new Map(Object.entries(object(value, label)).map(([key, entry]) => {
    identifier(key, `${label} key`);
    return [key, parse(entry, `${label}.${key}`)];
  }));
}

function command(value: unknown, label: string, base: string): Command {
  const entry = fields(value, label, ['executable', 'args']);
  const file = string(entry.executable, `${label}.executable`);
  const executable = file === 'node' ? process.execPath : resolve(base, file);
  if (file !== 'node' && !isAbsolute(file)) invalid(`${label}.executable must be absolute or node`);
  if (process.platform === 'win32' && !/\.exe$/i.test(executable)) invalid(`${label}.executable must be a native .exe on Windows`);
  const args = list(entry.args, `${label}.args`, 48).map((arg, index) => {
    if (arg === '') return arg;
    const text = string(arg, `${label}.args[${index}]`);
    if (!safeText(text)) invalid(`${label}.args[${index}] contains credential-shaped text`);
    return text;
  });
  return { executable, args };
}

export function readJson(file: string): unknown {
  try {
    if (statSync(file).size > 128 * 1024) invalid('Input JSON exceeds 128 KiB');
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    if (error instanceof InvalidInput) throw error;
    return invalid(`Cannot read valid JSON from ${file}`);
  }
}

export function parsePolicy(value: unknown, file: string): Policy {
  const data = fields(value, 'policy', ['version', 'workspace', 'commands', 'checks', 'codex', 'codexProfiles', 'antigravity', 'ollama', 'localOnly', 'sandbox', 'maxTimeoutMs', 'maxOutputBytes']);
  version(data.version, 'policy');
  if (data.localOnly !== undefined && typeof data.localOnly !== 'boolean') invalid('policy.localOnly must be boolean');
  if (data.sandbox !== undefined && data.sandbox !== 'node-read-only') invalid('Unsupported policy sandbox');
  const base = dirname(resolve(file));
  const directory = resolve(base, string(data.workspace, 'policy.workspace'));
  let workspace: string;
  try {
    workspace = realpathSync(directory);
    if (!statSync(workspace).isDirectory()) invalid('policy.workspace must be a directory');
  } catch { return invalid(`Cannot resolve workspace directory ${directory}`); }
  const codex = data.codex === undefined ? undefined : fields(data.codex, 'policy.codex', ['nativeExecutable', 'nodeEntry']);
  let launcher: Command | undefined;
  if (codex) {
    if ((codex.nativeExecutable === undefined) === (codex.nodeEntry === undefined)) {
      invalid('policy.codex requires exactly one of nativeExecutable or nodeEntry');
    }
    launcher = codex.nativeExecutable !== undefined
      ? command({ executable: codex.nativeExecutable, args: [] }, 'policy.codex', base)
      : { executable: process.execPath, args: [resolve(base, string(codex.nodeEntry, 'policy.codex.nodeEntry'))] };
    if (codex.nativeExecutable === 'node') invalid('policy.codex.nativeExecutable must be an absolute executable path');
  }
  const commands = entries(data.commands, 'policy.commands', (entry, label) => command(entry, label, base));
  const codexProfiles = data.codexProfiles === undefined ? undefined : entries(data.codexProfiles, 'policy.codexProfiles', (value, label): CodexProfile => {
    const row = fields(value, label, ['home', 'account', 'credentials']);
    if (typeof row.home !== 'string' || !isAbsolute(row.home)) invalid('Codex profile home must be absolute');
    const home = realpathSync(row.home);
    if (!statSync(home).isDirectory()) invalid('Codex profile home must be a directory');
    const local = relative(workspace, home);
    if (!isAbsolute(local) && local !== '..' && !local.startsWith('..' + sep)) invalid('Store Codex credentials outside the workspace');
    if (typeof row.account !== 'string' || !/^[a-f0-9]{64}$/.test(row.account)) invalid('Profile requires a verified account fingerprint');
    if (row.credentials !== 'file' && row.credentials !== 'auto') invalid('Profile credentials must be file or auto');
    return { home, account: row.account, credentials: row.credentials };
  });
  if (codexProfiles && (!launcher || !codexProfiles.size || codexProfiles.size > 8)) invalid('Profiles require a Codex launcher and 1–8 entries');
  let antigravity:Command|undefined,antigravityAccount:string|undefined;
  if(data.antigravity!==undefined){
    const row=fields(data.antigravity,'policy.antigravity',['nativeExecutable','nodeEntry','account']);
    if((row.nativeExecutable===undefined)===(row.nodeEntry===undefined))invalid('Antigravity requires exactly one nativeExecutable or nodeEntry');
    antigravity=row.nativeExecutable!==undefined?command({executable:row.nativeExecutable,args:[]},'policy.antigravity',base)
      :{executable:process.execPath,args:[resolve(base,string(row.nodeEntry,'policy.antigravity.nodeEntry'))]};
    if(row.nativeExecutable==='node')invalid('Antigravity native executable must be absolute');
    if(typeof row.account!=='string'||!/^[a-f0-9]{64}$/.test(row.account))invalid('Antigravity requires a verified Google account fingerprint');
    antigravityAccount=row.account;
  }
  const checks = entries(data.checks, 'policy.checks', (entry, label) => {
    const check = fields(entry, label, ['command', 'stdoutEquals', 'verifyResult']);
    if (check.verifyResult !== undefined && typeof check.verifyResult !== 'boolean') invalid(`${label}.verifyResult must be boolean`);
    return { command: command(check.command, `${label}.command`, base),
      stdoutEquals: check.stdoutEquals === undefined ? undefined : string(check.stdoutEquals, `${label}.stdoutEquals`),
      ...(check.verifyResult === true && { verifyResult: true }) };
  });
  let ollama: OllamaPolicy | undefined;
  try { if (data.ollama !== undefined) ollama = parseOllama(data.ollama); }
  catch (error) { return invalid((error as Error).message); }
  return { workspace, commands, checks, codex: launcher, codexProfiles, antigravity, antigravityAccount, ollama, localOnly: data.localOnly === true,
    ...(data.sandbox === 'node-read-only' && { sandbox: data.sandbox }),
    maxTimeoutMs: integer(data.maxTimeoutMs, 'policy.maxTimeoutMs', 50, 300_000),
    maxOutputBytes: integer(data.maxOutputBytes, 'policy.maxOutputBytes', 1024, 1_048_576) };
}

function readPath(value: unknown, workspace: string): string {
  const path = string(value, 'task.readPaths item', 260);
  if (sensitivePath(path)) invalid('Sensitive read path is excluded');
  if (path !== '.' && path.split('/').some(segment => !segment || segment === '.' || segment === '..'
    || /[\\:*?"<>|\x00-\x1f]/.test(segment) || /[. ]$/.test(segment))) invalid(`Invalid relative read path ${path}`);
  let target: string;
  try { target = realpathSync(resolve(workspace, path)); }
  catch { return invalid(`Read path does not exist: ${path}`); }
  const local = relative(workspace, target);
  if (sensitivePath(local.split(sep).join('/'))) invalid('Sensitive read target is excluded');
  if (isAbsolute(local) || local === '..' || local.startsWith(`..${sep}`)) invalid(`Read path escapes workspace: ${path}`);
  return path;
}

function unique<T>(items: T[], label: string): T[] {
  if (new Set(items).size !== items.length) invalid(`${label} must not contain duplicates`);
  return items;
}

function parseInput(value: unknown, policy: Policy): TaskInput {
  const adapter = object(value, 'task.input').adapter;
  if (adapter === 'fake') {
    const input = fields(value, 'task.input', ['adapter', 'scenario']);
    const scenario = fakeCases.find(candidate => candidate === input.scenario);
    if (!scenario) invalid('Unsupported fake scenario');
    return { adapter, scenario };
  }
  if (adapter === 'deterministic') {
    const input = fields(value, 'task.input', ['adapter', 'command']);
    const name = identifier(input.command, 'task.input.command');
    if (!policy.commands.has(name)) invalid(`Command is not in policy: ${name}`);
    return { adapter, command: name };
  }
  if (adapter === 'codex') {
    const input = fields(value, 'task.input', ['adapter', 'expectedValue', 'profile']);
    if (!policy.codex && !policy.localOnly) invalid('Codex adapter requires an explicit policy launcher');
    const profile = input.profile === undefined ? undefined : identifier(input.profile, 'task.input.profile');
    if (profile && !policy.codexProfiles?.has(profile)) invalid('Unknown Codex profile');
    if (!profile && policy.codexProfiles) invalid('Select an explicit Codex profile');
    return { adapter, expectedValue: string(input.expectedValue, 'task.input.expectedValue', 512), ...(profile && { profile }) };
  }
  if(adapter==='antigravity'){
    const input=fields(value,'task.input',['adapter','expectedValue']);
    if((!policy.antigravity||!policy.antigravityAccount)&&!policy.localOnly)invalid('Antigravity requires an explicit launcher and Google account fingerprint');
    return {adapter,expectedValue:string(input.expectedValue,'task.input.expectedValue',512)};
  }
  if (adapter === 'ollama') {
    const input = fields(value, 'task.input', ['adapter', 'purpose', 'expectedValue']);
    if (!policy.ollama) invalid('Ollama adapter requires a loopback policy and benchmark profile');
    if (input.purpose !== 'summary' && input.purpose !== 'code') invalid('Ollama requires a summary or code purpose');
    return { adapter, purpose: input.purpose,
      ...(input.expectedValue !== undefined && { expectedValue: string(input.expectedValue, 'task.input.expectedValue', 512) }) };
  }
  return invalid('Unsupported adapter');
}

export function parseTask(value: unknown, policy: Policy): Task {
  const data = fields(value, 'task', ['version', 'id', 'goal', 'readPaths', 'writePaths', 'requiredCapabilities', 'timeoutMs', 'checks', 'input', 'workload']);
  const raw = object(data.input, 'task.input');
  let selected = data.input;
  let workload = workloads.find(work => work === data.workload);
  if (data.workload !== undefined && !workload) invalid('Unsupported task workload');
  if (raw.adapter === 'route') {
    const route = fields(raw, 'routing input', ['adapter','workload','command','expectedValue','profile','provider']);
    workload = workloads.find(work => work === route.workload);
    if (!workload) invalid('Unsupported routing workload');
    if (data.workload !== undefined && data.workload !== workload) invalid('Conflicting task workload');
    if ((workload === 'verify' || workload === 'lookup') ? route.expectedValue !== undefined : route.command !== undefined) {
      invalid('Routing options do not match the workload');
    }
    if (workload === 'verify' || workload === 'lookup') selected = { adapter: 'deterministic', command: route.command };
    else if (workload === 'reasoning') {
      const provider=route.provider??(policy.codex?'codex':policy.antigravity?'antigravity':'codex');
      if(provider!=='codex'&&provider!=='antigravity')invalid('Unknown reasoning provider');
      if(provider==='antigravity'&&route.profile!==undefined)invalid('Codex profiles cannot be assigned to Antigravity');
      selected={adapter:provider,expectedValue:route.expectedValue,...(route.profile!==undefined&&{profile:route.profile})};
    }
    else selected = { adapter: 'ollama', purpose: workload, expectedValue: route.expectedValue };
  }
  const input = parseInput(selected, policy);
  if (raw.adapter === 'route' && raw.profile !== undefined && workload !== 'reasoning') invalid('Profile requires the reasoning workload');
  if(raw.adapter==='route'&&raw.provider!==undefined&&workload!=='reasoning')invalid('Provider requires the reasoning workload');
  if (workload && (workload === 'verify' || workload === 'lookup' ? input.adapter !== 'deterministic'
    : workload === 'reasoning' ? !['codex','antigravity'].includes(input.adapter) : input.adapter !== 'ollama' || input.purpose !== workload)) invalid('Task workload and adapter disagree');
  const required = input.adapter === 'ollama' ? capabilities.ollama.filter(item => item !== (input.purpose === 'summary' ? 'code' : 'summary')) : capabilities[input.adapter];
  const requiredCapabilities = unique(list(data.requiredCapabilities, 'task.requiredCapabilities', 8).map(value => {
    const capability = required.find(candidate => candidate === value);
    if (!capability) invalid(`Unsupported capability for ${input.adapter}`);
    return capability;
  }), 'task.requiredCapabilities');
  const checks = unique(list(data.checks, 'task.checks', 16).map(value => {
    const id = identifier(value, 'task.checks item');
    if (!policy.checks.has(id)) invalid(`Check is not in policy: ${id}`);
    return id;
  }), 'task.checks');
  if (!checks.length) invalid('At least one independent check is required');
  if (input.adapter === 'ollama' && !checks.some(id => policy.checks.get(id)?.verifyResult)) invalid('Ollama requires an independent result check');
  list(data.writePaths, 'task.writePaths', 0);
  const task: Task = { version: version(data.version, 'task'), id: identifier(data.id, 'task.id'),
    goal: string(data.goal, 'task.goal'), writePaths: [],
    readPaths: unique(list(data.readPaths, 'task.readPaths', 64).map(value => readPath(value, policy.workspace)), 'task.readPaths'),
    requiredCapabilities, timeoutMs: integer(data.timeoutMs, 'task.timeoutMs', 50, policy.maxTimeoutMs), checks, input,
    ...(workload && { workload }) };
  if (policy.sandbox) {
    if (input.adapter === 'deterministic') policyCommand(policy, task, policy.commands.get(input.command)!);
    for (const check of checks) policyCommand(policy, task, policy.checks.get(check)!.command);
  }
  return task;
}

export function policyCommand(policy: Policy, task: Task, command: Command): Command {
  if (!policy.sandbox) return command;
  if (relative(command.executable, process.execPath) !== '') invalid('Read-only sandbox requires the current Node executable');
  const allowed = task.readPaths.map(path => {
    readPath(path, policy.workspace);
    const target = realpathSync(resolve(policy.workspace, path));
    if (!statSync(target).isFile() || /[*,]/.test(target)) invalid('Read-only sandbox requires exact file grants');
    return target;
  });
  const [entry, ...args] = command.args;
  const controls = ['--permission', ...allowed.map(path => '--allow-fs-read=' + path)];
  if ((entry === '-e' || entry === '--eval') && args.length) {
    return { executable: process.execPath, args: [...controls, '-e', args[0], '--', ...args.slice(1)] };
  }
  if (!entry || entry.startsWith('-')) invalid('Read-only command requires a script or eval entry');
  const script = realpathSync(resolve(policy.workspace, entry));
  if (!allowed.includes(script)) invalid('Read-only script must be an exact task read grant');
  return { executable: process.execPath, args: [...controls, '--', script, ...args] };
}

export function parseWorkerResult(text: string): WorkerResult {
  const result = fields(JSON.parse(text), 'worker result', ['version', 'value']);
  const value = string(result.value, 'worker result.value', 512);
  if (!safeText(value)) invalid('Sensitive worker result');
  return { version: version(result.version, 'worker result'), value };
}
