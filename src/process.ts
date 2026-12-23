import { execFile, spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { clearTimeout, setTimeout } from 'node:timers';
import type { Command } from './contract.ts';
import { operatorEnvironment, redact } from './security.ts';

export type StopReason = 'cancelled' | 'timed_out' | 'output_limit' | 'protocol_error';
export type ProcessEvidence = {
  command: Command; cwd: string; startedAt: string; durationMs: number;
  environment: { node: string; platform: string; arch: string };
  exitCode: number | null; signal: string | null; stdoutBytes: number; stderrBytes: number;
  stdout?: string; stderr?: string; spawnError?: string; stopReason?: StopReason; terminationConfirmed?: boolean;
};
type RunOptions = {
  cwd: string; timeoutMs: number; maxOutputBytes: number; signal: AbortSignal;
  env?: NodeJS.ProcessEnv;
  stdin?: string; privateOutput?: boolean; onStdout?: (chunk: Buffer) => void; onStderr?: (chunk: Buffer) => void;
};
export type Terminator = (pid: number) => Promise<boolean>;

export async function terminateTree(pid: number): Promise<boolean> {
  if (process.platform === 'win32') {
    const taskkill = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'taskkill.exe');
    return new Promise(resolve => execFile(taskkill, ['/PID', String(pid), '/T', '/F'],
      { timeout: 2500, windowsHide: true }, error => resolve(!error)));
  }
  try { process.kill(-pid, 'SIGKILL'); return true; }
  catch { return false; }
}

type Exit = { code: number | null; signal: NodeJS.Signals | null };

async function waitForExit(closed: Promise<Exit>, timeoutMs: number): Promise<Exit | undefined> {
  let dispose = () => {};
  try {
    const timeout = new Promise<undefined>(resolve => {
      const timer = setTimeout(resolve, timeoutMs);
      dispose = () => clearTimeout(timer);
    });
    return await Promise.race([closed, timeout]);
  } finally { dispose(); }
}

function closeHandles(child: ChildProcess) {
  child.stdin?.destroy();
  child.stdout?.destroy();
  child.stderr?.destroy();
  child.unref();
}

export async function runProcess(command: Command, options: RunOptions, terminate = terminateTree): Promise<ProcessEvidence> {
  const { cwd, signal, timeoutMs, maxOutputBytes, privateOutput, onStdout } = options;
  const startedAt = new Date().toISOString();
  const started = performance.now();
  const environment = { node: process.version, platform: process.platform, arch: process.arch };
  const base = () => ({ command, cwd, startedAt, durationMs: Math.round(performance.now() - started), environment });
  const notStarted = { exitCode: null, signal: null, stdoutBytes: 0, stderrBytes: 0 };
  if (signal.aborted || timeoutMs <= 0) {
    return { ...base(), ...notStarted, stopReason: signal.aborted ? 'cancelled' : 'timed_out', terminationConfirmed: true };
  }

  let child: ReturnType<typeof spawn>;
  try {
    child = spawn(command.executable, command.args, {
      cwd, env: options.env ?? operatorEnvironment(), shell: false, windowsHide: true, detached: process.platform !== 'win32', stdio: ['pipe', 'pipe', 'pipe'],
    });
  } catch (error) {
    return { ...base(), ...notStarted, spawnError: (error as NodeJS.ErrnoException).code ?? 'spawn_failed' };
  }

  let spawnError: string | undefined;
  child.on('error', error => { spawnError = (error as NodeJS.ErrnoException).code ?? 'spawn_failed'; });
  const closed = new Promise<Exit>(resolve => child.once('close', (code, signal) => resolve({ code, signal })));
  const stdout: Buffer[] = [];
  const stderr: Buffer[] = [];
  let stdoutBytes = 0;
  let stderrBytes = 0;
  let stopReason: StopReason | undefined;
  let requestStop!: () => void;
  const stopRequested = new Promise<void>(resolve => { requestStop = resolve; });
  const stop = (reason: StopReason) => {
    if (stopReason === undefined) {
      stopReason = reason;
      requestStop();
    }
  };
  const abort = () => stop('cancelled');
  const receive = (chunk: Buffer, channel: 'stdout' | 'stderr') => {
    if (stopReason !== undefined) return;
    const remaining = maxOutputBytes - stdoutBytes - stderrBytes;
    const bounded = chunk.subarray(0, remaining);
    if (channel === 'stdout') stdoutBytes += bounded.length;
    else stderrBytes += bounded.length;
    if (!privateOutput) (channel === 'stdout' ? stdout : stderr).push(bounded);
    if (bounded.length < chunk.length) { stop('output_limit'); return; }
    const receiveChunk = channel === 'stdout' ? onStdout : options.onStderr;
    if (receiveChunk) {
      try { receiveChunk(bounded); }
      catch { stop('protocol_error'); }
    }
  };
  child.stdout?.on('data', chunk => receive(chunk, 'stdout'));
  child.stderr?.on('data', chunk => receive(chunk, 'stderr'));
  child.stdin?.on('error', () => { /* A child may exit without consuming stdin. */ });
  child.stdin?.end(options.stdin);
  signal.addEventListener('abort', abort, { once: true });
  if (signal.aborted) abort();
  const timer = setTimeout(() => stop('timed_out'), timeoutMs);

  try {
    let exit = await Promise.race([closed, stopRequested]);
    let terminationConfirmed: boolean | undefined;
    if (stopReason !== undefined) {
      const pid = child.pid;
      // A failed tree kill cannot establish whether descendants still exist.
      const treeStopped = pid === undefined || await terminate(pid).catch(() => false);
      if (!treeStopped && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      exit ??= await waitForExit(closed, 2000);
      terminationConfirmed = treeStopped && exit !== undefined;
      if (!exit) closeHandles(child);
    }
    return { ...base(), exitCode: exit?.code ?? null, signal: exit?.signal ?? null,
      stdoutBytes, stderrBytes, spawnError, stopReason, terminationConfirmed,
      ...(!privateOutput && { stdout: redact(Buffer.concat(stdout).toString('utf8')), stderr: redact(Buffer.concat(stderr).toString('utf8')) }) };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
  }
}
