import { copyFileSync, mkdirSync } from 'node:fs';
const folder = 'desktop/ui/public'; mkdirSync(folder, { recursive: true });
copyFileSync('node_modules/@fontsource-variable/urbanist/files/urbanist-latin-wght-normal.woff2', folder + '/urbanist.woff2');
copyFileSync('node_modules/@fontsource-variable/urbanist/LICENSE', folder + '/Urbanist-OFL.txt');
copyFileSync('docs/design/assets/rivytt-glass-mark-concept.png', folder + '/rivytt-glass.png');
mkdirSync(folder + '/licenses', { recursive: true });
copyFileSync('node_modules/react/LICENSE', folder + '/licenses/React-MIT.txt');
copyFileSync('node_modules/react-dom/LICENSE', folder + '/licenses/ReactDOM-MIT.txt');
