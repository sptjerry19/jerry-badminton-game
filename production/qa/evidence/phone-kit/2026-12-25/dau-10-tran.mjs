// D08-01 trên máy GIẢ LẬP: node dau-10-tran.mjs <chrome|edge> <thư mục backend Jbam>. chrome = phòng riêng (Android), edge = trận thường và cắt mạng ở trận 5 (iPhone).
// "Để máy đánh thay" chơi cả hai phía. Điện thoại tải lại trang một lần giữa chừng ở trận 3. PLAYWRIGHT_CORE và WORK như gia-lap.mjs; cần container jb-qa-mysql của scripts/jbam-stack.mjs.
import path from 'node:path';
import { shot } from './ca.mjs';
import { openPhone, pair, start, wait, withKit } from './robot.mjs';
const { chromium } = await import(new URL('file:///' + path.resolve(process.env.PLAYWRIGHT_CORE).replaceAll('\\', '/')).href);
const [device = 'chrome', backend] = process.argv.slice(2), W = path.resolve(process.env.WORK), port = device === 'chrome' ? '5196' : '5198';
await withKit(['--work', path.join(W, 'dau-' + device), '--port', port, '--fast', '--online', '--backend', backend], async kit => {
  const pc = await chromium.launch({ channel: 'chrome', args: ['--window-size=900,560', '--mute-audio'] }), desk = await pc.newPage({ viewport: { width: 900, height: 500 } }); let p;
  const strip = page => page.evaluate(() => document.querySelector('.pq-strip:not([hidden])')?.textContent ?? '').catch(() => '');
  try {
    await desk.goto(`${kit.url}/${kit.codes.pc}`); p = await openPhone(device, path.join(W, 'dau', String(Date.now())), { insets: { left: 47, right: 47, bottom: 21 } });
    await pair(p, kit); await start(p, 'D08-01'); await p.locator('.pq-card [data-key=auto]').waitFor({ timeout: 40_000 }); await p.key('auto'); let last = '', reloaded = false;
    for (const until = Date.now() + 35 * 60_000; Date.now() < until;) {
      const now = await strip(p); if (now !== last) { console.log(new Date().toLocaleTimeString('vi-VN'), '|', last = now, '| PC:', await strip(desk)); }
      if (!reloaded && /Trận 3\/10 .*tự đánh/.test(now)) { await wait(9000); await shot(p, 'dau-tran-3'); await desk.screenshot({ path: path.join(process.env.SHOTS ?? W, `${device}-dau-pc.jpg`), type: 'jpeg', quality: 75 }); await p.reload(); reloaded = true; console.log('-- điện thoại tải lại trang giữa trận 3'); }
      if (await p.locator('.pq-card', { hasText: 'Ca D08-01' }).isVisible().catch(() => false)) { console.log((await p.locator('.pq-card').innerText()).replace(/\n+/g, ' | ')); await shot(p, 'dau-xong'); break; }
      await wait(500);
    }
    await wait(1500); console.log('lỗi trang:', JSON.stringify(p.problems));
  } finally { await p?.context().close(); await pc.close(); console.log(kit.output().split('\n').slice(-25).join('\n')); }
});
