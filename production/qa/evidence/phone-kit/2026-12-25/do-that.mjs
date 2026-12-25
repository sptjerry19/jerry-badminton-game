// Lượt đo đúng thời gian thật (không --fast) trên máy GIẢ LẬP: node do-that.mjs [chrome|edge]. Khoảng 15 phút.
// Sáu sân đầu của lượt đo nhanh được điền sẵn; phần còn lại chạy thật: tải lại trang giữa sân, tắt màn hình giữa sân, rồi 10 phút sân nặng nhất và phát lại 30 FPS.
import path from 'node:path';
import { openPhone, pair, start, wait, withKit } from './robot.mjs';
const device = process.argv[2] ?? 'chrome', W = path.resolve(process.env.WORK), say = (...a) => console.log(new Date().toLocaleTimeString('vi-VN'), ...a);
await withKit(['--work', path.join(W, 'do-' + device), '--port', '5198'], async kit => {
  const p = await openPhone(device, path.join(W, 'do', String(Date.now())), { insets: { left: 47, right: 47, bottom: 21 } }), saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('phoneqa.run')).run.cases).catch(() => ({}));
  try {
    await pair(p, kit); await p.evaluate(async () => { const run = JSON.parse(localStorage.getItem('phoneqa.run')), one = { seconds: 45, frames: 2700, p95: 16.8, under34: 1, under17: 1, longestMs: 17, preset: 'low', fps: 60, pixelRatio: 1, interrupted: 0, contextLost: 0, hudLost: 0, loadMs: 300 };
      run.run.cases['C03-01'] = { data: { survey: Object.fromEntries(['jerry-outdoor', 'training-center', 'professional-arena', 'school-court', 'sunset-park', 'rooftop-court'].map(c => [c, one])) }, at: new Date().toISOString() }; localStorage.setItem('phoneqa.run', JSON.stringify(run)); });
    await p.reload(); await p.locator('.pq-list').waitFor({ timeout: 40_000 }); await start(p, 'measure'); await p.said('Đo nhanh sân 7/8 · còn 3\\d', 60_000); say(await p.strip()); await p.reload(); await p.said('Đo nhanh sân 7/8', 60_000); say('sau khi tải lại:', await p.strip());
    await p.said('còn 3\\d giây', 30_000); await p.evaluate(() => { const set = v => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }; set(true); setTimeout(() => { set(false); delete document.hidden; }, 1500); });
    await p.said('Bị ngắt', 5000); say(await p.strip()); await p.said('Đo nhanh sân 7/8', 60_000); say('đo lại:', await p.strip());
    let last = ''; for (const until = Date.now() + 18 * 60_000; Date.now() < until;) { const now = (await p.strip().catch(() => '')).replace(/ · còn.*/, ''); if (now && now !== last) say(last = now); if ((await saved())['C03-02']?.data.replay?.fps30) break; await wait(1000); }
    const c = await saved(), { live, fps30 } = c['C03-02'].data.replay ?? {}; say('trận gốc và bản phát lại 30 FPS:', JSON.stringify(live) === JSON.stringify(fps30) ? 'giống hệt' : 'KHÁC', JSON.stringify(live)); say(JSON.stringify(c['C03-02'].data.run)); await wait(1500);
    say(kit.output().split('\n').filter(l => /C03|G01-04/.test(l)).slice(-6).join('\n')); say('lỗi trang:', JSON.stringify(p.problems));
  } finally { await p.context().close(); }
});
