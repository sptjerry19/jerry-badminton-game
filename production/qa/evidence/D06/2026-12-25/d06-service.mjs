// D06-05 and D06-06: the match server fails at 8–8, and a result that was stored twice. Real backend, match server and browsers. See README.md.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { evidence, goOnline, look, onCourt, play, press, privateMatch, until, wait } from '../../../../../scripts/jbam-play.mjs';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), small = { width: 800, height: 450 };
await evidence('d06-service', { users: ['A', 'B', 'An', 'Binh'] }, async ({ stack, device, check, shot }) => {
  const http = stack.match.replace('ws', 'http'), { A, B, An, Binh } = stack.users;
  const history = async who => (await fetch(http + '/badminton/matches', { headers: { authorization: `Bearer ${who.token}` } })).json();
  const lines = async () => (await readFile(stack.historyFile, 'utf8')).split('\n').filter(Boolean).map(l => JSON.parse(l).result);
  const record = (match, one, two, change) => JSON.stringify({ result: { v: 1, match, kind: 'quick', points: 11, court: 'jerry-outdoor', end: 'score', winner: one.id, gone: null,
    players: [{ id: one.id, side: 'near', character: 'kai', score: 11, smashKmh: 155 }, { id: two.id, side: 'far', character: 'mai', score: 7, smashKmh: 141 }],
    longestRally: 9, seconds: 180, startedAt: '2026-12-25T02:00:00.000Z', endedAt: '2026-12-25T02:03:00.000Z', ...change }, players: [one, two].map(({ id, name }) => ({ id, name })) });
  // Windows cannot send SIGTERM, so a file asks the process to act as if it had come.
  const bell = path.join(path.dirname(stack.historyFile), 'sigterm'), preload = `import fs from 'node:fs'; const t = setInterval(() => { if (fs.existsSync(${JSON.stringify(bell.replaceAll('\\', '/'))})) { clearInterval(t); process.emit('SIGTERM'); } }, 100); t.unref();`;
  const sample = record('mau-d06-06', An, Binh);
  await stack.stopMatch();
  // The sample result of D06-06 is there twice, and A has won twice against B before.
  await writeFile(stack.historyFile, [sample, sample, record('truoc-1', A, B), record('truoc-2', A, B, { longestRally: 4 })].join('\n') + '\n');
  await stack.startMatch({ NODE_OPTIONS: `--import "data:text/javascript,${encodeURIComponent(preload)}"` });
  const openHistory = async page => {
    if (!await page.locator('.jb-online-card').isVisible()) await goOnline(page, 'room'); await press(page, 'Lịch sử đấu'); await page.locator('.jb-online-history li').first().waitFor();
    return { rows: await page.locator('.jb-online-history li').allInnerTexts().then(rows => rows.map(r => r.replace(/\s*\n\s*/g, ' | '))), summary: await page.locator('.jb-online-card .jb-online-info:visible').first().innerText() };
  };

  const jobs = {
    async 'D06-05'(id) {
      const [a, b] = await Promise.all([device('A', { viewport: small, mode: 'auto' }), device('B', { channel: 'msedge', viewport: small, mode: 'serve', seed: 7 })]), before = [await history(A), await history(B)];
      check(id, 'trước sự cố: A thắng hai trận liền', before[0].summary.streak === 2 && before[1].summary.played === 2, before.map(h => h.summary));
      await privateMatch(a.page, b.page); const match = (await look(a.page)).room.match;
      // Whoever is behind plays and the other only serves, until it is level.
      const end = Date.now() + 260_000; let score;
      for (;;) { ({ score } = (await look(b.page)).latest); if (score.near === 8 && score.far === 8) break; if (Date.now() > end || score.near > 8 || score.far > 8) throw new Error('no 8–8: ' + JSON.stringify(score));
        const near = score.near < 8 && (score.far === 8 || score.near <= score.far); await play(a.page, near ? 'auto' : 'serve'); await play(b.page, near ? 'serve' : 'auto'); await wait(100); }
      await wait(1500); score = (await look(a.page)).latest.score;
      check(id, 'hai người đang hòa 8–8, không ai rời', same(score, { near: 8, far: 8 }), score);
      await stack.stopMatch(); await wait(2000); await shot(a.page, id + '-A-may-chu-chet'); const cut = await lines();
      check(id, 'tiến trình máy chủ bị giết ngay (không kịp ghi gì)', !cut.some(r => r.match === match));
      await stack.startMatch({ NODE_OPTIONS: `--import "data:text/javascript,${encodeURIComponent(preload)}"` });
      const record = (await lines()).filter(r => r.match === match);
      check(id, 'máy chủ chạy lại: trận được ghi hủy do dịch vụ, 8–8, không ai thua', record.length === 1 && record[0].end === 'service' && record[0].winner === null && record[0].gone === null && record[0].players.every(p => p.score === 8), record.map(({ end, winner, gone, players }) => ({ end, winner, gone, score: players.map(p => p.score) })));
      await Promise.all([a, b].map(x => until(x.user.name + ' is back', async () => { const v = await look(x.page); return v.status === 'lobby' && !v.room; }, 30_000)));
      const told = await Promise.all([a, b].map(async x => (await x.page.locator('.jb-online-notice').innerText().catch(() => '')) || x.page.locator('.jb-online-card').innerText()));
      check(id, 'hai máy tự nối lại và được báo trận đã dừng, không ai bị báo thua', told.every(t => t && !/thua/i.test(t.replace('Không ai bị xử thua', ''))), told.map(t => t.replace(/\n+/g, ' | ').slice(0, 160)));
      const seen = [await openHistory(a.page), await openHistory(b.page)]; await shot(a.page, id + '-A-lich-su');
      const after = [await history(A), await history(B)];
      check(id, 'lịch sử của cả hai có trận bị hủy; số trận, thắng, chuỗi thắng không đổi', after.every((h, n) => same(h.summary, before[n].summary) && h.matches[0].match === match && h.matches[0].outcome === 'cancelled') && seen.every(s => /không tính thắng thua/.test(s.rows[0])), { A: seen[0].rows[0], summary: seen[0].summary });
      const member = await stack.query(`SELECT points, matches, wins FROM members WHERE email IN ('${A.email}', '${B.email}')`); check(id, 'điểm xếp hạng Jbam của hai người vẫn bằng 0', member.length === 2 && member.every(m => Object.values(m).every(v => Number(v) === 0)), member);
      for (const x of [a, b]) { await x.page.locator('.jb-online-back').click(); await press(x.page, 'Tìm trận'); }
      await Promise.all([a, b].map(x => until('offered', async () => (await look(x.page)).status === 'offered'))); for (const x of [a, b]) await press(x.page, 'Nhận trận'); await Promise.all([a, b].map(x => onCourt(x.page)));
      const next = (await look(a.page)).room.match; check(id, 'cả hai tìm được trận mới và vào sân', next !== match);
      // The same once more, now with a server that is told to stop.
      await writeFile(bell, ''); const words = await Promise.all([a, b].map(x => until('told', async () => { const t = await x.page.locator('.jb-online-notice').innerText().catch(() => ''); return /máy chủ|bảo trì/i.test(t) && t; }, 15_000)));
      const second = (await lines()).filter(r => r.match === next);
      check(id, 'máy chủ dừng có trật tự: cũng ghi hủy do dịch vụ, báo rõ cho hai người', second.length === 1 && second[0].end === 'service' && second[0].winner === null && words.every(w => w.includes('Không ai bị xử thua')), words[0]);
      check(id, 'không lỗi trang', !a.page.problems.length && !b.page.problems.length, [...a.page.problems, ...b.page.problems]);
    },
    async 'D06-06'(id) {
      const an = await device('An', { viewport: small }), binh = await device('Binh', { channel: 'msedge', viewport: small });
      const read = async () => { const [x, y] = [await openHistory(an.page), await openHistory(binh.page)], [hx, hy] = await Promise.all([an, binh].map(async d => history({ token: await d.page.evaluate(() => localStorage.getItem('bm_token')) }))); return { x, y, hx, hy }; };
      const right = ({ x, y, hx, hy }) => x.rows.length === 1 && y.rows.length === 1 && [hx, hy].every(h => h.matches.length === 1 && h.matches[0].match === 'mau-d06-06' && h.matches[0].longestRally === 9 && h.matches[0].seconds === 180)
        && same(hx.summary, { played: 1, won: 1, streak: 1, smashKmh: 155 }) && same(hy.summary, { played: 1, won: 0, streak: 0, smashKmh: 141 }) && /Binh/.test(x.rows[0]) && /11 – 7/.test(x.rows[0]) && /9 chạm/.test(x.rows[0]) && /155 km\/h/.test(x.rows[0]) && /3:00/.test(x.rows[0]) && /An/.test(y.rows[0]) && /7 – 11/.test(y.rows[0]) && /141 km\/h/.test(y.rows[0]);
      const first = await read(); check(id, 'kết quả gửi hai lần: mỗi người thấy một trận cùng mã, đúng đối thủ, điểm, pha dài, cú đập, thời lượng', right(first), { An: first.x, Binh: first.y });
      await shot(an.page, id + '-An'); await shot(binh.page, id + '-Binh');
      for (const { page, user } of [an, binh]) {
        await page.locator('.jb-online-back').click(); await page.locator('.jb-online-back').click(); await page.locator('.jb-profile').click(); await press(page, 'Đăng xuất'); await press(page, 'Đăng xuất'); await until('signed out', () => page.locator('.jb-login').isVisible()); await page.keyboard.press('Escape');
        await page.locator('.jb-login').click(); await page.fill('input[name=email]', user.email); await page.fill('input[name=password]', user.password); await page.locator('.jb-account-form .jb-primary').click(); await until('signed in', async () => (await page.locator('.jb-profile').textContent()).includes(user.name)); await wait(500); await page.keyboard.press('Escape');
      }
      const old = await Promise.all([An, Binh].map(async who => (await fetch(http + '/badminton/matches', { headers: { authorization: `Bearer ${who.token}` } })).status));
      check(id, 'phiên cũ hết hiệu lực sau khi đăng xuất, nên lần xem sau là bằng phiên mới', old.every(status => status === 401), old);
      const again = await read(); check(id, 'đăng xuất rồi đăng nhập lại: vẫn đúng một trận, thành tích không cộng thêm', right(again) && same(again.x, first.x) && same(again.y, first.y), { An: again.x.summary, Binh: again.y.summary });
      check(id, 'không lỗi trang', !an.page.problems.length && !binh.page.problems.length);
    },
  };
  // The service failure takes the server away from everybody, so it comes second.
  for (const job of ['D06-06', 'D06-05']) await jobs[job](job).catch(error => check(job, 'chạy hết ca', false, error.stack.slice(0, 600)));
});
