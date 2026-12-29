// Export the prototype without using the production PWA plugin or touching the game build.
import { build } from 'vite';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const dir = import.meta.dirname;
const [{ output }] = await build({
  root: dir,
  configFile: false,
  publicDir: false,
  build: { write: false, lib: { entry: join(dir, 'ui.js'), formats: ['iife'], name: 'NightArena' } },
});
const js = output.find((f) => f.type === 'chunk').code;
const css = output.find((f) => f.fileName.endsWith('.css')).source;
const read = (path) => readFile(join(dir, path), 'utf8');
const licenses = await Promise.all(
  ['fonts/LICENSE-barlow.txt', 'fonts/LICENSE-be-vietnam.txt', '../../node_modules/three/LICENSE'].map(read),
);
const html = (await read('index.html'))
  .replace('</head>', () => '<style>' + css + '</style></head>')
  .replace(
    /<script type="module" src="\.\/ui.js"><\/script>/,
    () => '<script>' + js.replace(/<\/script/gi, '<\\/script') + '</script>',
  );
await mkdir(join(dir, 'dist'), { recursive: true });
await writeFile(join(dir, 'dist/Jerry-UX.html'), html + '\n<!--\n' + licenses.join('\n') + '\n-->');
