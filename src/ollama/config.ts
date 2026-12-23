export const workloads = ['lookup', 'verify', 'summary', 'code', 'reasoning'] as const;
export type Workload = typeof workloads[number];
export type LocalWork = 'summary' | 'code';
export type Backend = 'cpu' | 'gpu';
export type BenchmarkModel = { tag: string; digest: string; qualified: LocalWork[]; medianMs: number };
export type BenchmarkProfile = { version: 1; server: string; backend: Backend; context: number; models: BenchmarkModel[] };
export type OllamaPolicy = { host: string; profile: BenchmarkProfile; memoryMiB: number };

export function loopback(value: unknown): string {
  if (typeof value !== 'string' || !/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(value)
    || Number(value.split(':').at(-1)) > 65535) throw new Error('Ollama host must be http://127.0.0.1:<port>');
  return value;
}

export const localTag = /^[\w.-]+(?:\/[\w.-]+)*:[\w.-]+$/;
export const digestPattern = /^[a-f0-9]{64}$/;

export function parseOllama(value: unknown): OllamaPolicy {
  const data = value as OllamaPolicy;
  const profile = data?.profile;
  if (!data || typeof data !== 'object' || Object.keys(data).some(key => !['host','profile','memoryMiB'].includes(key))
    || !profile || profile.version !== 1 || typeof profile.server !== 'string' || !profile.server || profile.server.length > 80
    || !['cpu','gpu'].includes(profile.backend) || !Number.isInteger(profile.context) || profile.context < 1024 || profile.context > 8192
    || !Array.isArray(profile.models) || profile.models.length > 16 || !Number.isInteger(data.memoryMiB)
    || data.memoryMiB < 1024 || data.memoryMiB > 262144) throw new Error('Invalid Ollama policy or benchmark profile');
  const seen = new Set<string>();
  const models = profile.models.map(model => {
    if (!model || typeof model.tag !== 'string' || !localTag.test(model.tag) || !digestPattern.test(model.digest) || seen.has(model.tag)
      || !Number.isFinite(model.medianMs) || model.medianMs < 0 || !Array.isArray(model.qualified)
      || model.qualified.some(purpose => purpose !== 'summary' && purpose !== 'code')) throw new Error('Invalid benchmark model');
    seen.add(model.tag);
    return { tag: model.tag, digest: model.digest, qualified: [...new Set(model.qualified)], medianMs: model.medianMs };
  });
  return { host: loopback(data.host), memoryMiB: data.memoryMiB,
    profile: { version: 1, server: profile.server, backend: profile.backend, context: profile.context, models } };
}
