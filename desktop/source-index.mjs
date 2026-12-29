import { posix } from 'node:path';
import { setImmediate as yieldTurn } from 'node:timers/promises';

// Keep only one scope in the discovery worker. Never cache bodies or provider packets.
let cache;
const words = text => text.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().match(/[a-z][a-z0-9]+/g) || [];
const stem = path => path.replace(/\.[^.\/]+$/, '').replace(/\/index$/, '');
const isTest = path => /(?:^|[./_-])(?:tests?|spec|__tests__)(?:[./_-]|$)/i.test(path);

function parse(path, file) {
  const symbols = [], imports = new Set();
  let line = 0;
  for (const raw of file.text.split('\n', 20000)) {
    const source = raw.slice(0, 2048);
    if (symbols.length < 256) {
      const name = /\b(?:function|class|const|let|var|def|func|fn|interface|type|enum|struct)\s+([\w$]+)/.exec(source)?.[1]
        || /^\s*(?:public\s+|private\s+|async\s+)*([\w$]+)\s*\(/.exec(source)?.[1];
      if (name) symbols.push({line, tokens:words(name.slice(0,128))});
    }
    if (imports.size < 128) {
      for (const [, spec] of source.matchAll(/\b(?:from|require|import)\s*\(?\s*['"](\.[^'"]{1,240})['"]/g))
        imports.add(posix.join(posix.dirname(path),spec));
      const py = /^\s*(?:from|import)\s+(\.?[\w.]+)/.exec(source)?.[1];
      if (py && path.endsWith('.py')) imports.add(posix.join(py.startsWith('.')?posix.dirname(path):'.', py.replace(/^\./,'').replaceAll('.','/')));
    }
    line++;
  }
  return {hash:file.fileHash, symbols, imports:[...imports], test:isTest(path)};
}

export async function rankSources(index, scope, query, read, signal, budget, versions) {
  const previous = cache?.scope === scope ? cache.nodes : new Map();
  const nodes = new Map(), modules = new Map(), ranks = new Map();
  let parsed=0, reused=0, bytes=0, links=0, tests=0, visited=0;
  const terms = new Set(words(query).filter(w=>!['the','of','is','how','where','does','to','which','in','for','and','are','what','from','this','can'].includes(w)).slice(0,24));
  const wantTest = [...terms].some(t=>['test','tests','spec'].includes(t));
  for (const {path,bytes:size} of index.files) {
    if (++visited%32===0) await yieldTurn();
    signal.throwIfAborted();
    if (!/\.(?:[cm]?[jt]sx?|py|rs|go)$/i.test(path) || bytes+size>budget) continue;
    bytes+=size;
    // Metadata shortcuts apply only to ranking. Preview, approval, citations
    // and dispatch always reopen the source and check content hashes.
    const version=versions.get(path);
    let node=previous.get(path);
    if (version && node?.version===version) reused++;
    else {
      let file;
      try { file=read(index.root,path); } catch { continue; }
      node={...parse(path,file),version};
      parsed++;
    }
    nodes.set(path,node);
    const key=stem(path);
    modules.set(key,modules.has(key)?null:path);
    const rank={score:0,line:0,reasons:[]};
    for (const {line,tokens} of node.symbols) {
      const score=[...new Set(tokens)].filter(t=>terms.has(t)).length*9;
      if (score>rank.score) Object.assign(rank,{score,line,reasons:['Symbol at line '+(line+1)]});
    }
    if (node.test && wantTest && rank.score) rank.score+=8;
    ranks.set(path,rank);
  }
  // Resolve against this inventory only. One hop prevents cyclic score amplification.
  const seeds=new Set([...nodes.keys()].filter(path=>ranks.get(path).score || words(stem(path)).some(w=>terms.has(w))));
  for (const [path,node] of nodes) {
    const targets=new Set(node.imports.map(spec=>nodes.has(spec)?spec:modules.get(spec) || modules.get(stem(spec))));
    if (node.test) targets.add(modules.get(stem(path).replace(/[._-](test|spec)$/i,'')));
    for (const target of targets) {
      if (!target || target===path) continue;
      links++;
      if (node.test) tests++;
      for (const [a,b] of [[path,target],[target,path]]) {
        if (!seeds.has(a)) continue;
        const rank=ranks.get(b);
        if (rank.linked) continue;
        rank.linked=true;
        rank.score+=nodes.get(b).test && wantTest ? 20 : 5;
        rank.reasons.push(node.test?'Related test':b===target?'Imported module':'Imports a match');
      }
    }
  }
  signal.throwIfAborted();
  cache={scope,nodes};
  return {ranks,nodes,stats:{parsed,reused,links,tests,bytes}};
}
