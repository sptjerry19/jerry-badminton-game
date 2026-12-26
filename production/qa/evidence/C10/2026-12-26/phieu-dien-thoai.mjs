// Thử chính phiếu C10-05 của bộ kiểm thử điện thoại bằng trình duyệt GIẢ LẬP. Không thay cho điện thoại thật. node phieu-dien-thoai.mjs
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openPhone, pair, start, wait, withKit } from '../../phone-kit/2026-12-25/robot.mjs';
import { files } from './chung.mjs';
const out = files(import.meta.url), log = { problems: [] }, expect = (ok, text) => { if (!ok) log.problems.push(text); }, store = await mkdtemp(path.join(tmpdir(), 'c10-'));
try {
  await withKit(['--port', '5460'], async kit => {
    const p = await openPhone('chrome', store);
    try {
      await pair(p, kit); await start(p, 'C10-05'); await p.said('DỌC'); await p.setViewportSize({ width: 390, height: 844 });
      const swipe = async (dx, dy, ms) => { const n = Math.max(3, Math.round(ms / 16)), t = performance.now(); await p.touch('touchStart', [1, 195, 700]); for (let i = 1; i <= n; i++) { const late = t + ms * i / n - performance.now(); if (late > 0) await wait(late); await p.touch('touchMove', [1, 195 + dx * i / n, 700 + dy * i / n]); } await p.touch('touchEnd'); };
      const make = (strong, right, x = right ? 1 : -1) => strong ? swipe(110 * x, -170, 80) : swipe(45 * x, -60, 260), entry = () => p.evaluate(() => JSON.parse(localStorage.getItem('phoneqa.run')).run.cases['C10-05'].data);
      for (let n = 0; n < 40; n++) { await p.said(`Vuốt (NHẸ|MẠNH) .*✓ ${n}/40`); if (n === 1) await p.screenshot({ path: out('phieu-vuot.jpg'), type: 'jpeg', quality: 75, scale: 'css' }); const text = await p.strip(); await make(text.includes('MẠNH'), text.includes('PHẢI')); }
      await p.said('Chơi hết trận'); log.swipes = (await entry()).swipes.length;
      // Trận đầy đủ đã có van.mjs; ở đây chỉ cần đi tới màn kết quả, nên bắt đầu ở 9–9.
      await p.evaluate(() => Object.assign(globalThis.__phoneQa.game.flow.rules.score, { near: 9, far: 9 })); const look = () => p.evaluate(() => { const g = globalThis.__phoneQa.game, u = g.shuttle; return { view: g.view, go: g.localServes() || g.flow.state === 'rally' && u.lastHitter === 'far', key: [g.flow.state, u.lastHitter, g.flow.rules.score.near + g.flow.rules.score.far].join() }; });
      for (let t = Date.now(), n = 0, last = ''; Date.now() - t < 60_000;) { const g = await look(); if (g.view === 'result') break; if (g.go && g.key !== last) { last = g.key; await wait(400); await make(n % 2, n % 4 < 2); n++; if (n === 2) last = ''; } else if (g.go) last = (await wait(900), ''); else await wait(60); }
      await p.card('Cảm nhận'); await p.key('ok'); await p.card('Ca C10-05'); log.card = await p.locator('.pq-card').innerText(); await p.screenshot({ path: out('phieu-ket-qua.jpg'), type: 'jpeg', quality: 75, scale: 'css' });
      const d = await entry(); log.sample = d.swipes.slice(0, 4); log.match = d.match; log.feel = d.feel; log.speeds = Object.fromEntries(['drop', 'clear'].map(k => [k, d.swipes.filter(s => s.want.stroke === k).map(s => s.speed).sort((a, b) => a - b)]));
      log.assistAfter = await p.evaluate(() => globalThis.__phoneQa.game.moveAssist); expect(log.swipes === 40, 'không đủ 40 lần'); expect(/đúng ý/.test(log.card) && /giả lập|GIẢ LẬP/.test(log.card), 'phiếu không kết luận'); expect(log.assistAfter === false, 'ca xong mà setting vẫn bật'); expect(!p.problems.length, 'lỗi trang: ' + p.problems);
    } catch (e) { log.strip = await p.strip().catch(() => ''); log.last = await p.locator('.pq-card').innerText().catch(() => ''); throw e; } finally { await p.context().close(); }
  });
} catch (e) { log.problems.push(e.message.slice(0, 500)); } finally { await rm(store, { recursive: true, force: true }).catch(() => {}); }
await writeFile(out('phieu-dien-thoai.json'), JSON.stringify(log, null, 1) + '\n'); console.log(JSON.stringify(log)); process.exit(log.problems.length ? 1 : 0);
