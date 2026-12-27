import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { InvalidInput } from '../contract.ts';
import { redact } from '../security.ts';
import type { Git } from './repository.ts';

export function verifyChecks(git: Git, commit: string, worktree: string, checks: string[]) {
  return qualityCheck(git, commit, worktree, 'verification', checks);
}

type TestCase = { file: string; name: string; line: number; column: number; nesting: number; type: string; executed: boolean;
  status: 'passed' | 'failed' | 'skipped' | 'todo'; failureType?: string; code?: string; detail?: string };
type CheckOutput = { complete: boolean; cases: TestCase[]; diagnostics: string[] };
const runner = fileURLToPath(new URL('./check-runner.ts', import.meta.url));
const identity = (item: TestCase) => JSON.stringify([item.file, item.line, item.column, item.nesting, item.name, item.type]);

type BaselineCases = { coverage: string[]; failureDetails: string[] };

export function qualityCheck(git: Git, commit: string, cwd: string, id: string, checks: string[], baseline?: BaselineCases) {
  const files = git.files(commit);
  const check = checks[0]!;
  const python = /^test_\w+\.py$/.test(check);
  const isolated = checks.length === 1 && (python || /^[A-Za-z]\w*_test\.go$/.test(check));
  for (const path of checks) {
    if (!files.has(path) || /[\[\]{}]/.test(path) || (!isolated && !/\.(?:mjs|cjs|js)$/.test(path))) {
      throw new InvalidInput(`Missing or unsupported check: ${path}`);
    }
  }
  git.assertSnapshot(commit, cwd);
  const args = isolated ? [fileURLToPath(new URL('../../desktop/runtime-check.mjs', import.meta.url)), check,
    ...[...files.keys()].filter(name => python ? (name === 'requirements.txt' || (/^[A-Za-z]\w*\.py$/.test(name) && !name.startsWith('test_')))
      : /^[A-Za-z]\w*\.go$/.test(name) && !name.endsWith('_test.go'))] : [runner, ...checks.map(path => `./${path}`)];
  const startedAt = new Date().toISOString();
  const started = performance.now();
  const result = spawnSync(process.execPath, args, { cwd, timeout: isolated ? 75_000 : 18_000, maxBuffer: 128 * 1024, encoding: 'utf8',
    killSignal: 'SIGKILL', shell: false, windowsHide: true, env: { SystemRoot: process.env.SystemRoot,
      ...(isolated && { TEMP: process.env.TEMP, TMP: process.env.TMP, ProgramFiles: process.env.ProgramFiles, LOCALAPPDATA: process.env.LOCALAPPDATA,
        RIVYTT_CHECK_LEASES: process.env.RIVYTT_CHECK_LEASES, RIVYTT_CHECK_DOCKER: process.env.RIVYTT_CHECK_DOCKER }),
      WINDIR: process.env.WINDIR, LC_ALL: 'C', NODE_DISABLE_COMPILE_CACHE: '1' } });
  git.assertSnapshot(commit, cwd);
  let output: CheckOutput | undefined;
  try { output = JSON.parse(result.stdout ?? ''); } catch { /* Unreadable runner output is inconclusive. */ }
  const cases = output?.cases ?? [];
  const real = cases.filter(item => item.executed && item.type === 'test');
  const failing = cases.filter(item => item.status === 'failed');
  const failureKey = (item: TestCase) => [identity(item), item.failureType, item.code];
  const failures = failing.map(item => JSON.stringify(failureKey(item))).sort();
  const failureDetails = failing.map(item => JSON.stringify([...failureKey(item), item.detail?.replaceAll(cwd, '<worktree>')])).sort();
  const baselineFailures = new Set(baseline?.failureDetails ?? []);
  const coverage = real.map(identity).sort();
  const sameCoverage = !baseline || JSON.stringify(coverage) === JSON.stringify(baseline.coverage);
  const covered = checks.every(path => real.some(item => item.file === path));
  const counts = Object.fromEntries(['passed', 'failed', 'skipped', 'todo'].map(status => [status,
    real.filter(item => item.status === status).length])) as Record<TestCase['status'], number>;
  const status = !output?.complete || (result.status !== 0 && result.status !== 1) || result.error
    ? 'inconclusive' as const : !covered || !sameCoverage ? 'failed' as const
      : counts.skipped + counts.todo > 0 && !failures.length ? 'skipped' as const
        : result.status === 0 && counts.passed === real.length ? 'passed' as const : 'failed' as const;
  return { id, commit, cwd, checks, command: [process.execPath, ...args], node: process.version,
    git: git.text(['--version']), environment: { platform: process.platform, arch: process.arch, locale: 'C', testIsolation: isolated ? 'offline Docker' : 'process',
      childPermissions: isolated ? ['selected files', 'private scratch'] : ['fs.read:worktree'] }, startedAt, durationMs: Math.round(performance.now() - started),
    exitCode: result.status, signal: result.signal, error: (result.error as NodeJS.ErrnoException | undefined)?.code,
    tests: real.length, ...counts, status, verdict: status === 'passed' ? 'passed' as const : 'failed' as const,
    coverage, sameCoverage, covered, failures, failureDetails, preExisting: failureDetails.filter(item => baselineFailures.has(item)),
    introduced: failureDetails.filter(item => !baselineFailures.has(item)), resolved: [...baselineFailures].filter(item => !failureDetails.includes(item)),
    classification: status === 'passed' ? 'clear' : status === 'inconclusive' ? 'environmental'
      : counts.skipped + counts.todo > 0 || !covered || !sameCoverage ? 'gate_integrity' : 'deterministic',
    cases, diagnostics: output?.diagnostics ?? [], stderr: redact(result.stderr ?? ''), ...(output ? {} : { stdout: redact(result.stdout ?? '') }) };
}

export type QualityEvidence = ReturnType<typeof qualityCheck>;
