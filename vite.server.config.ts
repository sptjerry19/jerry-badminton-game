import { copyFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';

/** Bundle the match server with everything it needs, so `node dist-server/main.js` runs from any folder. */
export default defineConfig({
  publicDir: false,
  ssr: { noExternal: true },
  build: { ssr: 'server/main.ts', outDir: 'dist-server', emptyOutDir: true, target: 'node22' },
  plugins: [{
    name: 'match-server-files',
    writeBundle({ dir }) {
      copyFileSync(join(import.meta.dirname, 'public/models/athlete.glb'), join(dir!, 'athlete.glb'));
      writeFileSync(join(dir!, 'package.json'), '{"type":"module"}\n');
    },
  }],
});
