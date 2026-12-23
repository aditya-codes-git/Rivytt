import { closeSync, openSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { InvalidInput, parsePolicy, parseTask, readJson } from './contract.ts';
import { runAttempt } from './attempt.ts';
import type { Outcome } from './contract.ts';
import { schedule, scheduleUsage } from './scheduler/cli.ts';
import { gitCli, gitUsage } from './git/cli.ts';
import { plannerCli, plannerUsage } from './planner/cli.ts';
import { ollamaCli, ollamaUsage } from './ollama/cli.ts';
import { opsCli, opsUsage } from './ops/cli.ts';

const usage = 'Usage: node src/cli.ts run --policy <policy.json> --task <task.json> [--local-only] [--report <new.json>]';
const exitCodes: Record<Outcome, number> = {
  passed: 0, failed: 1, blocked_auth: 3, blocked_capacity: 4, blocked_local: 3, cancelled: 130, timed_out: 124, unresolved: 5,
};

async function main(args: string[]) {
  if (args[0] === 'ops') return opsCli(args.slice(1));
  if (args[0] === 'dashboard') return (await import('./dashboard/cli.ts')).dashboardCli(args.slice(1));
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) {
    const { dashboardUsage } = await import('./dashboard/cli.ts');
    console.log([usage, scheduleUsage, gitUsage, plannerUsage, ollamaUsage, opsUsage, dashboardUsage].join('\n'));
    return 0;
  }
  if (args[0] === 'schedule') return schedule(args.slice(1));
  if (args[0] === 'git') return gitCli(args.slice(1));
  if (args[0] === 'plan') return plannerCli(args.slice(1));
  if (args[0] === 'ollama') return ollamaCli(args.slice(1));
  if (args[0] !== 'run') throw new InvalidInput(usage);
  let values;
  try {
    ({ values } = parseArgs({ args: args.slice(1), options: {
      policy: { type: 'string', multiple: true }, task: { type: 'string', multiple: true }, report: { type: 'string', multiple: true },
      'local-only': { type: 'boolean' },
    } }));
  } catch (error) { throw new InvalidInput((error as Error).message); }
  if (values.policy?.length !== 1 || values.task?.length !== 1 || (values.report?.length ?? 0) > 1) throw new InvalidInput(usage);
  const [policyFile] = values.policy;
  const [taskFile] = values.task;
  const policy = parsePolicy(readJson(policyFile), policyFile);
  const task = parseTask(readJson(taskFile), policy);
  if ((values['local-only'] || policy.localOnly) && ['codex','antigravity'].includes(task.input.adapter)) throw new InvalidInput('Local-only execution cannot dispatch cloud workers');
  const reportPath = values.report?.[0];
  let reportFile: number | undefined;
  if (reportPath !== undefined) {
    // Reserve the path before dispatch so an existing file never gets overwritten.
    try { reportFile = openSync(reportPath, 'wx', 0o600); }
    catch { throw new InvalidInput(`Cannot create new report file: ${reportPath}`); }
  }
  const abort = new AbortController();
  const stop = () => abort.abort();
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  if (process.platform === 'win32') process.on('SIGBREAK', stop);
  try {
    const report = await runAttempt(task, policy, abort.signal);
    const json = `${JSON.stringify(report, null, 2)}\n`;
    process.stdout.write(json);
    if (reportFile !== undefined) writeFileSync(reportFile, json);
    return exitCodes[report.status];
  } finally {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
    if (process.platform === 'win32') process.off('SIGBREAK', stop);
    if (reportFile !== undefined) closeSync(reportFile);
  }
}

try { process.exitCode = await main(process.argv.slice(2)); }
catch (error) {
  if (error instanceof InvalidInput) { console.error(error.message); process.exitCode = 2; }
  else { console.error(`Rivytt could not complete the attempt: ${(error as Error).message}`); process.exitCode = 5; }
}
