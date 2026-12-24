import { realpathSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { InvalidInput } from '../contract.ts';
import { gitPath } from '../git/plan.ts';
import { findGit, Git, oid, samePath } from '../git/repository.ts';

import { safeText, sensitivePath } from '../security.ts';
export { safeText, sensitivePath } from '../security.ts';

type Entry = { path: string; oid: string };
export type SourceRef = { path: string; oid: string; lines?: number; text?: string };

export function discover(repository: string) {
  const root = realpathSync(resolve(repository));
  const git = new Git(join(tmpdir(), `rivytt-map-${randomUUID()}`), findGit(), new Date().toISOString());
  const options = { cwd: root };
  if (!samePath(realpathSync(git.text(['rev-parse', '--show-toplevel'], options)), root)) throw new InvalidInput('Use the repository root');
  const base = git.sourceHead(root);
  const branch = git.text(['symbolic-ref', '-q', 'HEAD'], { ...options, allow: [0, 1] }) || null;
  const filterKeys = git.git(['config', '-z', '--name-only', '--get-regexp', '^filter\..*\.(clean|process|required)$'],
    { ...options, allow: [0, 1] }).stdout.toString('utf8').split('\0').filter(Boolean);
  const overrides = filterKeys.flatMap(key => ['-c', `${key}=${key.endsWith('.required') ? 'false' : ''}`]);
  const dirty = git.git([...overrides, 'status', '--porcelain=v1', '-z', '--untracked-files=normal', '--ignore-submodules=all', '--no-renames'], options).stdout.length > 0;
  const files = new Map<string, Entry>();
  let omitted = 0;
  for (const line of new TextDecoder('utf8', { fatal: true }).decode(git.git(['ls-tree', '-rz', '--full-tree', base], options).stdout).split('\0')) {
    if (!line) continue;
    const match = /^(?:100644|100755) blob ([0-9a-f]+)\t(.+)$/.exec(line);
    if (!match || sensitivePath(match[2]) || !safeText(match[2])) { omitted++; continue; }
    try { files.set(gitPath(match[2]), { path: match[2], oid: oid(match[1]) }); }
    catch (error) { if (!(error instanceof InvalidInput)) throw error; omitted++; }
  }
  const kind = (pattern: RegExp) => [...files.keys()].filter(path => pattern.test(path));
  const projects = kind(/(?:^|\/)(?:package\.json|pyproject\.toml|Cargo\.toml|go\.mod|Gemfile|pom\.xml|[^/]+\.csproj)$/i);
  const checks = kind(/(?:\.(?:test|spec)\.[cm]?[jt]sx?$|(?:^|\/)(?:test_[^/]+\.py|tests?\/))/i);
  const guidance = kind(/(?:^|\/)(?:AGENTS\.md|README(?:\.[a-z]+)?|CONTRIBUTING\.md)$/i);
  const configuration = kind(/(?:^|\/)(?:Dockerfile(?:\.[^/]+)?|compose\.ya?ml|tsconfig[^/]*\.json|vite\.config\.[^/]+|Makefile|\.github\/workflows\/[^/]+)$/i);
  const schemas = kind(/(?:^|\/)(?:migrations\/|schema(?:\.[^/]+)?$|openapi\.[^/]+$|[^/]+\.proto$)/i);
  const languages: Record<string, number> = {};
  for (const path of files.keys()) {
    const extension = /\.(?:([a-z][a-z0-9]{0,11}))$/i.exec(path)?.[1].toLowerCase();
    if (extension) languages[extension] = (languages[extension] ?? 0) + 1;
  }
  const read = (path: string, limit = 8192): SourceRef => {
    if (sensitivePath(path)) throw new InvalidInput(`Source path is excluded: ${path}`);
    const file = files.get(path);
    if (!file) throw new InvalidInput(`Source is not an eligible committed file: ${path}`);
    const size = Number(git.text(['cat-file', '-s', file.oid], options));
    if (!Number.isSafeInteger(size) || size > limit) throw new InvalidInput(`Source exceeds ${limit} bytes: ${path}`);
    let text: string;
    try { text = new TextDecoder('utf8', { fatal: true, ignoreBOM: true }).decode(git.git(['cat-file','blob',file.oid], options).stdout); }
    catch { throw new InvalidInput(`Source is not UTF-8 text: ${path}`); }
    if (!safeText(text)) throw new InvalidInput(`Source contains a credential-like value or binary data: ${path}`);
    return { ...file, text, lines: text.split('\n').length };
  };
  const scripts: { manifest: string; commands: string[]; dependencies: string[] }[] = [];
  for (const project of projects.filter(path => /(?:^|\/)package\.json$/i.test(path)).slice(0, 16)) {
    try {
      const manifest = JSON.parse(read(project, 32768).text!);
      const commands = Object.keys(manifest.scripts ?? {}).filter(key => /^[a-z0-9:_-]{1,64}$/i.test(key)).slice(0, 32);
      const dependencies = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies })
        .filter(key => /^[@a-z0-9/_.-]{1,100}$/i.test(key)).slice(0, 48).sort();
      scripts.push({ manifest: project, commands, dependencies });
    } catch { /* Inventory still lists manifests that cannot be safely parsed. */ }
  }
  if (git.sourceHead(root) !== base) throw new InvalidInput('HEAD changed during repository discovery');
  return { root, base, branch, dirty, files, read, overview: { paths: [...files.keys()].slice(0, 160),
    count: files.size, omitted, languages, projects: projects.slice(0, 32), checks: checks.slice(0, 40),
    guidance: guidance.slice(0, 24), configuration: configuration.slice(0, 24), schemas: schemas.slice(0, 24), scripts } };
}

export type Repository = ReturnType<typeof discover>;
