import { relative } from 'node:path';
import { run } from 'node:test';
import { redact } from '../security.ts';

const cwd = process.cwd();
const cases = [];
const diagnostics = [];
let complete = false;
let bytes = 0;
for await (const event of run({ files: process.argv.slice(2), isolation: 'process', concurrency: 1,
  execArgv: ['--permission', `--allow-fs-read=${cwd}`] })) {
  if (event.type === 'test:stdout' || event.type === 'test:stderr') {
    bytes += Buffer.byteLength(event.data.message);
    if (bytes > 32 * 1024) throw new Error('Check diagnostics exceed limit');
    diagnostics.push(event.data.message);
  } else if (event.type === 'test:summary' && !event.data.file) {
    complete = true;
  } else if (event.type === 'test:pass' || event.type === 'test:fail') {
    if (cases.length >= 256) throw new Error('Check case count exceeds limit');
    const item = event.data;
    const error = event.type === 'test:fail' ? event.data.details.error : undefined;
    const failure = error as (Error & { failureType?: string; cause?: { code?: string; message?: string } }) | undefined;
    const detail = failure?.cause?.message ?? failure?.message;
    cases.push({ file: relative(cwd, item.file ?? cwd).replaceAll('\\', '/'), name: redact(item.name), line: item.line,
      column: item.column, nesting: item.nesting, type: item.details.type, executed: Boolean(item.entryFile),
      status: item.skip ? 'skipped' : item.todo ? 'todo' : event.type === 'test:pass' ? 'passed' : 'failed',
      failureType: failure?.failureType, code: failure?.cause?.code, detail: detail && redact(detail).slice(0, 1000) });
  }
}
console.log(JSON.stringify({ complete, cases, diagnostics: diagnostics.length ? [redact(diagnostics.join(''))] : [] }));
process.exitCode = !complete || cases.some(item => item.status !== 'passed') ? 1 : 0;
