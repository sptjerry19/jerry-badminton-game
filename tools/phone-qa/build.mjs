// The project's own production build plus the test layer. Nothing in src/ or vite.config.ts knows about it:
// a plugin given only here hands the running game to the layer and adds the layer's two files to the output.
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { build } from 'vite';

export const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..').replace(/^[a-z]:/, d => d.toUpperCase());
/** Appears in every file the layer adds or changes, so a build can be searched for it. */
export const MARK = '__phoneQa';
const MAIN = 'new Game(canvas, renderer).start();';

/** The layer as one script and one style sheet. */
async function layer() {
  const { output } = [await build({ configFile: false, root: HERE, base: '/badminton/', logLevel: 'error', publicDir: false, build: { write: false, lib: { entry: path.join(HERE, 'layer/main.ts'), formats: ['es'], fileName: 'layer' } } })].flat()[0];
  return { js: output.find(f => f.type === 'chunk').code, css: String(output.find(f => f.fileName.endsWith('.css')).source) };
}
function plugin({ js, css }) {
  let changed = false;
  return { name: 'phone-qa', enforce: 'pre',
    transform(code, id) {
      if (!id.replaceAll('\\', '/').endsWith('/src/main.ts')) return;
      if (code.split(MAIN).length !== 2) throw new Error(`src/main.ts no longer has exactly one "${MAIN}"`);
      changed = true; return { code: code.replace(MAIN, `(globalThis.${MARK} = { game: new Game(canvas, renderer), config: phoneQaConfig }).game.start();`) + "\nimport { config as phoneQaConfig } from './game/GameConfig';\n", map: null };
    },
    // Written with the other files, so the service worker's list has them too.
    generateBundle() { if (!changed) throw new Error('src/main.ts was not built'); this.emitFile({ type: 'asset', fileName: 'qa/layer.js', source: js }); this.emitFile({ type: 'asset', fileName: 'qa/layer.css', source: css }); },
    transformIndexHtml: () => [{ tag: 'link', attrs: { rel: 'stylesheet', href: '/badminton/qa/layer.css' }, injectTo: 'head' }, { tag: 'script', attrs: { type: 'module', src: '/badminton/qa/layer.js' }, injectTo: 'body' }] };
}
/** Build the game into `out`, with the layer unless `plain`. */
export async function buildGame(out, { plain = false } = {}) {
  await build({ root: ROOT, configFile: path.join(ROOT, 'vite.config.ts'), logLevel: 'error', plugins: plain ? [] : [plugin(await layer())], build: { outDir: out, emptyOutDir: true, chunkSizeWarningLimit: 5000 } });
}
/** The rules of judge.ts for Node. */
export async function buildJudge(out) {
  await build({ configFile: false, root: HERE, logLevel: 'error', publicDir: false, build: { outDir: out, emptyOutDir: true, ssr: path.join(HERE, 'judge.ts'), rollupOptions: { output: { entryFileNames: 'judge.mjs' } } } });
}
