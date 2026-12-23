import { parseWorkerResult } from '../contract.ts';
import { fits, hardware, Ollama } from './client.ts';
import type { Backend, BenchmarkProfile, LocalWork } from './config.ts';

export const localCases: { purpose: LocalWork; prompt: string; expected: string }[] = [
  { purpose: 'summary', prompt: 'Classify this log as port_busy or missing_file. Log: server bind failed, EADDRINUSE, TCP 8080.', expected: 'port_busy' },
  { purpose: 'summary', prompt: 'Classify this log as port_busy or missing_file. Log: open config.json failed, ENOENT.', expected: 'missing_file' },
  { purpose: 'code', prompt: 'Evaluate JavaScript [2,3,5].reduce((sum, n) => sum + n, 0). Put the decimal number as a string in value.', expected: '10' },
  { purpose: 'code', prompt: 'Evaluate JavaScript ["a","b","c"].slice(1).join(","). Put the exact resulting string in value.', expected: 'b,c' },
];

export const outputInstruction = '\nReturn only JSON with version equal to 1 and value containing the requested result as a string.';

type Sample = { purpose: LocalWork; passed: boolean; totalMs?: number; loadMs?: number; outputTokens?: number; reason?: string };

export async function benchmark(host: string, tags: string[], backend: Backend, context: number, memoryMiB: number) {
  const client = () => new Ollama(host, AbortSignal.timeout(60_000));
  const inventory = await client().inspect();
  if (tags.some(tag => !inventory.models.some(model => model.name === tag))) throw new Error('A requested benchmark tag is not installed locally');
  const profile: BenchmarkProfile = { version: 1, server: inventory.server, backend, context, models: [] };
  const machine = hardware();
  const measurements = [];
  for (const model of inventory.models.filter(row => tags.includes(row.name))) {
    const samples: Sample[] = [];
    const loaded = await client().running();
    const budget = fits(model.size, context, memoryMiB, backend, hardware());
    if (loaded.length || !budget.allowed) {
      measurements.push({ tag: model.name, budget, skipped: loaded.length ? 'daemon_is_in_use' : 'hardware_budget' });
      continue;
    }
    const details = await client().show(model.name);
    if (details.context < context) { measurements.push({ tag: model.name, skipped: 'model_context' }); continue; }
    let confirmed = false;
    let residentMiB: number | undefined;
    let vramMiB: number | undefined;
    for (const example of localCases) {
      confirmed = false;
      try {
        const response = await client().generate(model.name, example.prompt + outputInstruction, context, backend, 120);
        confirmed = true;
        let actual: string | undefined;
        try { actual = parseWorkerResult(response.text).value; } catch { /* The sample records a failed structured-output check. */ }
        const resident = (await client().running()).find(item => item.digest === model.digest);
        residentMiB = resident ? Math.ceil(resident.size / 1024 ** 2) : undefined;
        vramMiB = resident?.size_vram !== undefined ? Math.ceil(resident.size_vram / 1024 ** 2) : undefined;
        const backendConfirmed = backend === 'cpu' ? vramMiB === 0 : (vramMiB ?? 0) > 0;
        samples.push({ purpose: example.purpose, totalMs: response.totalMs, loadMs: response.loadMs, outputTokens: response.outputTokens,
          reason: backendConfirmed ? response.reason : 'backend_unconfirmed', passed: backendConfirmed && response.reason !== 'length' && actual === example.expected });
      } catch (error) {
        samples.push({ purpose: example.purpose, passed: false, reason: (error as Error).message });
        break;
      }
    }
    if (confirmed) await client().unload(model.name);
    const qualified = (['summary','code'] as const).filter(purpose => samples.filter(sample => sample.purpose === purpose && sample.passed).length === 2);
    const times = samples.flatMap(sample => sample.totalMs ?? []).sort((a, b) => a - b);
    profile.models.push({ tag: model.name, digest: model.digest, qualified, medianMs: times[Math.floor(times.length / 2)] ?? 0 });
    measurements.push({ tag: model.name, quantization: model.details?.quantization_level, budget, residentMiB, vramMiB, samples });
    if (!confirmed) break; // Do not schedule another load after an ambiguous generation failure.
  }
  return { profile, machine, measurements };
}
