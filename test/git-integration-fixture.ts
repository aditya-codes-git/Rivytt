import { readGitRun, IntegrationJournal, schedulerDb } from '../src/git/state.ts';
import { integrate } from '../src/git/integrate.ts';
import { Git } from '../src/git/repository.ts';
import { Journal } from '../src/scheduler/journal.ts';

const run = readGitRun(process.argv[2]);
const scheduler = new Journal(schedulerDb(run.state));
const integration = new IntegrationJournal(run.state);
try {
  const result = integrate(run, scheduler, integration, new Git(run.state, run.git, run.stamp),
    () => process.kill(process.pid, 'SIGKILL'));
  throw new Error(`Fault injection did not run: ${JSON.stringify(result)}`);
} finally { integration.close(); scheduler.close(); }
