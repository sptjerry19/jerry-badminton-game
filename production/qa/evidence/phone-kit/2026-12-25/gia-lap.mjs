// Thử cả bộ kiểm thử điện thoại trên trình duyệt GIẢ LẬP: node gia-lap.mjs <chrome|edge> [ca...]. Không ca nào ở đây là kết quả trên máy thật.
// PLAYWRIGHT_CORE: index.mjs của playwright-core. WORK: thư mục làm việc giữ giữa các lần chạy (bắt buộc, ngoài repo).
import path from 'node:path';
import { CASES, shot } from './ca.mjs';
import { openPhone, pair, start, wait, withKit } from './robot.mjs';
const [device = 'chrome', ...only] = process.argv.slice(2), W = path.resolve(process.env.WORK), port = device === 'chrome' ? '5196' : '5198';
const seen = await withKit(['--work', path.join(W, 'kit-' + device), '--port', port, '--fast'], async kit => {
  const p = await openPhone(device, path.join(W, 'browser'), { insets: { left: 47, right: 47, bottom: 21 } }), log = {};
  try {
    await pair(p, kit); await p.card('Kiểm thử Jerry Badminton'); await shot(p, 'danh-sach');
    for (const id of only.length ? only : Object.keys(CASES)) {
      const from = Date.now(); try { await start(p, id); await CASES[id](p); await p.locator('.pq-card').waitFor({ timeout: 40_000 }); if (id !== 'C03-02') { await p.card('Ca ' + id); if (only.length) await shot(p, 'xong-' + id); } } catch (error) { await shot(p, 'loi-' + id); log[id] = { error: error.message.split('\n')[0], strip: await p.strip(), page: await p.locator('.pq-card').innerText({ timeout: 500 }).catch(() => '') }; break; }
      log[id] = { seconds: Math.round((Date.now() - from) / 1000), card: (await p.locator('.pq-card').innerText()).replace(/\n+/g, ' | ').slice(0, 400) }; if (id !== 'C03-02') { await p.key('next'); await p.card('Kiểm thử Jerry Badminton'); }
    }
    await wait(1200);
  } finally { log.problems = p.problems; await p.context().close(); }
  return { log, output: kit.output(), dirs: kit.dirs };
});
console.log(JSON.stringify(seen.log, null, 1)); console.log(seen.output.split('\n').filter(l => /giả lập|ĐẠT|lỗi/.test(l)).join('\n').slice(0, 3000));
