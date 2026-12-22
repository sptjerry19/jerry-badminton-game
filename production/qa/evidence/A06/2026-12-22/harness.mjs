// Chạy từ gốc repo. PLAYWRIGHT_CORE: đường dẫn index.mjs của playwright-core; ROOT: cây mã cần đo (mặc định repo này).
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE).href);
const { createServer } = await import(pathToFileURL(path.resolve('node_modules/vite/dist/node/index.js')).href);
export const out = name => new URL(name, import.meta.url).pathname;
// Chỉ để đọc trạng thái: phơi đối tượng Game và lớp Feeder/three đang chạy ra window.
const probe = { name: 'a06-observer', enforce: 'pre', transform(code, id) {
  if (!id.split('?')[0].endsWith('/src/game/Game.ts')) return;
  const mark = ' start():void{';
  if (!code.includes(mark)) throw new Error('Game.start not found');
  return code.replace(mark, mark + '(window as any).__qa={game:this,THREE,Feeder};');
} };
export async function withGame(run) {
  const cacheDir = await mkdtemp(path.join(tmpdir(), 'a06-vite-'));
  const v = await createServer({ root: path.resolve(process.env.ROOT ?? '.'), cacheDir, logLevel: 'error', plugins: [probe],
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null } });
  await v.listen();
  let b;
  try {
    b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
    const url = `http://127.0.0.1:${v.httpServer.address().port}/`;
    const open = async (viewport, init) => {
      const p = await (await b.newContext({ viewport })).newPage();
      p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
      if (init) await p.addInitScript(init);
      await p.goto(url);
      await p.waitForFunction(() => window.__dev?.state().ready && window.__qa);
      return p;
    };
    return await run(open, b.version());
  } finally { await b?.close(); await v.close(); await rm(cacheDir, { recursive: true }); }
}
