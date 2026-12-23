import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** Stamp index.html with a version and write sw.js listing every built file with its hash. */
function offlineBuild(): Plugin {
  return {
    name: 'jerry-offline',
    apply: 'build',
    // public/ is already copied into the output folder when this runs.
    writeBundle({ dir }) {
      const out = dir!;
      const hash = (file: string) => 'sha256-' + createHash('sha256').update(readFileSync(join(out, file))).digest('base64');
      const files = (readdirSync(out, { recursive: true }) as string[])
        .filter(file => statSync(join(out, file)).isFile() && file !== 'sw.js').sort();
      const worker = readFileSync(join(import.meta.dirname, 'src/pwa/sw.js'), 'utf8');
      const version = createHash('sha256').update(worker + files.map(file => file + hash(file)).join()).digest('hex').slice(0, 12);
      const page = join(out, 'index.html');
      writeFileSync(page, readFileSync(page, 'utf8').replace('<head>', `<head>\n  <meta name="app-version" content="${version}" />`));
      const assets = Object.fromEntries(files.map(file =>
        [file === 'index.html' ? '/' : '/' + file.split(sep).join('/'), hash(file)]));
      writeFileSync(join(out, 'sw.js'), `const VERSION = ${JSON.stringify(version)};\nconst ASSETS = ${JSON.stringify(assets, null, 1)};\n${worker}`);
    },
  };
}

export default defineConfig({
  plugins: [offlineBuild()],
  // The online service from `npm run server`.
  server: { proxy: { '/api': 'http://127.0.0.1:8080', '/match/': { target: 'ws://127.0.0.1:8080', ws: true } } },
  test: { environment: 'node', include: ['tests/**/*.test.ts'], pool: 'forks' },
} as never);
