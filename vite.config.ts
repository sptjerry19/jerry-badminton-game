import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** The game is served under this path on Jbam's origin. */
const BASE = '/badminton/';

const matchServer = process.env.MATCH_SERVER_TARGET || 'ws://127.0.0.1:5195';
/** Jbam's API and the match server, for `vite` and `vite preview`. */
const proxy = {
  '/api': { target: process.env.JBAM_API_TARGET || 'http://localhost:8080', changeOrigin: true },
  '/badminton/ws': { target: matchServer, ws: true },
  '/badminton/matches': { target: matchServer.replace(/^ws/, 'http') },
  '/badminton/replays': { target: matchServer.replace(/^ws/, 'http') },
  '/badminton/api/': { target: matchServer.replace(/^ws/, 'http') },
};

/** Stamp index.html with a version and write sw.js listing every built file with its hash. */
function offlineBuild(): Plugin {
  let base = '/';
  return {
    name: 'jerry-offline',
    apply: 'build',
    configResolved(config) { base = config.base; },
    // public/ is already copied into the output folder when this runs. The pictures for phones and their reader stay
    // out of the offline copy: without them the WebP twins are used, and nobody has to store both.
    writeBundle({ dir }) {
      const out = dir!;
      const hash = (file: string) => 'sha256-' + createHash('sha256').update(readFileSync(join(out, file))).digest('base64');
      const files = (readdirSync(out, { recursive: true }) as string[])
        .filter(file => statSync(join(out, file)).isFile() && file !== 'sw.js' && !/\.ktx2$|basis_transcoder/.test(file)).sort();
      const worker = readFileSync(join(import.meta.dirname, 'src/pwa/sw.js'), 'utf8');
      const version = createHash('sha256').update(worker + files.map(file => file + hash(file)).join()).digest('hex').slice(0, 12);
      const page = join(out, 'index.html');
      writeFileSync(page, readFileSync(page, 'utf8').replace('<head>', `<head>\n  <meta name="app-version" content="${version}" />`));
      const assets = Object.fromEntries(files.map(file =>
        [file === 'index.html' ? base : base + file.split(sep).join('/'), hash(file)]));
      writeFileSync(join(out, 'sw.js'), `const VERSION = ${JSON.stringify(version)};\nconst ASSETS = ${JSON.stringify(assets, null, 1)};\n${worker}`);
    },
  };
}

export default defineConfig({
  base: BASE,
  server: { port: 5181, proxy },
  preview: { proxy },
  plugins: [offlineBuild()],
  // three.js apart from the game: it stays in the browser's cache when only the game changes.
  build: { rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] } } } },
  // Tests bound their own virtual clock, so real time only has to catch a hang, not a busy machine.
  test: { environment: 'node', include: ['tests/**/*.test.ts'], pool: 'forks', testTimeout: 30_000 },
} as never);
