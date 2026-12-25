// C03-03 trên máy GIẢ LẬP: node cai-dat.mjs <chrome|edge>. Tắt hẳn máy chủ khi chơi không mạng. "Mở từ biểu tượng" ở đây là giả: trang chỉ được báo là đang chạy như ứng dụng.
// edge đóng vai iPhone: ứng dụng đã cài có bộ nhớ riêng, trống. PLAYWRIGHT_CORE, WORK, SHOTS như gia-lap.mjs.
import path from 'node:path';
import { serve, shot, strike } from './ca.mjs';
import { openPhone, pair, start, wait, withKit } from './robot.mjs';
const device = process.argv[2] ?? 'chrome', W = path.resolve(process.env.WORK), iphone = device === 'edge', port = '5198', stamp = String(Date.now()), args = ['--work', path.join(W, 'cai-' + device), '--port', port, '--fast'];
const look = { insets: { left: 47, right: 47, bottom: 21 } }, safari = path.join(W, 'cai', stamp), app = iphone ? safari + '-app' : safari;
const openApp = async () => { const p = await openPhone(device, app, look); await p.addInitScript(ios => { if (ios) Object.defineProperty(navigator, 'standalone', { get: () => true }); else { const real = window.matchMedia.bind(window); window.matchMedia = q => /display-mode/.test(q) ? { ...real(q), matches: true, addEventListener() {}, removeEventListener() {} } : real(q); } }, iphone); await p.goto(`http://127.0.0.1:${port}/badminton/`); return p; };
const text = p => p.locator('.pq-card').innerText().then(t => t.replace(/\n+/g, ' | ').slice(0, 330)), say = (...a) => console.log(new Date().toLocaleTimeString('vi-VN'), ...a);
await withKit(args, async kit => {
  let p = await openPhone(device, safari, look);
  await pair(p, kit); await start(p, 'C03-03'); await p.locator('.pq-card', { hasText: 'Thêm vào màn hình chính' }).waitFor({ timeout: 60_000 }); say('trong trình duyệt:', await text(p)); await shot(p, 'cai-1'); await wait(500); await p.context().close();
  p = await openApp(); await p.locator('.pq-card').waitFor({ timeout: 40_000 }); say('mở từ biểu tượng:', await text(p));
  for (let i = 0; i < 6 && !(await text(p)).includes('đúng hình'); i++) { if (await p.locator('.pq-form').isVisible()) { const f = p.locator('.pq-form input'); if (!await f.nth(0).inputValue()) await f.nth(0).fill('Máy giả lập'); await p.key('ok'); } else if (await p.locator('.pq-list').isVisible()) await start(p, 'C03-03'); else if (await p.locator('.pq-card [data-key=go]').isVisible()) await p.key('go'); await wait(500); await p.locator('.pq-card').waitFor({ timeout: 60_000 }); say(' ', await text(p)); }
  await p.key('yes'); await p.locator('.pq-card', { hasText: 'Tắt mạng' }).waitFor(); say(await text(p)); await wait(500); await p.context().close();
});
say('đã tắt máy chủ'); let p = await openApp();
try {
  await p.said('Không có mạng', 60_000); say('mở lại khi không có máy chủ:', await p.strip()); await p.walkTo(-.6, 4.4);
  for (let i = 0; i < 25 && /trúng một quả/.test(await p.strip()); i++) { await p.waitForFunction(() => { const g = globalThis.__phoneQa.game; return g.shuttle.inPlay && g.shuttle.lastHitter === 'far' && g.shuttle.state.vel.y < 1; }, null, { polling: 5 }); await p.hold(); await strike(p, 'hit', 1.6, 2.4); await p.sim(40); await p.release(); await wait(200); }
  await p.said('Giao cầu và chơi', 30_000); await shot(p, 'cai-khong-mang'); for (let i = 0; i < 40 && !await p.locator('.pq-card').isVisible(); i++) { await serve(p).catch(() => {}); await wait(700); }
  say(await text(p));
  await withKit(args, async kit => { say('đã mở lại máy chủ'); await p.key('ok'); await p.card('Ca C03-03'); say(await text(p)); await shot(p, 'cai-xong'); await wait(1500); say(kit.output().split('\n').filter(l => l.includes('C03-03')).join('\n')); });
} finally { say('lỗi trang:', JSON.stringify(p.problems)); await p.context().close(); }
