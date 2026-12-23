import { parseWorkerResult } from '../contract.ts';
import type { Outcome, WorkerResult } from '../contract.ts';
import { outputInstruction } from './benchmark.ts';
import { fits, hardware, Ollama, OllamaError } from './client.ts';
import type { LocalWork, OllamaPolicy } from './config.ts';

export type LocalEvidence = { purpose: LocalWork; server?: string; model?: string; digest?: string; quantization?: string;
  backend: 'cpu' | 'gpu'; contexts: number[]; budgetMiB: number; estimatedMiB?: number; availableMiB?: number;
  totalMs?: number; loadMs?: number; inputTokens?: number; outputTokens?: number };
export type LocalResult = { evidence: LocalEvidence; result?: WorkerResult; failure?: { status: Exclude<Outcome,'passed'>; reason: string } };

export async function infer(client: Ollama, policy: OllamaPolicy, purpose: LocalWork, goal: string,
  expectedValue?: string, measure = hardware): Promise<LocalResult> {
  const evidence: LocalEvidence = { purpose, backend: policy.profile.backend, contexts: [], budgetMiB: policy.memoryMiB };
  const failure = (status: Exclude<Outcome, 'passed'>, reason: string): LocalResult => ({ evidence, failure: { status, reason } });
  const prompt = goal + outputInstruction;
  const context = policy.profile.context;
  // Leave space for model formatting and output. UTF-8 bytes are a conservative input bound.
  if (Buffer.byteLength(prompt) + 448 > context) return failure('blocked_local', 'local_context_budget');
  let inventory: Awaited<ReturnType<Ollama['inspect']>>;
  let running: Awaited<ReturnType<Ollama['running']>>;
  try {
    inventory = await client.inspect();
    evidence.server = inventory.server;
    if (inventory.server !== policy.profile.server) return failure('blocked_local', 'local_rebenchmark_required');
    running = await client.running();
  } catch (error) {
    return failure('blocked_local', error instanceof OllamaError && error.kind === 'configuration'
      ? 'local_server_policy_unverified' : 'local_server_unavailable');
  }
  if (running.length > 1) return failure('blocked_local', 'local_models_busy');
  const candidates = policy.profile.models.filter(model => model.qualified.includes(purpose))
    .sort((left, right) => Number(running[0]?.digest === right.digest) - Number(running[0]?.digest === left.digest) || left.medianMs - right.medianMs);
  if (!candidates.length) return failure('blocked_local', 'local_no_qualified_model');
  const host = measure();
  let rejected = 'local_model_missing_or_changed';
  for (const candidate of candidates) {
    const model = inventory.models.find(row => row.name === candidate.tag && row.digest === candidate.digest);
    if (!model) continue;
    if (running.length && running[0].digest !== model.digest) { rejected = 'local_models_busy'; continue; }
    if (running.length && (evidence.backend === 'cpu' ? running[0].size_vram !== 0 : (running[0].size_vram ?? 0) <= 0)) {
      rejected = 'local_backend_unverified';
      continue;
    }
    let details;
    try { details = await client.show(model.name); }
    catch { rejected = 'local_model_unverified'; continue; }
    if (details.context < context) { rejected = 'local_context_budget'; continue; }
    const budget = fits(model.size, context, policy.memoryMiB, evidence.backend, host, running[0]);
    evidence.estimatedMiB = budget.estimatedMiB;
    evidence.availableMiB = budget.availableMiB;
    if (!budget.allowed) { rejected = 'local_hardware_budget'; continue; }
    Object.assign(evidence, { model: model.name, digest: model.digest, quantization: model.details?.quantization_level });
    for (const window of [context, Math.floor(context / 2)]) {
      if (window < 1024 || Buffer.byteLength(prompt) + 448 > window) break;
      evidence.contexts.push(window);
      try {
        const answer = await client.generate(model.name, prompt, window, evidence.backend, running.length ? 120 : 0);
        Object.assign(evidence, { totalMs: answer.totalMs, loadMs: answer.loadMs, inputTokens: answer.inputTokens, outputTokens: answer.outputTokens });
        if (answer.reason === 'length') return failure('failed', 'local_truncated_result');
        let result: WorkerResult;
        try { result = parseWorkerResult(answer.text); }
        catch { return failure('failed', 'local_invalid_structured_result'); }
        if (expectedValue !== undefined && result.value !== expectedValue) return failure('failed', 'local_unexpected_result');
        return { evidence, result };
      } catch (error) {
        if (error instanceof OllamaError && error.kind === 'oom') continue;
        if (error instanceof OllamaError && error.kind === 'http') return failure('blocked_local', 'local_generation_rejected');
        return failure('unresolved', 'local_generation_unconfirmed');
      }
    }
    return failure('blocked_local', 'local_oom');
  }
  return failure('blocked_local', rejected);
}
