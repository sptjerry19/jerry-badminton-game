// Chạy từ gốc repo. PLAYWRIGHT_CORE: index.mjs của playwright-core; CHROME_ARGS và PORT như README. Một Chrome headless.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE).href);
const { createServer } = await import(pathToFileURL(path.resolve('node_modules/vite/dist/node/index.js')).href);
export const phone = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };
export const desktop = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 };
// Chỉ quan sát: phơi Game ra window, không đổi hành vi.
const probe = { name: 'g01-observer', enforce: 'pre', transform(source, id) {
  if (!id.split('?')[0].endsWith('/src/game/Game.ts')) return;
  const at = ' start():void{';
  if (!source.includes(at)) throw new Error('Game.ts: không tìm thấy điểm gắn');
  return source.replace(at, at + '(window as any).__game=this;(this as any).__config=config;');
} };
export async function withGame(run) {
  const cacheDir = await mkdtemp(path.join(tmpdir(), 'g01-vite-'));
  const v = await createServer({ root: path.resolve('.'), cacheDir, logLevel: 'error', plugins: [probe],
    server: { host: '127.0.0.1', port: Number(process.env.PORT ?? 5711), strictPort: true, hmr: false, watch: null } });
  await v.listen();
  let b;
  try {
    b = await chromium.launch({ channel: 'chrome', args: (process.env.CHROME_ARGS ?? '--use-angle=d3d11 --enable-gpu').split(' ') });
    return await run(async options => {
      const p = await (await b.newContext(options)).newPage();
      p.errors = []; p.setDefaultTimeout(15000);
      p.on('response', r => { if (r.status() >= 400) p.errors.push(r.status() + ' ' + new URL(r.url()).pathname); });
      p.on('pageerror', e => p.errors.push(e.message));
      await p.goto(`http://127.0.0.1:${v.httpServer.address().port}/badminton/`, { timeout: 60000 });
      await p.waitForFunction(() => window.__dev?.state().ready && window.__game, null, { timeout: 60000 });
      // Trận thật, nhìn từ một đầu sân; vòng lặp dừng để đặt cầu và máy ảnh vào đúng chỗ.
      p.stage = (court, side) => p.evaluate(async ([court, side]) => {
        const g = window.__game, seat = (id, side, characterId) => ({ id, teamId: side === 'near' ? 'A' : 'B', side, characterId, displayName: characterId, inputSource: 'bot' });
        window.__dev.setRoster({ localControllerSeatId: null, viewerSeatId: side === 'near' ? 's1' : 's2', seats: [seat('s1', 'near', 'kai'), seat('s2', 'far', 'mai')] });
        g.loop.stop(); g.enter({ kind: 'match', difficulty: 'normal', points: 21 }, false, court);
        for (let n = 0; g.view !== 'play'; n++) { if (n > 200) throw new Error('chưa vào trận: ' + g.view); await new Promise(r => setTimeout(r, 100)); g.loop.stop(); }
        // Như stageOnline: phía có bảng điểm được mở cho máy ảnh.
        g.renderer.localClippingEnabled = side === 'far'; g.courtScene.openFarEnd(side === 'far'); g.applyGraphics();
        g.loop.stop();
      }, [court, side]);
      return p;
    }, b.version());
  } finally { await b?.close(); await v.close(); await rm(cacheDir, { recursive: true }); }
}
