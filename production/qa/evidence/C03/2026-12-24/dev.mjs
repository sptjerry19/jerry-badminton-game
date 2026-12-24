// Chế độ phát triển không được đăng ký service worker.
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE).href);
const { createServer } = await import(pathToFileURL(path.resolve('node_modules/vite/dist/node/index.js')).href);
const cacheDir = await mkdtemp(path.join(tmpdir(), 'c03-dev-'));
const v = await createServer({ cacheDir, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null } });
await v.listen();
const b = await chromium.launch({ channel: 'chrome', args: (process.env.CHROME_ARGS ?? '--use-angle=d3d11 --enable-gpu').split(' ') });
try {
  const p = await b.newPage(); await p.goto(`http://127.0.0.1:${v.httpServer.address().port}/badminton/`);
  await p.waitForFunction(() => window.__dev?.state().ready); await p.waitForTimeout(2000);
  const n = await p.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length);
  console.log(n === 0 ? 'ĐẠT ' : 'HỎNG', 'bản phát triển: số service worker đã đăng ký =', n); process.exitCode = n;
} finally { await b.close(); await v.close(); await rm(cacheDir, { recursive: true }); }
