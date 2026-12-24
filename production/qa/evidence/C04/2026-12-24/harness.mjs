// Dùng chung cho bằng chứng C04, C05, C06 ngày 2026-12-24. Chạy từ gốc repo.
// Máy chủ dev riêng ở 127.0.0.1:5301, một Chrome không giao diện dùng GPU thật (GPU=0: vẽ bằng phần mềm).
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = createRequire(process.env.PLAYWRIGHT_PACKAGE ?? 'D:/jerry/jerryBadminton/frontend/package.json')('playwright-core');
// Không để máy chủ dev chuyển tiếp tới dịch vụ đang chạy trên máy.
process.env.JBAM_API_TARGET = 'http://127.0.0.1:9'; process.env.MATCH_SERVER_TARGET = 'ws://127.0.0.1:9';
const { createServer } = await import(pathToFileURL(path.resolve('node_modules/vite/dist/node/index.js')).href);
export const outFor = url => name => fileURLToPath(new URL(name, url));
export const phone = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
export const desktop = { viewport: { width: 1366, height: 768 } };
// Chỉ quan sát: phơi Game ra window, không đổi hành vi.
const probe = { name: 'academy-observer', enforce: 'pre', transform(code, id) {
  if (!id.split('?')[0].endsWith('/src/game/Game.ts')) return;
  if (!code.includes(' start():void{')) throw new Error('Game.ts: không tìm thấy điểm gắn');
  return code.replace(' start():void{', ' start():void{(window as any).__qa={game:this,THREE};');
} };
/** Hồ sơ khách với số sao cho sẵn, kiểu dữ liệu trò chơi đang lưu. */
export const guest = (academy = {}, settings = {}) => ({ version: 1, id: 'default', name: 'Khách',
  appearance: { avatar: 'kai', character: 'kai', outfit: 'default', court: 'default' },
  settings: { sensitivity: .0022, invertY: false, volume: 0, showLanding: null, ...settings }, academy, recent: [] });
export async function withGame(run) {
  const cacheDir = await mkdtemp(path.join(tmpdir(), 'academy-vite-'));
  const v = await createServer({ root: path.resolve('.'), cacheDir, logLevel: 'error', plugins: [probe],
    server: { host: '127.0.0.1', port: 5301, strictPort: true, hmr: false, watch: null } });
  await v.listen();
  let b;
  try {
    b = await chromium.launch({ channel: 'chrome', headless: true, args: process.env.GPU === '0' ? ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] : ['--use-angle=d3d11', '--enable-gpu'] });
    const open = async (options, profile) => {
      const context = await b.newContext(options), p = await context.newPage(), cdp = await context.newCDPSession(p);
      p.errors = []; p.setDefaultTimeout(15000);
      p.on('pageerror', e => p.errors.push(e.message));
      if (profile) await p.addInitScript(d => { const k = 'badminton.profile.default'; if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(d)); }, profile);
      // Chạm thật qua CDP; mỗi điểm là [mã ngón, x, y].
      p.touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
      // Trò chơi chạy nhanh hơn đồng hồ nên lần chạm menu đến sát cú vuốt trước; Chrome đôi khi bỏ sự kiện click của lần chạm đó.
      // Khi mất click thì chạm lại một lần như người thật và đếm vào p.retaps.
      p.retaps = 0;
      p.tapOn = async selector => { const e = p.locator(selector).locator('visible=true').first(); await e.scrollIntoViewIfNeeded(); await p.waitForTimeout(700);
        for (let i = 0; i < 3; i++) { const r = await e.boundingBox(), at = [9, r.x + r.width / 2, r.y + r.height / 2];
          await p.evaluate(() => { window.__clicked = false; document.addEventListener('click', () => { window.__clicked = true; }, { capture: true, once: true }); });
          await p.touch('touchStart', at); await p.waitForTimeout(60); await p.touch('touchEnd');
          if (await p.waitForFunction(() => window.__clicked, null, { timeout: 900 }).catch(() => null) || !await e.isVisible()) return; p.retaps++; } };
      // Chạm ngay, không chờ: dùng cho nút trên sân khi cầu đang bay.
      p.tapOn2 = async selector => { const r = await p.locator(selector).boundingBox(), at = [9, r.x + r.width / 2, r.y + r.height / 2]; await p.touch('touchStart', at); await p.waitForTimeout(50); await p.touch('touchEnd', at); };
      p.press1 = name => options.hasTouch ? p.tapOn(`button:text-is("${name}")`) : p.getByRole('button', { name, exact: true }).locator('visible=true').first().click();
      p.view = v => p.waitForFunction(v => window.__qa.game.view === v, v);
      p.academy = async () => { await p.press1('Tập luyện').catch(() => p.press1('Tập luyện')); await p.press1('Bài học và thử thách'); await p.view('academy'); };
      p.panel = () => p.locator('.jb-menu:not([hidden]) p[role=status]').first().textContent();
      p.choose = n => p.locator('.jb-menu:not([hidden]) select').selectOption(String(n));
      await p.goto('http://127.0.0.1:5301/badminton/');
      await p.waitForFunction(() => window.__dev?.state().ready && window.__qa, null, { timeout: 60000 });
      p.gpu = await p.evaluate(() => { const gl = window.__qa.game.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return e && gl.getParameter(e.UNMASKED_RENDERER_WEBGL); });
      return p;
    };
    return await run(open, b.version());
  } finally { await b?.close(); await v.close(); await rm(cacheDir, { recursive: true, force: true }); }
}
