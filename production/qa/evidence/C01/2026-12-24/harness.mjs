// Chạy từ gốc repo. PLAYWRIGHT_CORE: index.mjs của playwright-core. Máy chủ dev riêng, cổng trống bất kỳ, một Chrome headless.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE).href);
const { createServer } = await import(pathToFileURL(path.resolve('node_modules/vite/dist/node/index.js')).href);
export const phone = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };
// Chỉ quan sát: phơi Game ra window, không đổi hành vi.
const probe = { name: 'c01-observer', enforce: 'pre', transform(source, id) {
  const code = source.replaceAll('\r\n', '\n');
  if (!id.split('?')[0].endsWith('/src/game/Game.ts')) return;
  if (!code.includes(' start():void{')) throw new Error('Game.ts: không tìm thấy điểm gắn');
  return code.replace(' start():void{', ' start():void{(window as any).__game=this;');
} };
export async function withGame(run) {
  const cacheDir = await mkdtemp(path.join(tmpdir(), 'c01-vite-'));
  const v = await createServer({ root: path.resolve('.'), cacheDir, logLevel: 'error', plugins: [probe],
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null } });
  await v.listen();
  let b;
  try {
    b = await chromium.launch({ channel: 'chrome', args: (process.env.CHROME_ARGS ?? '--use-angle=d3d11 --enable-gpu').split(' ') });
    return await run(async (options, url = '', insets) => {
      const context = await b.newContext(options), p = await context.newPage(), cdp = await context.newCDPSession(p);
      p.errors = []; p.setDefaultTimeout(8000);
      p.on('response', r => { if (r.status() >= 400) p.errors.push(r.status() + ' ' + new URL(r.url()).pathname); });
      p.on('pageerror', e => p.errors.push(e.message));
      p.on('console', m => { if (m.type() === 'error') p.errors.push('console: ' + m.text()); });
      p.insets = insets => cdp.send('Emulation.setSafeAreaInsetsOverride', { insets });
      if (insets) await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets });
      // Chrome không trả lời lệnh chạm nào vắt qua lúc đổi khung nhìn, nên chờ tối đa 1 giây.
      p.touch = (type, ...points) => Promise.race([cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) }), new Promise(r => setTimeout(r, 1000))]);
      // Chạm thật qua CDP vào giữa phần tử; hold: các ngón khác đang giữ.
      p.tapOn = async (selector, hold = []) => {
        const box = await p.locator(selector).first().boundingBox();
        const at = [9, box.x + box.width / 2, box.y + box.height / 2];
        await p.touch('touchStart', ...hold, at); await p.touch('touchEnd', at); // CDP: touchEnd liệt kê ngón được nhấc
      };
      p.ready = () => p.waitForFunction(() => window.__dev?.state().ready && window.__game, null, { timeout: 60000 });
      await p.goto(`http://127.0.0.1:${v.httpServer.address().port}/badminton/` + url, { timeout: 60000 });
      if (!url) await p.ready();
      return p;
    }, b.version());
  } finally { await b?.close(); await v.close(); await rm(cacheDir, { recursive: true }); }
}
