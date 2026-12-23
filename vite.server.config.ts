import { defineConfig } from 'vite';

/** The online service as two files that need only Node: no node_modules, models or source on the server. */
export default defineConfig({
  publicDir: false,
  ssr: { noExternal: true },
  build: {
    ssr: true, outDir: 'build/server', emptyOutDir: true, target: 'node22',
    rolldownOptions: { input: ['src/server/main.ts', 'src/server/worker.ts'] },
  },
});
