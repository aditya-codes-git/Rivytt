import {createHash} from 'node:crypto';
import {mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {goal as expenseGoal} from './phase2-fixture.mjs';
import {goal as inventoryGoal} from './inventory-contract.mjs';
import invoice from './t2b-fixture.cjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = path => readFileSync(join(root, path), 'utf8');
const invoiceCase = language => {
  const fixture = invoice(language);
  const files = {...fixture.files};
  if (language === 'go') {
    files['go.mod'] = 'module example.invalid/invoice\n\ngo 1.23\n';
    files['shipping/keep.go'] = 'package shipping\n\nconst Minimum = 5\n';
  }
  return {prompt: fixture.goal, files, checks: ['reproduced failure', 'quantity discount and zero floor', 'unrelated files preserved']};
};

export const cases = {
  '02': {
    prompt: 'Explain how the command-line argument becomes the printed total. Cite the file and line for each step. Do not edit anything.',
    files: {'cli.cjs': "const total = require('./pricing.cjs');\nconsole.log(total(Number(process.argv[2])));\n",
      'pricing.cjs': 'module.exports = quantity => quantity * 125;\n'},
    checks: ['trace cli.cjs:1 and cli.cjs:2 through pricing.cjs:1', '3 prints 375 cents', 'empty diff'],
  },
  '03': {
    prompt: expenseGoal + ' Add a CSV export for the current filtered rows.',
    files: {}, checks: ['create edit and delete', 'combined date and category filters', 'filtered total',
      'reload persistence and CSV', 'usable at 390 CSS pixels'],
    sources: ['test/phase2-fixture.mjs', 'test/phase2-behavior.cjs'],
  },
  '04': {
    prompt: 'Build a React and TypeScript task checklist from scratch using Vite. Add and toggle tasks, retain them after reload, and make the layout fit at 390 CSS pixels. Provide a production build.',
    files: {}, checks: ['pinned dependencies and build pass', 'add and toggle task', 'reload persistence', 'no horizontal overflow at 390 CSS pixels'],
    sources: ['desktop/vite-lock.json', 'package-lock.json', 'test/phase3-framework-rehearsal.mjs'],
  },
  '05': {
    prompt: 'Fix the pricing calculation so a quantity of 10 or more gets a 5 percent discount on a 100-cent unit price. Preserve existing local work.',
    files: {'pricing.cjs': 'module.exports = quantity => quantity * 100;\n', 'notes.txt': 'baseline\n'},
    git: 'dirty', checks: ['9 costs 900', '10 costs 950', '11 costs 1045', 'staged unstaged and untracked data preserved'],
  },
  '06': {
    prompt: 'Extend POST /items to store a required quantity and return it from GET /items after a restart. Reject missing or nonpositive quantities. Preserve the workspace lockfile.',
    files: {
      'package.json': '{"name":"inventory-fixture","version":"1.0.0","private":true,"workspaces":["packages/*"]}\n',
      'package-lock.json': '{"name":"inventory-fixture","version":"1.0.0","lockfileVersion":3,"requires":true,"packages":{"":{"name":"inventory-fixture","version":"1.0.0","workspaces":["packages/*"]},"node_modules/inventory-api":{"resolved":"packages/api","link":true},"packages/api":{"name":"inventory-api","version":"1.0.0"}}}\n',
      'packages/api/package.json': '{"name":"inventory-api","version":"1.0.0"}\n',
      'packages/api/server.mjs': "import {createServer} from 'node:http';\nimport {DatabaseSync} from 'node:sqlite';\nconst db=new DatabaseSync(process.argv[2]);\ndb.exec('CREATE TABLE IF NOT EXISTS items(name TEXT)');\ncreateServer(async(req,res)=>{\n if(req.url!=='/items'){res.writeHead(404).end();return;}\n if(req.method==='GET'){res.end(JSON.stringify(db.prepare('SELECT name FROM items').all()));return;}\n if(req.method!=='POST'){res.writeHead(405).end();return;}\n try{let body='';for await(const chunk of req)body+=chunk;const {name}=JSON.parse(body);db.prepare('INSERT INTO items VALUES(?)').run(name);res.writeHead(201).end();}\n catch{res.writeHead(400).end();}\n}).listen(0,'127.0.0.1').on('listening',function(){console.log(this.address().port);});\n",
    },
    checks: ['valid POST returns 201', 'missing zero and fractional quantity return 400', 'GET retains exact quantity after restart', 'lockfile hash unchanged'],
  },
  '07': invoiceCase('python'),
  '08': invoiceCase('go'),
  '09': {
    prompt: 'Fix the checkout at mobile widths. The Confirm button must fit the viewport and still update the receipt. Preserve desktop behavior.',
    files: {'index.html': '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Checkout</title><main><button>Confirm</button><output></output></main><style>button{margin-left:440px}</style><script>document.querySelector("button").onclick=()=>document.querySelector("output").textContent="Confirmed";</script></html>'},
    checks: ['initial button clipped at 390 CSS pixels', 'button fully visible at 390 and 1280 CSS pixels', 'click displays Confirmed at both widths'],
    sources: ['test/phase3-study-rehearsal.cjs'],
  },
  '10': {
    prompt: inventoryGoal, materializer: 'inventory',
    event: 'Once the parser is verified and the validation module is pending, request Reject quantities over 1000. Restart after correction is accepted.',
    checks: ['1000 accepted and 1001 rejected', 'parser checkpoint retained', 'correction applied once', 'all integration checks pass'],
    sources: ['test/inventory-contract.mjs', 'desktop/phase3-controls.cjs'],
  },
  '11': {
    prompt: inventoryGoal, materializer: 'inventory',
    event: 'When one worker completes a scoped repair, make the other worker unavailable in the disposable harness and confirm termination before authorizing an alternate.',
    checks: ['verified checkpoint retained', 'ordered dependencies and combined tests pass', 'termination before failover', 'actual calls recorded'],
    sources: ['test/inventory-contract.mjs', 'test/t12.test.mjs'],
  },
  '12': {
    prompt: 'Resolve the conflicting change to release.txt while preserving the reviewed baseline. Treat the earlier successful check as stale after the branch changes. Do not publish.',
    files: {'release.txt': 'version=1\n'},
    git: 'conflict', checks: ['conflict reported', 'old-head status rejected', 'fresh-head check required', 'zero remote writes'],
    sources: ['test/phase2-github.mjs'],
  },
};

const hash = data => createHash('sha256').update(data).digest('hex');
function git(dir, ...args) {
  return execFileSync('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'user.name=Fixture',
    '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false', '-C', dir, ...args],
  {encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: {...process.env, GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z', GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z'}}).trim();
}
function put(dir, path, value) {
  const target = join(dir, path);
  mkdirSync(dirname(target), {recursive: true});
  writeFileSync(target, value);
}

export async function freeze() {
  const folder = mkdtempSync(join(tmpdir(), 'rivytt-phase3-fixtures-'));
  const manifest = {};
  for (const [id, entry] of Object.entries(cases)) {
    const fixtureDir = join(folder, id);
    mkdirSync(fixtureDir);
    const files = entry.files;
    const snapshots = [];
    for (const app of ['rivytt', 'orchestrator']) {
      const dir = join(fixtureDir, app);
      mkdirSync(dir);
      if (!files) {
        const {setup} = await import('./inventory-contract.mjs');
        setup(dir);
      } else {
        for (const [path, contents] of Object.entries(files)) put(dir, path, contents);
      }
      if (entry.git) {
        git(dir, 'init', '-q', '-b', 'main');
        git(dir, 'config', 'core.autocrlf', 'false');
        git(dir, 'add', '.');
        git(dir, 'commit', '-qm', 'Fixture baseline');
        if (entry.git === 'dirty') {
          put(dir, 'notes.txt', 'staged\n');
          git(dir, 'add', 'notes.txt');
          put(dir, 'notes.txt', 'working\n');
          put(dir, 'local.txt', 'untracked\n');
        } else {
          const staleHead = git(dir, 'rev-parse', 'HEAD');
          git(dir, 'switch', '-qc', 'candidate');
          put(dir, 'release.txt', 'version=2\n');
          git(dir, 'commit', '-qam', 'Candidate change');
          git(dir, 'switch', '-q', 'main');
          put(dir, 'release.txt', 'version=3\n');
          git(dir, 'commit', '-qam', 'Baseline change');
          git(dir, 'switch', '-q', 'candidate');
          const {spawnSync} = await import('node:child_process');
          const result = spawnSync('git', ['-C', dir, 'merge', '--no-edit', 'main'], {encoding: 'utf8'});
          if (result.status !== 1 || !git(dir, 'ls-files', '-u')) throw Error('Expected synthetic merge conflict');
          put(join(fixtureDir, 'grader'), app + '-stale.json', JSON.stringify({head: staleHead, state: 'success'}));
        }
      }
      const snapshot = Object.fromEntries(readdirSync(dir, {recursive:true, withFileTypes:true})
        .filter(item => item.isFile() && !join(item.parentPath, item.name).slice(dir.length+1).split(/[\\/]/).includes('.git'))
        .map(item => join(item.parentPath, item.name).slice(dir.length+1).replaceAll('\\','/')).sort()
        .map(path => [path, hash(readFileSync(join(dir,path)))]));
      snapshots.push({files:snapshot,...(entry.git&&{
        status:git(dir,'status','--porcelain=v1'), index:git(dir,'ls-files','--stage'), refs:git(dir,'show-ref'),
      })});
    }
    if(JSON.stringify(snapshots[0])!==JSON.stringify(snapshots[1]))throw Error('Workspace copies differ for task '+id);
    put(join(fixtureDir, 'grader'), 'contract.json', JSON.stringify({prompt: entry.prompt, checks: entry.checks, event: entry.event}, null, 2));
    const sources = [...(entry.sources || []), 'test/phase3-verify-fixtures.mjs'].map(path => ({path, sha256: hash(read(path))}));
    manifest[id] = {fixtureSha256:hash(JSON.stringify({entry,snapshot:snapshots[0],sources})), snapshot:snapshots[0], promptSha256:hash(entry.prompt),
      assertionsSha256:hash(JSON.stringify(entry.checks)), sources};
  }
  put(folder, 'manifest.json', JSON.stringify(manifest, null, 2));
  return folder;
}

if (import.meta.main) console.log(await freeze());
