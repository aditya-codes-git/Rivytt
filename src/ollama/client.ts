import { request } from 'node:http';
import { spawnSync } from 'node:child_process';
import { availableParallelism, freemem, totalmem } from 'node:os';
import { join } from 'node:path';
import { digestPattern, localTag, loopback } from './config.ts';
import type { Backend } from './config.ts';

export const resultSchema = { type: 'object', properties: { version: { type: 'integer', enum: [1] }, value: { type: 'string' } },
  required: ['version','value'], additionalProperties: false };

type Model = { name: string; digest: string; size: number; details?: { quantization_level?: string }; remote_host?: string; remote_model?: string };
type ModelInfo = { capabilities?: string[]; details?: { format?: string }; model_info?: Record<string, unknown>; remote_host?: string; remote_model?: string };
type Generate = { model?: string; done?: boolean; done_reason?: string; response?: string; total_duration?: number; load_duration?: number;
  eval_count?: number; prompt_eval_count?: number; remote_host?: string; remote_model?: string };

export class OllamaError extends Error {
  readonly kind: 'oom' | 'http' | 'transport' | 'configuration';
  constructor(kind: OllamaError['kind'], message: string) { super(message); this.kind = kind; }
}

export class Ollama {
  readonly host: string;
  private readonly signal: AbortSignal;

  constructor(host: string, signal: AbortSignal) { this.host = loopback(host); this.signal = signal; }

  private json<T>(route: string, body?: object): Promise<T> {
    const payload = body && JSON.stringify(body);
    return new Promise((resolve, reject) => {
      const req = request(`${this.host}${route}`, { method: payload ? 'POST' : 'GET', agent: false, signal: this.signal,
        headers: payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : undefined }, res => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > 1024 * 1024) { req.destroy(new Error('Ollama response exceeds limit')); return; }
          chunks.push(chunk);
        });
        res.on('error', () => reject(new OllamaError('transport', `Interrupted response on ${route}`)));
        res.on('end', () => {
          let data;
          try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
          catch { reject(new OllamaError('transport', `Invalid JSON on ${route}`)); return; }
          if (res.statusCode !== 200 || typeof data?.error === 'string') {
            const oom = typeof data?.error === 'string' && /out of memory|not enough (?:system )?memory|requires more (?:system )?memory|failed to allocate/i.test(data.error);
            reject(new OllamaError(oom ? 'oom' : 'http', `Ollama ${route} failed (${res.statusCode})`));
          } else resolve(data as T);
        });
      });
      req.on('error', () => reject(new OllamaError('transport', `Connection failed on ${route}`)));
      req.end(payload);
    });
  }

  async inspect() {
    const status = await this.json<{ cloud?: { disabled?: boolean } }>('/api/status');
    if (status?.cloud?.disabled !== true) throw new OllamaError('configuration', 'Ollama cloud must be disabled');
    const version = await this.json<{ version: string }>('/api/version');
    const tags = await this.json<{ models: Model[] }>('/api/tags');
    if (typeof version?.version !== 'string' || !Array.isArray(tags?.models)) throw new OllamaError('configuration', 'Invalid Ollama inventory');
    const models = tags.models.filter(model => model && localTag.test(model.name) && digestPattern.test(model.digest)
      && Number.isSafeInteger(model.size) && model.size > 0 && !model.remote_host && !model.remote_model && !/[:-]cloud$/i.test(model.name));
    return { server: version.version, models };
  }

  async show(model: string) {
    const info = await this.json<ModelInfo>('/api/show', { model });
    const context = Object.entries(info?.model_info ?? {}).find(([key, value]) => key.endsWith('.context_length') && Number.isSafeInteger(value))?.[1];
    if (info?.remote_host || info?.remote_model || info?.details?.format !== 'gguf' || !Array.isArray(info.capabilities)
      || !info.capabilities.includes('completion') || typeof context !== 'number') {
      throw new OllamaError('configuration', 'Model must be installed local GGUF with completion and context metadata');
    }
    return { capabilities: info.capabilities, context };
  }

  async running() {
    const result = await this.json<{ models: (Model & { size_vram?: number; context_length?: number })[] }>('/api/ps');
    if (!Array.isArray(result?.models)) throw new OllamaError('configuration', 'Invalid running model inventory');
    return result.models;
  }

  async generate(model: string, prompt: string, context: number, backend: Backend, keepAlive: number, output = 192) {
    const result = await this.json<Generate>('/api/generate', { model, prompt, stream: false, think: false, format: resultSchema,
      keep_alive: keepAlive, options: { num_ctx: context, num_predict: output, temperature: 0,
        ...(backend === 'cpu' ? { num_gpu: 0, num_thread: Math.min(8, availableParallelism()) } : {}) } });
    if (result?.remote_host || result?.remote_model || result?.model !== model || result?.done !== true || typeof result.response !== 'string') {
      throw new OllamaError('transport', 'Unconfirmed or non-local generation');
    }
    return { text: result.response, reason: result.done_reason, totalMs: (result.total_duration ?? 0) / 1e6,
      loadMs: (result.load_duration ?? 0) / 1e6, inputTokens: result.prompt_eval_count ?? 0, outputTokens: result.eval_count ?? 0 };
  }

  async unload(model: string) {
    await this.json('/api/generate', { model, prompt: '', keep_alive: 0, stream: false });
  }
}

const mib = 1024 * 1024;
export function hardware() {
  const executable = process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'nvidia-smi.exe') : 'nvidia-smi';
  const gpu = spawnSync(executable, ['--query-gpu=name,memory.total,memory.free', '--format=csv,noheader,nounits'],
    { encoding: 'utf8', timeout: 2000, windowsHide: true });
  const devices = gpu.status === 0 ? gpu.stdout.trim().split(/\r?\n/).flatMap(line => {
    const match = /^(.*),\s*(\d+),\s*(\d+)$/.exec(line);
    return match ? [{ name: match[1], totalMiB: Number(match[2]), freeMiB: Number(match[3]) }] : [];
  }) : [];
  return { platform: process.platform, cores: availableParallelism(), totalRamMiB: Math.floor(totalmem() / mib),
    freeRamMiB: Math.floor(freemem() / mib), gpus: devices };
}

export function fits(size: number, context: number, budgetMiB: number, backend: Backend, host: ReturnType<typeof hardware>, loaded?: { size: number; size_vram?: number }) {
  // Size is an estimate of the load plus workspace. The configured ceiling also applies to warm models.
  const estimatedMiB = Math.ceil(size * 1.25 / mib) + 384 + Math.ceil(context / 8);
  const resident = backend === 'cpu' ? loaded?.size ?? 0 : loaded?.size_vram ?? 0;
  const availableMiB = (backend === 'cpu' ? Math.max(0, host.freeRamMiB - 1024) : Math.max(0, ...host.gpus.map(gpu => gpu.freeMiB - 512)))
    + Math.floor(Math.max(0, resident) / mib);
  return { allowed: estimatedMiB <= budgetMiB && estimatedMiB <= availableMiB && (backend === 'cpu' || host.gpus.length > 0),
    estimatedMiB, availableMiB };
}
