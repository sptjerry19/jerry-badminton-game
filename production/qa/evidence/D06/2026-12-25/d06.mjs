// D06-01 to D06-04: losing the connection and leaving, on the real backend and match server. See README.md. `node d06.mjs D06-01,D06-02` runs only those.
import { readFile } from 'node:fs/promises';
import { bothReady, evidence, look, onCourt, play, press, privateMatch, until, wait } from '../../../../../scripts/jbam-play.mjs';

const only = process.argv[2]?.split(','), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
await evidence('d06' + (only ? '-' + only.map(id => id.slice(-2)).join('-') : ''), { users: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] }, async ({ stack, device, check, shot }) => {
  const http = stack.match.replace('ws', 'http');
  const history = async who => (await (await fetch(http + '/badminton/matches', { headers: { authorization: `Bearer ${who.user.token}` } })).json());
  const records = async match => (await readFile(stack.historyFile, 'utf8').catch(() => '')).split('\n').filter(l => l.includes(match)).map(l => JSON.parse(l).result);
  const pair = async (one, two, options = {}, other = {}) => {
    const [a, b] = await Promise.all([device(one, { viewport: { width: 800, height: 450 }, ...options }), device(two, { channel: 'msedge', viewport: { width: 800, height: 450 }, ...other })]);
    await privateMatch(a.page, b.page);
    return { a, b, match: (await look(a.page)).room.match };
  };
  /** The same moment of the match on both screens. */
  const agree = (a, b) => until('both screens agree', async () => { const [x, y] = await Promise.all([look(a.page), look(b.page)]), now = v => v.latest && [v.room?.match, v.latest.phase, v.latest.score, v.latest.server, v.latest.rally]; return now(x) && same(now(x), now(y)) && [x, y]; });
  const away = (b, who) => until('opponent told', async () => (await b.page.locator('.jb-online-message').innerText().catch(() => '')).includes(`${who} bị mất kết nối`));
  const back = a => until('back in the match', async () => { const v = await look(a.page); return v.status === 'room' && v.latest && v; }, 12_000);
  const cases = {
    async 'D06-01'(id) {
      const { a, b, match } = await pair('A', 'B'), serving = await agree(a, b);
      check(id, 'A ở ghế 1 (near) và đang giữ cầu giao', serving[0].side === 'near' && serving[0].latest.phase === 'serving' && serving[0].latest.server === 'near' && serving[0].latest.held);
      const cut = Date.now(); a.door.cut(); await away(b, 'A'); const told = Date.now() - cut, held = await look(b.page);
      check(id, 'máy chủ báo A mất kết nối, giữ ghế 1; B vẫn trong trận', held.status === 'room' && held.away === 'near' && held.room.match === match && held.room.players.some(p => p.id === a.user.id && p.side === 'near' && !p.connected), { toldAfterMs: told });
      await shot(b.page, id + '-B-cho'); await shot(a.page, id + '-A-mat-mang');
      await wait(5000 - (Date.now() - cut)); a.door.restore(); const lost = Date.now(); await back(a);
      const [x, y] = await agree(a, b);
      check(id, 'nối lại sau 5 giây: đúng trận, ghế, tỷ số, A vẫn giữ cầu', x.room.match === match && x.side === 'near' && y.away === null && same(x.latest.score, { near: 0, far: 0 }) && x.latest.phase === 'serving' && x.latest.server === 'near' && x.latest.held, { backAfterMs: Date.now() - lost });
      check(id, 'không sinh lượt giao nào khi vắng', !(await b.page.evaluate(() => window.__qa.hits.length)));
      await play(a.page, 'serve'); await until('service', async () => (await look(b.page)).latest.phase === 'rally'); await play(a.page, 'idle'); await until('point', async () => (await look(b.page)).latest.rally === 1, 20_000);
      check(id, 'A giao một lần, đúng một cú giao và một điểm', await b.page.evaluate(() => window.__qa.hits.filter(h => h.shot.startsWith('serve')).length) === 1 && same((await agree(a, b))[0].latest.score, { near: 1, far: 0 }));
      check(id, 'không lỗi trang, chưa có kết quả nào được ghi', !a.page.problems.length && !b.page.problems.length && !(await records(match)).length);
    },
    async 'D06-02'(id) {
      const { a, b, match } = await pair('C', 'D', { mode: 'auto' }, { mode: 'auto', seed: 7 });
      const cut = await until('a rally in full flight', async () => { const v = await look(b.page), hits = await b.page.evaluate(() => window.__qa.hits.at(-1)); return v.latest.rally >= 2 && v.latest.phase === 'rally' && v.latest.tick - hits?.tick < 60 && v; }, 90_000);
      // Nothing is closed: packets just stop arriving, as when a phone leaves its Wi-Fi.
      const t = Date.now(); a.door.freeze(); await away(b, 'C'); const told = Date.now() - t, stood = await look(b.page), word = () => [...a.door.rallies.get(match).values()].length;
      check(id, 'máy chủ nhận ra A im lặng, giữ ghế 1, dừng trận; B vẫn trong trận', stood.away === 'near' && stood.room.match === match, { noticedAfterMs: told });
      await wait(25_000 - (Date.now() - t)); const still = await look(b.page);
      check(id, 'trong lúc chờ trận đứng yên, không điểm nào được cộng', still.latest.tick === stood.latest.tick && same(still.latest.score, stood.latest.score), { score: still.latest.score });
      a.door.restore(); const v = await back(a), took = Date.now() - t;
      check(id, 'nối lại sau 25 giây: đúng trận và ghế 1', v.room.match === match && v.side === 'near', { secondsAway: +(took / 1000).toFixed(1) });
      const now = await agree(a, b), rally = stood.latest.rally;
      check(id, 'tỷ số và mã pha không lùi, cầu của pha đã xong không sống lại', now[0].latest.rally >= rally && now[0].latest.score.near + now[0].latest.score.far === now[0].latest.rally, { atLoss: [cut.latest.rally, cut.latest.score], atReturn: [now[0].latest.rally, now[0].latest.score] });
      await until('two more rallies', async () => (await look(b.page)).rallies.length >= rally + 2, 60_000); const [x, y] = await agree(a, b), of = v => v.rallies.map(({ rally, winner, score, server }) => ({ rally, winner, score, server })), n = Math.min(x.rallies.length, y.rallies.length);
      check(id, 'trận chơi tiếp, hai máy có cùng danh sách điểm, mỗi pha một lần', same(of(x).slice(0, n), of(y).slice(0, n)) && of(x).every((r, i) => r.rally === i + 1 && r.score.near + r.score.far === i + 1) && word() > 0, { rallies: n });
      check(id, 'không lỗi trang, chưa có kết quả nào được ghi', !a.page.problems.length && !b.page.problems.length && !(await records(match)).length);
    },
    async 'D06-03'(id) {
      // The last point is on its way to A for 150 ms when the network goes, so A has not seen it.
      const { a, b, match } = await pair('E', 'F', { mode: 'auto', net: { rttMs: 300, jitterMs: 0, lossPercent: 0 } }, { mode: 'serve' });
      for (const end = Date.now() + 200_000; ;) { const all = [...a.door.rallies.get(match)?.values() ?? []], { score } = all.at(-1) ?? {}; if (score && Math.max(score.near, score.far) >= 11 && Math.abs(score.near - score.far) >= 2) break; if (Date.now() > end) throw new Error('no last point'); await wait(5); }
      a.door.cut(); a.door.net = { rttMs: 0, jitterMs: 0, lossPercent: 0 }; const t = Date.now(), unseen = await look(a.page);
      check(id, 'A mất mạng đúng lúc chốt điểm cuối, chưa thấy điểm đó', !unseen.latest?.winner, { seen: unseen.latest?.score });
      const over = await until('B has the result', async () => { const v = await look(b.page); return v.room?.state === 'over' && v; });
      check(id, 'B có kết quả, ghế và người thắng đã chốt', over.room.result.winner === 'near' && over.room.players.some(p => p.id === a.user.id && !p.connected), over.room.result.score);
      await wait(5000 - (Date.now() - t)); a.door.restore();
      const mine = await until('A has the result', async () => { const v = await look(a.page); return v.status === 'room' && v.room?.state === 'over' && v; }, 12_000); await a.page.locator('.jb-online-score').waitFor();
      const text = [await a.page.locator('.jb-online-card h1').innerText(), await a.page.locator('.jb-online-score').innerText()], { near, far } = over.room.result.score;
      check(id, 'nối lại sau 5 giây: màn kết quả đúng trận, đúng tỷ số', mine.room.match === match && same(mine.room.result, over.room.result) && same(text, ['Bạn thắng!', `${near} – ${far}`]), text);
      await shot(a.page, id + '-A-ket-qua'); await wait(1000);
      const [ha, hb, lines] = [await history(a), await history(b), await records(match)];
      check(id, 'một bản ghi, mỗi người một trận, không có trận mới', lines.length === 1 && lines[0].end === 'score' && [ha, hb].every(h => h.matches.length === 1 && h.matches[0].match === match) && ha.summary.won === 1 && hb.summary.won === 0 && mine.matchNo <= 1, { summary: [ha.summary, hb.summary] });
      const best = await b.page.evaluate(() => Math.max(0, ...window.__qa.hits.filter(h => h.owner === 'near' && /smash/i.test(h.shot)).map(h => h.speed * 3.6)));
      check('D06-06', 'thành tích trong bản ghi khớp các cú đập đã thấy', Math.abs(lines[0].players[0].smashKmh - best) <= 1 && ha.summary.smashKmh === lines[0].players[0].smashKmh, { record: lines[0].players.map(p => p.smashKmh), seen: Math.round(best) });
    },
    async 'D06-04'(id) {
      const { a, b, match } = await pair('G', 'H', { mode: 'auto' }, { mode: 'auto', seed: 5 });
      await until('a point', async () => (await look(b.page)).latest.rally >= 1, 60_000);
      a.door.cut(); const t = Date.now(); await until('B told', async () => (await b.page.locator('.jb-online-notice').innerText().catch(() => '')).includes('mất kết nối quá lâu'), 34_000);
      const after = (Date.now() - t) / 1000;
      check(id, 'quá 30 giây: B được báo thắng vì A mất kết nối quá lâu', after > 29 && after < 33, { seconds: +after.toFixed(1), text: await b.page.locator('.jb-online-notice').innerText() });
      await wait(35_000 - (Date.now() - t)); const alone = await a.page.locator('.jb-online-card').innerText();
      check(id, 'máy A nói rõ mất kết nối', alone.includes('Không kết nối được máy chủ trận đấu'), alone.replace(/\n+/g, ' | ').slice(0, 140));
      a.door.restore(); await press(a.page, 'Thử lại');
      const text = await until('A told', async () => (await a.page.locator('.jb-online-notice').innerText()).includes('xử thua') && a.page.locator('.jb-online-notice').innerText());
      check(id, 'nối lại lần 1: A biết mình thua do quá hạn, không vào lại trận', text.includes('mất kết nối quá lâu nên bị xử thua') && !(await look(a.page)).room, text);
      await shot(a.page, id + '-A-qua-han');
      await a.page.reload(); await a.page.locator('.jb-play-entry').waitFor(); await wait(2500);
      check(id, 'nối lại lần 2 (tải lại trang): vẫn không có trận cũ', await a.page.locator('.jb-play-entry').isVisible());
      const lines = await records(match);
      check(id, 'đúng một kết quả, xử thua A do quá hạn', lines.length === 1 && lines[0].end === 'timeout' && lines[0].gone === a.user.id && lines[0].winner === b.user.id && (await history(a)).summary.played === 1 && (await history(b)).summary.won === 1, { end: lines[0]?.end, records: lines.length });

      // The second match: leaving on purpose.
      const { drive } = await import('../../../../../scripts/jbam-play.mjs'); await drive(a.page, { mode: 'auto' });
      await b.page.locator('.jb-online-back').click(); await b.page.locator('.jb-play-entry').waitFor();
      await privateMatch(a.page, b.page); const second = (await look(a.page)).room.match;
      const menu = a.page.locator('.jb-menu:visible'), pause = async () => { await a.page.evaluate(() => document.querySelector('.jb-pause').click()); await menu.getByRole('button', { name: 'Rời trận' }).click(); return menu.getByRole('button', { name: /Chắc chắn rời/ }).innerText(); };
      const warning = await pause(), tick = (await look(b.page)).latest.tick; await shot(a.page, id + '-A-canh-bao'); await wait(1000);
      const during = await look(b.page); await menu.getByRole('button', { name: 'Tiếp tục' }).click(); await wait(500);
      check(id, 'hủy ở cảnh báo: trận không dừng, không kết quả nào được ghi', /thua/i.test(warning) && during.latest.tick > tick + 60 && during.room.state === 'playing' && (await look(a.page)).room.state === 'playing' && !(await records(second)).length, warning);
      await pause(); await menu.getByRole('button', { name: /Chắc chắn rời/ }).click();
      const won = await until('B told', async () => (await b.page.locator('.jb-online-notice').innerText().catch(() => '')).includes('rời trận') && b.page.locator('.jb-online-notice').innerText()); await wait(500);
      const left = await records(second);
      check(id, 'xác nhận rời: một bản ghi bỏ trận chủ động, B thắng', left.length === 1 && left[0].end === 'left' && left[0].gone === a.user.id && left[0].winner === b.user.id && won.includes('Bạn thắng'), won);
      const [ha, hb] = [await history(a), await history(b)];
      check(id, 'lịch sử hai trận tách biệt, lý do khác nhau', same(ha.matches.map(m => [m.outcome, m.end]), [['lost', 'left'], ['lost', 'timeout']]) && same(hb.matches.map(m => [m.outcome, m.end]), [['won', 'left'], ['won', 'timeout']]) && hb.summary.streak === 2);
      check(id, 'không lỗi trang', !a.page.problems.length && !b.page.problems.length, [...a.page.problems, ...b.page.problems]);
    },
  };
  await Promise.all(Object.entries(cases).filter(([id]) => !only || only.includes(id)).map(([id, run]) => run(id).catch(error => check(id, 'chạy hết ca', false, error.stack.slice(0, 600)))));
});
