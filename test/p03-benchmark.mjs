// Run serially after fixture creation. No model, network or private project access.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { cpus, totalmem, platform, release } from 'node:os';
import { contextIndex } from '../desktop/context.mjs';
const directory = resolve('.desktop/p03-completion');
mkdirSync(directory, { recursive: true });
const fixtures = [0, 1000, 10000].map(files => {
  const root = join(directory, 'scale-' + files); mkdirSync(root, { recursive: true });
  for (let index = 0; index < files; index++) {
    const file = join(root, 'file-' + String(index).padStart(5, '0') + '.js');
    if (!existsSync(file)) writeFileSync(file, 'export const value = 1;\n');
  }
  return { files, root };
});
const cases = [];
for (const fixture of fixtures) {
  const samples = [];
  for (let index = 0; index < 20; index++) {
    const start = performance.now(), result = contextIndex(fixture.root);
    if (result.files.length !== fixture.files) throw Error('Fixture inventory changed');
    samples.push(performance.now() - start);
  }
  const sorted = [...samples].sort((a, b) => a - b);
  cases.push({ files: fixture.files, samples, count: samples.length, p50Ms: (sorted[9] + sorted[10]) / 2, p95Ms: sorted[18], maxMs: sorted[19], targetMs: 1000, metDirectTarget: sorted[18] < 1000 });
}
const result = { node: process.version, platform: platform(), release: release(), cpu: cpus()[0].model, logicalCpus: cpus().length,
  memoryGiB: totalmem() / 1073741824, samplePolicy: '20 sequential observations per size, OS cache uncontrolled, fixture creation excluded, descriptive pilot percentiles', cases };
writeFileSync(join(directory, 'discovery-benchmark.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(cases.map(({ samples, ...value }) => value), null, 2));
