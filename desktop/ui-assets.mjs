import './command-types.mjs';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
const folder = 'desktop/ui/public'; mkdirSync(folder, { recursive: true });
for (const name of ['in-app-dialog.js', 'in-app-dialog.css']) copyFileSync(join('src/dashboard/public', name), join(folder, name));
copyFileSync('node_modules/@fontsource-variable/urbanist/files/urbanist-latin-wght-normal.woff2', folder + '/urbanist.woff2');
copyFileSync('node_modules/@fontsource-variable/urbanist/LICENSE', folder + '/Urbanist-OFL.txt');
copyFileSync('docs/design/assets/rivytt-glass-mark-concept.png', folder + '/rivytt-glass.png');
mkdirSync(folder + '/licenses', { recursive: true });
copyFileSync('node_modules/react/LICENSE', folder + '/licenses/React-MIT.txt');
copyFileSync('node_modules/react-dom/LICENSE', folder + '/licenses/ReactDOM-MIT.txt');
copyFileSync('desktop/ui/src/components/liquid-glass/LICENSE', folder + '/licenses/Liquid-Glass-MIT.txt');
copyFileSync('node_modules/@ui-sdk/core/LICENSE', folder + '/licenses/UI-SDK-Apache-2.0.txt');
copyFileSync('node_modules/tailwindcss/LICENSE', folder + '/licenses/Tailwind-CSS-MIT.txt');
const notices=[],seen=new Set();
function collectNotices(name,parent=resolve('.')) {
  const search=createRequire(join(parent,'package.json')).resolve.paths(name)||[];
  const directory=search.map(base=>join(base,name)).find(base=>existsSync(join(base,'package.json')));
  if(!directory)throw new Error('Missing Markdown dependency '+name);
  if(seen.has(directory))return;seen.add(directory);
  const metadata=JSON.parse(readFileSync(join(directory,'package.json'),'utf8'));
  const licenses=readdirSync(directory).filter(file=>/^licen[sc]e(?:\.|$)/i.test(file));
  if(!licenses.length)throw new Error('Missing license notice for '+name);
  notices.push(metadata.name+' '+metadata.version+'\n'+licenses.map(file=>readFileSync(join(directory,file),'utf8')).join('\n'));
  for(const dependency of Object.keys(metadata.dependencies||{}).sort())collectNotices(dependency,directory);
}
collectNotices('react-markdown');collectNotices('remark-gfm');
writeFileSync(folder+'/licenses/Markdown-notices.txt',notices.join('\n\n----------\n\n'));
