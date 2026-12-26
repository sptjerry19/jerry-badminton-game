// Phần dùng chung cho C09 và C10. Biến môi trường: GAME_URL (bản production), PLAYWRIGHT_CORE (index.mjs của playwright-core).
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { withBrowser } from '../../C08/2026-12-25/harness.mjs';
export { withBrowser };
export const upright = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
export const files = at => { const dir = fileURLToPath(new URL('.', at)); mkdirSync(dir, { recursive: true }); return name => dir + name; };
/** Bật hoặc tắt setting như người chơi: Cài đặt, ô Hỗ trợ di chuyển, Xong. */
export async function setAssist(p, on) {
  await p.evaluate(() => __g.openSettings()); await p.view('settings');
  const box = p.getByLabel('Hỗ trợ di chuyển', { exact: true }).and(p.locator(':visible'));
  for (let n = 0; n < 4 && await box.isChecked() !== on; n++) { if (p.touchy) await box.tap(); else await box.click(); await p.waitForTimeout(500); }
  const now = await box.isChecked(); if (now !== on) throw new Error('không đổi được setting'); return now;
}
/** Vuốt bằng sự kiện chạm thật của Chrome. */
export async function swiper(p) {
  const cdp = await p.context().newCDPSession(p), wait = ms => new Promise(r => setTimeout(r, ms));
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y, id: 1 }] });
  const swipe = async (dx, dy, ms, { x, y } = {}) => {
    const { width, height } = p.viewportSize(); x ??= width / 2; y ??= height * .85; const steps = Math.max(3, Math.round(ms / 16)), t0 = performance.now();
    await touch('touchStart', x, y);
    for (let n = 1; n <= steps; n++) { const late = t0 + ms * n / steps - performance.now(); if (late > 0) await wait(late); await touch('touchMove', x + dx * n / steps, y + dy * n / steps); }
    await touch('touchEnd');
  };
  return { touch, swipe, light: right => swipe(right ? 45 : -45, -60, 260), strong: right => swipe(right ? 110 : -110, -170, 80) };
}
/** Ghi mọi cú chạm cầu, mọi lệnh, mọi pha và phím đã dùng. */
export const watch = p => p.evaluate(() => {
  const w = window.__w = { hits: [], orders: [], notes: [], keys: [] };
  __g.events.on('shuttleHit', e => w.hits.push(e.owner + ':' + e.shot));
  const order = __g.hud.notifyOrder.bind(__g.hud); __g.hud.notifyOrder = t => { w.orders.push(t); order(t); };
  const tell = __g.hud.announce.bind(__g.hud); __g.hud.announce = t => { w.notes.push(t); tell(t); };
  addEventListener('keydown', e => w.keys.push(e.code), true);
});
/** Vào trận với máy từ mã game, để chọn được sân; phần bấm nút ở sảnh có ca riêng. */
export async function match(p, court = 'jerry-outdoor', difficulty = 'normal', points = 11) {
  await p.evaluate(([c, d, n]) => __g.enter({ kind: 'match', difficulty: d, points: n }, false, c), [court, difficulty, points]); await p.view('play');
}
