import { parseWorkerResult } from './contract.ts';
import type { WorkerEvent, WorkerResult } from './contract.ts';

const maxLineBytes = 64 * 1024;
const maxEvents = 1024;
const stages = ['thread.started', 'turn.started', 'turn.completed'];
const itemTypes = ['item.started', 'item.updated', 'item.completed'];

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

type Block = 'blocked_auth' | 'blocked_capacity';

function classify(event: Record<string, unknown>): Block | undefined {
  const error = record(event.error);
  const code = error?.code ?? event.code;
  const status = error?.status ?? event.status;
  const message = String(error?.message ?? event.message ?? '').toLowerCase();
  if (status === 401 || ['authentication_required', 'invalid_api_key', 'token_expired'].includes(String(code))
    || /\b(401 unauthorized|not logged in|authentication required|access token (has )?expired)\b/.test(message)
    || /\b(error:|please)\s+(run|use)\s+[`']?codex login\b/.test(message)) return 'blocked_auth';
  if (status === 429 || ['rate_limit_exceeded', 'usage_limit_reached', 'insufficient_quota'].includes(String(code))
    || /\b(429 too many requests|usage limit (reached|exceeded)|rate limit (reached|exceeded)|hit your usage limit)\b/.test(message)) return 'blocked_capacity';
  return undefined;
}

export class CodexEvents {
  readonly events: WorkerEvent[] = [];
  private readonly seen = new Map<string, string>();
  private readonly decoder = new TextDecoder('utf-8', { fatal: true });
  private pending: Buffer[] = [];
  private pendingBytes = 0;
  private stage = 0;
  private failed = false;
  private providerError = false;
  private blocked?: Block;
  private capacityDenied = false;
  private hadItem = false;

  // Only an explicit terminal capacity denial before any items qualifies for T12 resume.
  get capacityBeforeOutput() { return this.capacityDenied && !this.hadItem && this.finalMessage === undefined; }
  private finalMessage?: string;
  private readonly allowItem?: (type: string) => boolean;

  constructor(allowItem?: (type: string) => boolean) { this.allowItem = allowItem; }

  push(chunk: Buffer) {
    let start = 0;
    for (let end = chunk.indexOf(10, start); end >= 0; end = chunk.indexOf(10, start)) {
      this.buffer(chunk.subarray(start, end));
      this.line();
      start = end + 1;
    }
    this.buffer(chunk.subarray(start));
  }

  finish(exitCode: number | null, diagnostic = ''): { result?: WorkerResult; blocked?: Block; reason?: string } {
    const completed = this.finishText(exitCode, diagnostic);
    if ('blocked' in completed) return { blocked: completed.blocked };
    if ('reason' in completed) return { reason: completed.reason };
    try { return { result: parseWorkerResult(completed.text) }; }
    catch { return { reason: 'codex_invalid_result' }; }
  }

  finishText(exitCode: number | null, diagnostic = ''): { text: string } | { blocked: Block } | { reason: string } {
    this.line();
    if (exitCode !== 0) {
      const blocked = this.blocked ?? classify({ message: diagnostic });
      return blocked ? { blocked } : { reason: 'codex_exit_nonzero' };
    }
    if (this.failed || this.providerError || this.stage !== stages.length || this.finalMessage === undefined) {
      return { reason: 'codex_incomplete_turn' };
    }
    return { text: this.finalMessage };
  }

  private buffer(chunk: Buffer) {
    if (chunk.length === 0) return;
    this.pendingBytes += chunk.length;
    if (this.pendingBytes > maxLineBytes) throw new Error('Codex event exceeds 64 KiB');
    this.pending.push(chunk);
  }

  private line() {
    if (this.pendingBytes === 0) return;
    const raw = this.decoder.decode(Buffer.concat(this.pending)).trim();
    this.pending = [];
    this.pendingBytes = 0;
    if (!raw) return;
    const data = record(JSON.parse(raw));
    if (!data || typeof data.type !== 'string' || !/^[a-zA-Z0-9_.-]{1,80}$/.test(data.type)) throw new Error('Invalid Codex event');
    const type = data.type;
    if (stages.includes(type) || type === 'turn.failed') {
      if (this.duplicate(type, raw)) return;
      if (this.failed || (type !== 'turn.failed' && stages[this.stage] !== type)
        || (type === 'turn.failed' && this.stage === stages.length)) throw new Error('Invalid Codex event order');
      if (type === 'turn.failed') this.fail(data);
      else this.stage++;
      this.add({ kind: type === 'turn.failed' ? 'provider_error' : 'lifecycle', type });
    } else if (type === 'error') {
      if (this.duplicate(`error:${raw}`, raw)) return;
      this.providerError = true;
      this.blocked ??= classify(data);
      this.add({ kind: 'provider_error', type });
    } else if (itemTypes.includes(type)) {
      this.hadItem = true;
      const item = record(data.item);
      if (!item || typeof item.id !== 'string' || typeof item.type !== 'string') throw new Error('Invalid Codex item');
      if (this.allowItem && !this.allowItem(item.type)) throw new Error('Unexpected Codex planner tool activity');
      const key = type === 'item.updated' ? `${type}:${raw}` : `${type}:${item.id}`;
      if (this.duplicate(key, raw)) return;
      if (this.stage !== 2 || this.failed) throw new Error('Codex item outside active turn');
      if (type === 'item.completed' && item.type === 'agent_message') {
        if (typeof item.text !== 'string') throw new Error('Invalid Codex agent message');
        this.finalMessage = item.text;
      }
      this.add({ kind: 'item', type });
    } else {
      this.add({ kind: 'unknown', type });
    }
  }

  private duplicate(key: string, raw: string): boolean {
    const prior = this.seen.get(key);
    if (prior === undefined) { this.seen.set(key, raw); return false; }
    if (prior !== raw) throw new Error('Conflicting duplicate Codex event');
    return true;
  }

  private fail(data: Record<string, unknown>) {
    this.failed = true;
    this.blocked ??= classify(data);
    const error = record(data.error);
    this.capacityDenied = error?.status === 429 || ['rate_limit_exceeded','usage_limit_reached','insufficient_quota'].includes(String(error?.code));
  }

  private add(event: WorkerEvent) {
    if (this.events.length >= maxEvents) throw new Error('Too many Codex events');
    this.events.push(event);
  }
}
