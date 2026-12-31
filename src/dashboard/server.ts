import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { InvalidInput } from '../contract.ts';
import { cancelGit, decidePublication, reviewGit } from '../git/cli.ts';
import { Git, assertOwnedPath } from '../git/repository.ts';
import { IntegrationJournal, readGitRun, schedulerDb } from '../git/state.ts';
import { publication } from '../git/integrate.ts';
import { readEvidence } from '../git/quality.ts';
import type { QualityEvidence } from '../git/verify.ts';
import { inspect } from '../ops/cli.ts';
import { assertSchedulerDatabase } from '../ops/archive.ts';
import { artifactPath, readAttemptArtifact } from '../scheduler/artifacts.ts';
import { Journal } from '../scheduler/journal.ts';
import { redact } from '../security.ts';

const loopback = '127.0.0.1';
const idPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const taskPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const files = new Map([['/', ['index.html', 'text/html']], ['/app.js', ['app.js', 'text/javascript']],
  ['/theme.css', ['theme.css', 'text/css']], ['/in-app-dialog.css', ['in-app-dialog.css', 'text/css']],
  ['/in-app-dialog.js', ['in-app-dialog.js', 'text/javascript']]]);
const cli = fileURLToPath(new URL('../cli.ts', import.meta.url));
const send = (res: ServerResponse, value: unknown, status = 200) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(value));
};

function sequence(value: string | undefined | null, fallback = 0) {
  if (value == null) return fallback;
  if (!/^\d{1,16}$/.test(value) || !Number.isSafeInteger(Number(value))) throw new InvalidInput('Invalid event or history cursor');
  return Number(value);
}

async function body(req: IncomingMessage) {
  if (req.headers['content-type'] !== 'application/json') throw new InvalidInput('Expected application/json');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 16 * 1024) { req.resume(); throw new InvalidInput('Action payload exceeds limit'); }
    chunks.push(chunk);
  }
  try {
    const value: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error();
    return value as Record<string, unknown>;
  } catch { throw new InvalidInput('Invalid action payload'); }
}

function boundedLog(path: string, parent: string) {
  try {
    assertOwnedPath(parent, path);
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.size > 64 * 1024) return 'Executor log exceeds the dashboard limit.';
    return redact(readFileSync(path, 'utf8')).slice(-12000);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return '';
    throw error;
  }
}

export async function startDashboard(options: { db?: string; state?: string; port: number; localOnly?: boolean }) {
  if (Boolean(options.db) === Boolean(options.state)) throw new InvalidInput('Select exactly one dashboard database or Git run');
  const state = options.state && realpathSync(resolve(options.state));
  const pinned = state ? readGitRun(state).runId : undefined;
  const path = realpathSync(state ? schedulerDb(state) : resolve(options.db!));
  assertSchedulerDatabase(path);
  if (!state && /[\\/]tasks\.sqlite$/i.test(path)) {
    try { lstatSync(join(dirname(path), 'run.json')); throw new InvalidInput('Use --state for Git run controls'); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  }
  const journal = new Journal(path);
  const token = randomUUID();
  const coordinators = new Map<string, ChildProcess>();
  const streams = new Set<ServerResponse>();
  let authority = '';

  function runGit<T>(action: (run: ReturnType<typeof readGitRun>, db: IntegrationJournal, git: Git) => T) {
    if (!state) throw new InvalidInput('Open this run with dashboard --state for Git inspection');
    const run = readGitRun(state);
    const db = new IntegrationJournal(state);
    try { return action(run, db, new Git(state, run.git, run.stamp)); } finally { db.close(); }
  }

  function launch(id: string, replacingPaused = false) {
    if (coordinators.has(id) && !replacingPaused) return false;
    if (!coordinators.has(id) && coordinators.size >= 8) throw new InvalidInput('Dashboard coordinator limit reached');
    const args = state ? ['git', 'work', '--state', state] : ['schedule', 'work', '--db', path, '--run', id,
      ...(options.localOnly ? ['--local-only'] : [])];
    const child = spawn(process.execPath, [cli, ...args], { detached: true, stdio: 'ignore', shell: false, windowsHide: true });
    coordinators.set(id, child);
    const release = () => { if (coordinators.get(id) === child) coordinators.delete(id); };
    child.once('exit', release);
    child.once('error', release);
    child.unref();
    return true;
  }

  function snapshot(id: string) {
    const metrics = inspect(journal, id);
    const status = journal.status(id);
    const git = state ? runGit((run, db, repo) => {
      const gate = db.gate();
      const promotion = db.promotion();
      const binding = gate?.verdict === 'passed' && run.plan.quality ? publication(run, gate) : null;
      return { base: run.base, branch: run.branch, cancelled: db.isCancelled(), quality: Boolean(run.plan.quality),
        steps: db.steps().map(step => ({ ...step, conflict: step.conflict === null ? null : redact(step.conflict) })),
        candidate: gate?.commit, verdict: gate?.verdict, published: promotion?.done ? promotion.new_oid : null,
        staleBase: binding && !promotion?.done ? repo.sourceHead(run.repository) !== run.base : false,
        approval: binding && !promotion?.done ? { commit: binding.commit, current: db.canPublish(binding), last: db.decision(binding) } : null,
        decisions: db.decisions().map(row => ({ sequence: row.sequence, decision: row.decision, at: row.at, commit: row.binding.commit })) };
    }) : null;
    const rows = new Map(status.attempts.map(row => [row.id, row]));
    const metadata = journal.revision(id).metadata as { intents?: Record<string, { goal?: unknown }> } | null;
    return { ...metrics, graph: journal.graph(id).map(item => {
      const intent = metadata?.intents?.[item.id]?.goal;
      return { ...item, goal: redact(typeof intent === 'string' ? intent : item.goal) };
    }), coordinator: coordinators.has(id),
      attempts: metrics.attempts.map(attempt => ({ ...attempt, heartbeatAt: rows.get(attempt.id)?.heartbeat_at,
        leaseExpiresAt: rows.get(attempt.id)?.phase === 'running' ? rows.get(attempt.id)?.expires_at : undefined })),
      pausedAt: status.pausedAt, cancelledAt: status.cancelledAt, maxParallel: status.maxParallel,
      localOnly: status.localOnly || Boolean(options.localOnly) || Boolean(state), git };
  }

  function stream(res: ServerResponse, id: string, cursor: number) {
    if (streams.size >= 16) { send(res, { error: 'Too many live connections' }, 429); return; }
    streams.add(res);
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform' });
    res.flushHeaders();
    let lastPing = 0;
    const tick = () => {
      try {
        if (res.writableNeedDrain) return;
        const events = journal.events(id, cursor, 100);
        for (const event of events) {
          cursor = event.sequence;
          if (!res.write('id: ' + event.sequence + '\nevent: journal\ndata: ' + JSON.stringify(event) + '\n\n')) return;
        }
        if (Date.now() - lastPing >= 3000) {
          lastPing = Date.now();
          res.write('event: refresh\ndata: {}\n\n');
        }
      } catch { res.destroy(); }
    };
    const interval = setInterval(tick, 250);
    res.on('close', () => { clearInterval(interval); streams.delete(res); });
    tick();
  }

  async function handle(req: IncomingMessage, res: ServerResponse) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    if (req.socket.remoteAddress !== loopback || req.headers.host !== authority) { send(res, { error: 'Local dashboard only' }, 403); return; }
    const origin = 'http://' + authority;
    if ((req.headers.origin && req.headers.origin !== origin) || req.headers['sec-fetch-site'] === 'cross-site') {
      send(res, { error: 'Cross-origin request rejected' }, 403); return;
    }
    if (req.method !== 'GET' && req.method !== 'POST') { send(res, { error: 'Method not allowed' }, 405); return; }
    if (req.method === 'POST' && (req.headers.origin !== origin || req.headers['x-rivytt-control'] !== token)) {
      send(res, { error: 'Dashboard control authorization required' }, 403); return;
    }
    if (!req.url?.startsWith('/') || req.url.startsWith('//')) throw new InvalidInput('Invalid request target');
    const url = new URL(req.url, origin);
    const asset = files.get(url.pathname);
    if (req.method === 'GET' && asset) {
      res.writeHead(200, { 'Content-Type': asset[1] + '; charset=utf-8' });
      res.end(readFileSync(new URL('./public/' + asset[0], import.meta.url)));
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/session') {
      send(res, { token, mode: state ? 'git' : 'scheduler', localOnly: Boolean(state || options.localOnly) }); return;
    }
    if (req.method === 'GET' && url.pathname === '/api/runs') {
      const rows = journal.runs(sequence(url.searchParams.get('before'), Number.MAX_SAFE_INTEGER))
        .filter(row => !pinned || row.id === pinned);
      send(res, { runs: rows.map(row => ({ id: row.id, createdAt: row.created_at, state: journal.status(row.id).state })),
        before: rows.length === 50 ? rows.at(-1)!.ordinal : null }); return;
    }
    const [, api, collection, id, action, item, extra] = url.pathname.split('/');
    if (api !== 'api' || collection !== 'runs' || !idPattern.test(id ?? '') || extra || (pinned && id !== pinned)) {
      send(res, { error: 'Route or run not found' }, 404); return;
    }
    const status = journal.status(id);
    if (req.method === 'GET') {
      if (!action) send(res, snapshot(id));
      else if (action === 'events' && !item) {
        const header = req.headers['last-event-id'];
        stream(res, id, sequence(typeof header === 'string' && header ? header : url.searchParams.get('after')));
      } else if (action === 'attempts' && idPattern.test(item ?? '')) {
        const row = status.attempts.find(attempt => attempt.id === item);
        if (!row) { send(res, { error: 'Attempt not found in this run' }, 404); return; }
        const artifact = row.report_hash && readAttemptArtifact(path, row, journal.taskEnvelope(row));
        const report = artifact && artifact.receipt.hash === row.report_hash ? artifact.report : undefined;
        const output = (text?: string) => text ? redact(text).slice(-12000) : undefined;
        send(res, { id: row.id, phase: row.phase, evidence: row.report_hash, worker: report?.worker && {
          stdout: output(report.worker.process.stdout), stderr: output(report.worker.process.stderr), timing: report.worker.process.durationMs },
        checks: report?.checks.map(check => ({ id: check.id, status: check.status, reason: check.reason,
          stdout: output(check.process?.stdout), stderr: output(check.process?.stderr) })),
        log: boundedLog(artifactPath(path, row.id) + '.log', dirname(path)) });
      } else if (action === 'review' && taskPattern.test(item ?? '')) {
        const packet = runGit((run, db, git) => reviewGit(run, journal, db, git, item));
        const diff = redact(packet.diff);
        send(res, { task: packet.task, commit: packet.commit, packetHash: packet.packetHash, diff,
          previewRedacted: diff !== packet.diff, requirements: packet.requirements.map(redact), receipt: packet.receipt && {
            ...packet.receipt, notes: redact(packet.receipt.notes), reviewer: redact(packet.receipt.reviewer) } });
      } else if (action === 'gate' && !item) {
        const evidence = runGit((run, db) => {
          const gate = db.gate();
          if (!gate) throw new InvalidInput('Integration has no sealed gate evidence');
          const source = JSON.parse(gate.evidence);
          const report = readEvidence<QualityEvidence & { stages?: QualityEvidence[] }>(run.state, source);
          if (report.commit !== gate.commit || report.verdict !== gate.verdict) throw new Error('Gate evidence does not match journal');
          return { commit: gate.commit, verdict: gate.verdict, hash: source.hash, stages: (report.stages ?? [report]).map(stage => ({
            id: stage.id ?? 'regression', status: stage.status ?? stage.verdict, tests: stage.tests, passed: stage.passed,
            durationMs: stage.durationMs, introduced: stage.introduced?.length, preExisting: stage.preExisting?.length,
          })) };
        });
        send(res, evidence);
      } else send(res, { error: 'Route not found' }, 404);
      return;
    }
    if (action === 'review' && taskPattern.test(item ?? '')) {
      const receipt = await body(req);
      const packet = runGit((run, db, git) => {
        const source = reviewGit(run, journal, db, git, item);
        if (source.diff !== redact(source.diff)) throw new InvalidInput('Use the CLI to review this redacted preview');
        return reviewGit(run, journal, db, git, item, receipt);
      });
      send(res, { receipt: packet.receipt && { ...packet.receipt, notes: redact(packet.receipt.notes), reviewer: redact(packet.receipt.reviewer) } });
      return;
    }
    if (action !== 'control' || !['start','pause','resume','cancel','approve','reject'].includes(item)) {
      send(res, { error: 'Control not found' }, 404); return;
    }
    const input = await body(req);
    if (item === 'approve' || item === 'reject') {
      const commit = input.commit;
      if (typeof commit !== 'string' || Object.keys(input).length !== 1) throw new InvalidInput('Exact verified commit required');
      const receipt = runGit((run, db, git) => decidePublication(run, journal, db, git, commit, item));
      send(res, { decision: receipt.decision, commit: receipt.commit });
      return;
    }
    if (Object.keys(input).length) throw new InvalidInput('Unexpected control fields');
    if (item === 'pause') send(res, { changed: journal.pause(id) });
    else if (item === 'cancel') {
      const changed = state ? runGit((run, db, git) => cancelGit(run, journal, db, git)) : journal.cancel(id);
      if (changed || status.cancelledAt !== null) launch(id);
      send(res, { changed });
    } else {
      if (status.cancelledAt !== null || ['cancelled','unresolved','failed'].includes(status.state)) throw new InvalidInput('Run is terminal');
      if (item === 'resume') journal.resume(id);
      else if (status.pausedAt !== null) throw new InvalidInput('Resume the paused run');
      send(res, { started: launch(id, item === 'resume' && status.pausedAt !== null && !status.inFlight) }, 202);
    }
  }

  const server = createServer({ requestTimeout: 15000, headersTimeout: 10000, maxHeaderSize: 8192 }, (req, res) => {
    void handle(req, res).catch(error => {
      if (res.headersSent) { res.destroy(); return; }
      send(res, { error: error instanceof InvalidInput ? redact(error.message) : 'Dashboard operation failed' },
        error instanceof InvalidInput ? 400 : 500);
    });
  });
  server.maxConnections = 64;
  try {
    await new Promise<void>((ok, fail) => {
      server.once('error', fail);
      server.listen(options.port, loopback, () => { server.off('error', fail); ok(); });
    });
  } catch (error) { journal.close(); throw error; }
  const addr = server.address() as { port: number };
  authority = loopback + ':' + addr.port;
  return { url: 'http://' + authority, close: () => new Promise<void>((done, fail) => {
    for (const response of streams) response.destroy();
    server.close(error => { journal.close(); if (error) fail(error); else done(); });
    server.closeAllConnections();
  }) };
}
