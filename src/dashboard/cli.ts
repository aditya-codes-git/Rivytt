import { parseArgs } from 'node:util';
import { InvalidInput } from '../contract.ts';
import { startDashboard } from './server.ts';

export const dashboardUsage = 'Dashboard:\n  node src/cli.ts dashboard --db <file>|--state <git-run> [--port <0-65535>] [--local-only]';

export async function dashboardCli(args: string[]) {
  if (args.length === 1 && ['--help','-h'].includes(args[0])) { console.log(dashboardUsage); return 0; }
  let values;
  try {
    ({ values } = parseArgs({ args, options: { db: { type: 'string', multiple: true }, state: { type: 'string', multiple: true },
      port: { type: 'string', multiple: true }, 'local-only': { type: 'boolean' } } }));
  } catch (error) { throw new InvalidInput((error as Error).message); }
  if ([values.db, values.state, values.port].some(value => value && (value.length !== 1 || !value[0]))) throw new InvalidInput(dashboardUsage);
  const port = values.port?.[0] ?? '4178';
  if (!/^\d{1,5}$/.test(port) || Number(port) > 65535) throw new InvalidInput('Invalid dashboard port');
  const dashboard = await startDashboard({ db: values.db?.[0], state: values.state?.[0], port: Number(port), localOnly: values['local-only'] });
  const signals: NodeJS.Signals[] = process.platform === 'win32' ? ['SIGINT','SIGTERM','SIGBREAK'] : ['SIGINT','SIGTERM'];
  let stop!: () => void;
  const stopped = new Promise<void>(resolve => { stop = resolve; });
  for (const signal of signals) process.on(signal, stop);
  console.log(JSON.stringify({ url: dashboard.url }));
  try { await stopped; await dashboard.close(); }
  finally { for (const signal of signals) process.off(signal, stop); }
  return 0;
}
