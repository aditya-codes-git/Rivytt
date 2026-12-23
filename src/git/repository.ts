import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { InvalidInput } from '../contract.ts';
import { checkWriteScope, gitPath, pathKey } from './plan.ts';
import type { GitTask } from './plan.ts';
import { operatorEnvironment, sensitivePath } from '../security.ts';

type ObjectFormat = 'sha1' | 'sha256';
type TreeFile = { mode: string; oid: string; path: string };

export class GitConflict extends Error {
  readonly detail: string;
  constructor(detail: string) {
    super('Git merge conflict');
    this.detail = detail;
  }
}

export function inside(parent: string, child: string) {
  const path = relative(parent, child);
  return !isAbsolute(path) && path !== '..' && !path.startsWith(`..${sep}`);
}

export const samePath = (left: string, right: string) => relative(left, right) === '';

export function canonicalDestination(input: string): string {
  const path = resolve(input);
  if (existsSync(path)) return realpathSync(path);
  const parent = dirname(path);
  if (parent === path) throw new InvalidInput(`Cannot resolve path ${input}`);
  return join(canonicalDestination(parent), relative(parent, path));
}

export function assertOwnedPath(state: string, path: string) {
  if (!inside(state, path) || samePath(state, path) || !samePath(canonicalDestination(path), path)) {
    throw new InvalidInput('Git run path leaves its private state directory');
  }
}

export function findGit() {
  const name = process.platform === 'win32' ? 'git.exe' : 'git';
  for (const directory of (process.env.PATH ?? '').split(delimiter)) {
    if (!isAbsolute(directory)) continue;
    const executable = join(directory, name);
    if (existsSync(executable)) return realpathSync(executable);
  }
  throw new InvalidInput('Git executable is unavailable');
}

export class Git {
  readonly state: string;
  readonly bare: string;
  readonly executable: string;
  readonly stamp: string;
  private readonly env: NodeJS.ProcessEnv;

  constructor(state: string, executable: string, stamp: string) {
    this.state = state;
    this.bare = join(state, 'objects.git');
    assertOwnedPath(state, this.bare);
    this.executable = executable;
    this.stamp = stamp;
    this.env = operatorEnvironment();
    Object.assign(this.env, { GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(state, 'empty-config'),
      GIT_ATTR_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0', GIT_NO_REPLACE_OBJECTS: '1',
      GIT_ALLOW_PROTOCOL: 'file', GIT_AUTHOR_NAME: 'Rivytt', GIT_AUTHOR_EMAIL: 'rivytt@local.invalid',
      GIT_COMMITTER_NAME: 'Rivytt', GIT_COMMITTER_EMAIL: 'rivytt@local.invalid',
      GIT_AUTHOR_DATE: stamp, GIT_COMMITTER_DATE: stamp, LC_ALL: 'C' });
  }

  git(args: string[], options: { cwd?: string; index?: string; input?: string | Buffer; inputFile?: number; outputFile?: number; allow?: number[] } = {}) {
    const command = ['--no-optional-locks', '-c', `core.hooksPath=${join(this.state, 'empty-hooks')}`,
      '-c', 'core.fsmonitor=false', '-c', 'gc.auto=0', '-c', 'maintenance.auto=false', '-c', 'commit.gpgSign=false',
      ...(process.platform === 'win32' ? ['-c', 'core.longpaths=true'] : []), ...args];
    const env = { ...this.env, ...(options.index && { GIT_INDEX_FILE: options.index }) };
    const output = spawnSync(this.executable, command, { cwd: options.cwd ?? this.bare, env, input: options.input,
      stdio: [options.inputFile ?? 'pipe', options.outputFile ?? 'pipe', 'pipe'],
      windowsHide: true, shell: false, timeout: 30_000, maxBuffer: 64 * 1024 * 1024 });
    if (output.error) throw output.error;
    if (output.status === null || !(options.allow ?? [0]).includes(output.status)) {
      throw new Error(`git ${args[0]} failed (${output.status ?? output.signal}): ${output.stderr.toString('utf8').trim().slice(0, 3000)}`);
    }
    return { code: output.status, stdout: output.stdout ?? Buffer.alloc(0), stderr: output.stderr };
  }

  text(args: string[], options?: Parameters<Git['git']>[1]) { return this.git(args, options).stdout.toString('utf8').trim(); }

  initialize(owner: string, base: string, format: ObjectFormat) {
    const names = this.git(['ls-tree', '-rz', '--name-only', oid(base)], { cwd: owner }).stdout.toString('utf8').split('\0');
    if (names.some(sensitivePath)) throw new InvalidInput('Private Git snapshots exclude tracked credential paths');
    this.git(['init', '--bare', `--object-format=${format}`, this.bare], { cwd: this.state });
    const snapshot = join(this.state, 'snapshot.pack');
    const out = openSync(snapshot, 'wx', 0o600);
    try { this.git(['pack-objects', '--stdout', '--revs'], { cwd: owner, input: `${oid(base)}\n`, outputFile: out }); }
    finally { closeSync(out); }
    const input = openSync(snapshot, 'r');
    try { this.git(['index-pack', '--stdin'], { inputFile: input }); }
    finally { closeSync(input); }
    this.files(base);
    this.git(['update-ref', '--no-deref', 'refs/rivytt/base', base, '0'.repeat(base.length)]);
    unlinkSync(snapshot);
  }

  sourceHead(owner: string) { return oid(this.text(['rev-parse', '--verify', 'HEAD^{commit}'], { cwd: owner })); }

  files(tree: string): Map<string, TreeFile> {
    const data = this.git(['ls-tree', '-rz', '--full-tree', oid(tree)]).stdout;
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(data);
    const names = new Map<string, string>();
    const files = new Map<string, TreeFile>();
    for (const line of decoded.split('\0').filter(Boolean)) {
      const match = /^(100644|100755) blob ([0-9a-f]+)\t(.+)$/.exec(line);
      if (!match) throw new InvalidInput('Snapshot contains a symlink, gitlink or unsupported tree entry');
      const [, mode, hash, name] = match;
      const path = gitPath(name);
      if (sensitivePath(path)) throw new InvalidInput('Private Git worktrees exclude tracked credential paths');
      const parts = path.split('/');
      for (let count = 1; count <= parts.length; count++) {
        const prefix = parts.slice(0, count).join('/');
        const key = pathKey(prefix);
        const prior = names.get(key);
        if (prior !== undefined && prior !== prefix) throw new InvalidInput(`Aliased Git tree paths: ${prior} and ${prefix}`);
        names.set(key, prefix);
      }
      files.set(path, { mode, oid: oid(hash), path });
    }
    return files;
  }

  edit(base: string, task: GitTask, protectedPaths: string[], index: string) {
    const files = this.files(base);
    this.git(['read-tree', oid(base)], { index });
    const changes: string[] = [];
    for (const edit of task.edits) {
      checkWriteScope(task, protectedPaths, edit.path);
      const current = files.get(edit.path);
      const currentText = current ? new TextDecoder('utf8', { fatal: true, ignoreBOM: true })
        .decode(this.git(['cat-file', 'blob', current.oid]).stdout) : null;
      if (currentText !== edit.before) throw new InvalidInput(`Stale edit precondition at ${edit.path}`);
      if (edit.after === null) changes.push(`0 ${'0'.repeat(base.length)}\t${edit.path}\0`);
      else {
        const hash = oid(this.text(['hash-object', '-w', '--stdin'], { input: Buffer.from(edit.after) }));
        changes.push(`${current?.mode ?? '100644'} ${hash}\t${edit.path}\0`);
      }
    }
    this.git(['update-index', '-z', '--index-info'], { index, input: changes.join('') });
    const tree = oid(this.text(['write-tree'], { index }));
    this.files(tree);
    const candidate = this.commit(tree, [base], `Rivytt task ${task.id}`);
    this.checkCandidate(base, candidate, task, protectedPaths);
    return candidate;
  }

  checkCandidate(base: string, candidate: string, task: GitTask, protectedPaths: string[]) {
    if (this.text(['show', '-s', '--format=%P', oid(candidate)]) !== oid(base)) throw new InvalidInput('Candidate has the wrong parent');
    const changed = this.checkDelta(base, candidate, task, protectedPaths);
    if (changed.length !== task.edits.length || task.edits.some(edit => !changed.includes(edit.path))) {
      throw new InvalidInput('Candidate changed a different set of files from the accepted edits');
    }
    const files = this.files(candidate);
    const oldFiles = this.files(base);
    for (const edit of task.edits) {
      const actual = files.get(edit.path);
      if (edit.after === null ? actual !== undefined : actual?.oid !== blobHash(edit.after, candidate.length)
        || actual.mode !== (oldFiles.get(edit.path)?.mode ?? '100644')) {
        throw new InvalidInput(`Candidate content disagrees with the accepted edit at ${edit.path}`);
      }
    }
  }

  checkDelta(base: string, candidate: string, task: GitTask, protectedPaths: string[]) {
    oid(base); oid(candidate);
    const changed = this.git(['diff-tree', '--no-commit-id', '--name-only', '--no-renames', '-r', '-z', base, candidate])
      .stdout.toString('utf8').split('\0').filter(Boolean);
    for (const path of changed) checkWriteScope(task, protectedPaths, path);
    return changed;
  }

  merge(before: string, candidate: string, message: string) {
    oid(before); oid(candidate);
    if (this.git(['merge-base', '--is-ancestor', candidate, before], { allow: [0, 1] }).code === 0) return before;
    const result = this.git(['merge-tree', '--write-tree', '--name-only', before, candidate], { allow: [0, 1] });
    if (result.code === 1) throw new GitConflict(result.stdout.toString('utf8').slice(0, 4000));
    const tree = oid(result.stdout.toString('utf8').split(/\r?\n/)[0]);
    this.files(tree);
    return this.commit(tree, [before, candidate], message);
  }

  commit(tree: string, parents: string[], message: string) {
    return oid(this.text(['commit-tree', oid(tree), ...parents.flatMap(parent => ['-p', oid(parent)]), '-m', message]));
  }

  readRef(ref: string): string | null {
    const result = this.git(['show-ref', '--exists', ref], { allow: [0, 2] });
    return result.code === 2 ? null : oid(this.text(['show-ref', '--verify', '--hash', ref]));
  }

  createRef(ref: string, commit: string) {
    if (!/^refs\/(?:heads\/rivytt|rivytt\/candidates)\/[0-9a-f-]{36}$/.test(ref)) throw new Error('Unsafe output ref');
    oid(commit);
    this.git(['update-ref', '--no-deref', ref, commit, '0'.repeat(commit.length)]);
  }

  worktree(commit: string, path: string) {
    const files = this.files(commit);
    assertOwnedPath(this.state, path);
    if (existsSync(path)) throw new Error('Worktree path is already occupied');
    this.git(['worktree', 'add', '--detach', '--no-checkout', '--lock', path, oid(commit)]);
    this.git(['read-tree', commit], { cwd: path });
    if (files.size) {
      const blobs = this.git(['cat-file', '--batch'], { input: Array.from(files.values(), file => `${file.oid}\n`).join('') }).stdout;
      let offset = 0;
      for (const entry of files.values()) {
        const newline = blobs.indexOf(10, offset);
        const header = /^([0-9a-f]+) blob (\d+)$/.exec(blobs.subarray(offset, newline).toString('ascii'));
        if (newline < 0 || header?.[1] !== entry.oid) throw new Error('Invalid Git blob stream');
        const end = newline + 1 + Number(header[2]);
        if (blobs[end] !== 10) throw new Error('Incomplete Git blob stream');
        const file = join(path, entry.path);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, blobs.subarray(newline + 1, end), { flag: 'wx', mode: entry.mode === '100755' ? 0o755 : 0o644 });
        offset = end + 1;
      }
    }
    this.assertSnapshot(commit, path);
  }

  assertSnapshot(commit: string, path: string) {
    assertOwnedPath(this.state, path);
    if (lstatSync(path).isSymbolicLink() || !samePath(realpathSync(path), path)) throw new Error('Worktree path changed');
    const files = this.files(commit);
    const directories = new Set<string>();
    for (const file of files.keys()) {
      const parts = file.split('/');
      for (let count = 1; count < parts.length; count++) directories.add(parts.slice(0, count).join('/'));
    }
    const walk = (prefix: string) => {
      for (const entry of readdirSync(join(path, prefix), { withFileTypes: true })) {
        if (!prefix && entry.name === '.git' && entry.isFile()) continue;
        const name = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.isDirectory() && directories.has(name)) walk(name);
        else {
          const expected = files.get(name);
          if (!entry.isFile() || !expected || blobHash(readFileSync(join(path, name)), commit.length) !== expected.oid) {
            throw new InvalidInput(`Worktree differs from verified commit: ${name}`);
          }
          files.delete(name);
        }
      }
    };
    walk('');
    if (files.size || this.sourceHead(path) !== commit) throw new InvalidInput('Worktree does not contain the expected commit');
  }
}

export function oid(value: string) {
  if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(value)) throw new InvalidInput('Expected a full Git object ID');
  return value;
}

function blobHash(input: string | Buffer, oidLength: number) {
  const bytes = Buffer.isBuffer(input) ? input : Buffer.from(input);
  return createHash(oidLength === 40 ? 'sha1' : 'sha256').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
}
