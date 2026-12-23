import { parseArgs } from 'node:util';
import { InvalidInput } from '../contract.ts';
import { writeNewJson } from '../git/state.ts';
import { benchmark } from './benchmark.ts';
import { hardware, Ollama } from './client.ts';
import { loopback } from './config.ts';

export const ollamaUsage = `Ollama:
  node src/cli.ts ollama inspect --host http://127.0.0.1:<port>
  node src/cli.ts ollama benchmark --host http://127.0.0.1:<port> --models <tags> --out <new-file> [--backend cpu|gpu] [--context 2048] [--memory-mib 7000]`;

export async function ollamaCli(args: string[]) {
  const [action, ...rest] = args;
  if (action === '--help' || action === '-h') { console.log(ollamaUsage); return 0; }
  if (action !== 'inspect' && action !== 'benchmark') throw new InvalidInput(ollamaUsage);
  let flags;
  try {
    flags = parseArgs({ args: rest, options: { host: { type: 'string' }, models: { type: 'string' }, out: { type: 'string' },
      backend: { type: 'string' }, context: { type: 'string' }, 'memory-mib': { type: 'string' } } }).values;
  } catch (error) { throw new InvalidInput((error as Error).message); }
  let host: string;
  try { host = loopback(flags.host); } catch (error) { throw new InvalidInput((error as Error).message); }
  const client = new Ollama(host, AbortSignal.timeout(10_000));
  if (action === 'inspect') {
    const inventory = await client.inspect();
    const models = [];
    for (const model of inventory.models.slice(0, 16)) {
      try { models.push({ ...model, ...await new Ollama(host, AbortSignal.timeout(5000)).show(model.name) }); }
      catch (error) { models.push({ ...model, unavailable: (error as Error).message }); }
    }
    console.log(JSON.stringify({ ...inventory, models, hardware: hardware() }, null, 2));
    return 0;
  }
  const tags = flags.models?.split(',') ?? [];
  const backend = flags.backend ?? 'cpu';
  const context = Number(flags.context ?? 2048);
  const budget = Number(flags['memory-mib'] ?? 7000);
  if (!flags.out || tags.length === 0 || tags.length > 16 || new Set(tags).size !== tags.length || (backend !== 'cpu' && backend !== 'gpu')
    || !Number.isInteger(context) || context < 1024 || context > 8192 || !Number.isInteger(budget) || budget < 1024 || budget > 262144) {
    throw new InvalidInput(ollamaUsage);
  }
  const report = await benchmark(host, tags, backend, context, budget);
  writeNewJson(flags.out, report);
  console.log(JSON.stringify(report, null, 2));
  return report.profile.models.some(model => model.qualified.length) ? 0 : 3;
}
