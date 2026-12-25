// D05-01 to D05-04: finding a stranger to play, on the real backend and match server. See README.md.
import { readFile, writeFile } from 'node:fs/promises';
import { evidence, goOnline, look, onCourt, play, press, privateMatch, until, wait } from '../../../../../scripts/jbam-play.mjs';

const START = 1500, STEP = 32, SCALE = 400, small = { width: 800, height: 450 };
/** Finished matches that give accounts a chosen hidden skill, worked out as `MatchHistory` does. Nobody else in them is real. */
function past() {
  const skills = new Map(), lines = [], of = id => skills.get(id) ?? START; let dummy = 900_000;
  const won = (winner, loser) => {
    const change = STEP * (1 - 1 / (1 + 10 ** ((of(loser) - of(winner)) / SCALE))), ids = [winner, loser]; skills.set(winner, of(winner) + change); skills.set(loser, of(loser) - change);
    const at = new Date(Date.UTC(2026, 10, 1) + lines.length * 60_000).toISOString();
    lines.push(JSON.stringify({ result: { v: 1, match: `past-${lines.length}`, kind: 'quick', points: 11, court: 'jerry-outdoor', end: 'score', winner, gone: null,
      players: ids.map((id, n) => ({ id, side: n ? 'far' : 'near', character: 'kai', score: n ? 5 : 11, smashKmh: 100 })), longestRally: 5, seconds: 60, startedAt: at, endedAt: at }, players: ids.map(id => ({ id, name: `Mẫu ${id}` })) }));
  };
  return { lines, of, won, fresh: () => dummy++ };
}

await evidence('d05', { users: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] }, async ({ stack, device, check, shot }) => {
  const http = stack.match.replace('ws', 'http'), id = name => stack.users[name].id, p = past();
  // A one win; B one win and one loss, so about ten points lower; C wins against newcomers until 800 above A.
  p.won(id('A'), p.fresh()); const beaten = p.fresh(); for (let n = 0; n < 12; n++) p.won(p.fresh(), beaten);
  p.won(id('B'), beaten); while (p.of(id('C')) < p.of(id('A')) + 800) p.won(id('C'), p.fresh());
  const skill = Object.fromEntries(['A', 'B', 'C'].map(n => [n, Math.round(p.of(id(n)))]));
  await stack.stopMatch(); await writeFile(stack.historyFile, p.lines.join('\n') + '\n'); await stack.startMatch();
  const counts = async () => (await fetch(http + '/healthz')).json(), clock = page => page.locator('.jb-online-clock').innerText();
  const records = async who => (await readFile(stack.historyFile, 'utf8')).split('\n').filter(l => l && !l.includes('"past-')).map(l => JSON.parse(l).result).filter(r => !who || r.players.some(p => who.includes(p.id)));
  const screen = async page => (await page.locator('.jb-online-card').innerText().catch(() => '')).replace(/\n+/g, ' | ');
  const status = async (d, what) => until(`${d.user.name} is ${what}`, async () => { const v = await look(d.page); return v?.status === what && v; }, 20_000);
  const ranks = () => stack.query(`SELECT points, matches, wins FROM members WHERE email IN ('${stack.users.A.email}', '${stack.users.B.email}') ORDER BY email`), before = await ranks();
  const net = rttMs => ({ rttMs, jitterMs: 0, lossPercent: 0 }), open = (name, rttMs, channel) => device(name, { channel, viewport: small, net: net(rttMs) });
  const [a, b, c, d, e, f, g] = await Promise.all([open('A', 40), open('B', 40, 'msedge'), open('C', 180), open('D', 40), open('E', 40, 'msedge'), open('F', 40), open('G', 40, 'msedge')]);

  // --- D05-01, first step ---
  await goOnline(c.page, 'quick'); await status(c, 'queued'); await wait(1500);
  await Promise.all([goOnline(a.page, 'quick'), goOnline(b.page, 'quick')]);
  const [oa, ob] = await Promise.all([status(a, 'offered'), status(b, 'offered')]), stats = await counts();
  check('D05-01', 'ba người cùng tìm: A gặp B, chỉ một đề nghị, C vẫn chờ', oa.offer.id === ob.offer.id && stats.offers === 1 && stats.queue === 1 && (await look(c.page)).status === 'queued', { rttMs: { A: 40, B: 40, C: 180 }, hiddenSkill: skill, healthz: stats });
  await shot(a.page, 'D05-01-A-de-nghi'); await shot(c.page, 'D05-01-C-cho');
  await Promise.all([press(a.page, 'Nhận trận'), press(b.page, 'Nhận trận')]); await Promise.all([a, b].map(x => onCourt(x.page)));
  const first = (await look(a.page)).room.match, running = await counts();
  check('D05-01', 'cả hai nhận: đúng một trận chạy, C vẫn chờ', (await look(b.page)).room.match === first && running.rooms === 1 && running.offers === 0 && running.queue === 1, running);
  await press(c.page, 'Hủy tìm trận'); await status(c, 'lobby'); await wait(500);
  check('D05-01', 'C hủy được, hàng đợi trống', (await counts()).queue === 0 && !(await look(c.page)).offer, (await counts()).queue);

  const jobs = {
    // The rest of D05-01: both matches to the last point.
    async 'D05-01'(id) {
      const finish = async match => { await play(a.page, 'auto'); await play(b.page, 'serve'); const over = await until('result', async () => { const [x, y] = await Promise.all([look(a.page), look(b.page)]); return x.room?.state === 'over' && y.room?.state === 'over' && x.room.match === match && [x, y]; }, 200_000); await a.page.locator('.jb-online-score').waitFor(); return over; };
      const [x, y] = await finish(first);
      check(id, 'trận một có kết quả, hai máy như nhau', JSON.stringify(x.room.result) === JSON.stringify(y.room.result), x.room.result.score);
      await press(a.page, 'Đấu lại'); await press(b.page, 'Đồng ý đấu lại');
      const next = await until('rematch', async () => { const [x, y] = await Promise.all([look(a.page), look(b.page)]); return x.room?.state === 'playing' && x.room.match !== first && x.latest && y.room?.match === x.room.match && [x, y]; }, 30_000);
      const second = next[0].room.match;
      check(id, 'đấu lại: mã trận mới, bắt đầu 0–0', second !== first && next[0].latest.score.near + next[0].latest.score.far === 0 && next[0].latest.rally === 0, next[0].latest.score);
      await onCourt(a.page); await finish(second); await shot(b.page, 'D05-01-ket-qua-2');
      for (const x of [a, b]) await x.page.getByRole('button', { name: 'Rời phòng', exact: true }).click({ timeout: 3000 }).catch(() => {});
      for (const x of [a, b]) { await until('home', async () => (await x.page.locator('.jb-online-card').getAttribute('data-screen')) === 'home'); await x.page.locator('.jb-online-back').click(); await x.page.locator('.jb-play-entry').waitFor(); }
      const mine = await records([a.user.id, b.user.id]);
      check(id, 'về sảnh: hai kết quả tách biệt', mine.length === 2 && mine[0].match === first && mine[1].match === second && mine.every(r => r.end === 'score'), mine.map(r => r.players.map(p => p.score)));
      const after = await ranks(); check(id, 'không đổi hạng: điểm, số trận và số thắng của hai người ở Jbam như trước', after.length === 2 && JSON.stringify(after) === JSON.stringify(before), after);
    },
    async others() {
      // --- D05-02: D gives up in the very moment the offer reaches the page, then in the moment the server makes it. ---
      const id = 'D05-02', offers = () => d.door.of('offer').length;
      await goOnline(d.page, 'quick'); await status(d, 'queued');
      await d.page.evaluate(() => { const { session } = window.__qa, stop = session.subscribe(state => { if (state.offer) { queueMicrotask(() => { stop(); session.leave(); }); } }); });
      await goOnline(e.page, 'quick'); await until('the offer is gone', async () => offers() === 1 && (await look(e.page)).status === 'lobby' && (await look(d.page)).status === 'lobby'); const madeAt = Date.now();
      check(id, 'D hủy ngay khi có đề nghị: không trận nào chạy, D được tự do, E thôi chờ D', await counts().then(n => n.rooms === 1 && n.offers === 0 && n.queue === 0), await screen(e.page).then(t => t.slice(0, 160)));
      await press(d.page, 'Tìm trận'); await status(d, 'queued'); await wait(17_000 - (Date.now() - madeAt));
      const late = await counts(), v = await look(d.page);
      check(id, 'quá hạn đề nghị cũ: D chỉ có một lượt tìm, không trận, không lịch sử', late.queue === 1 && late.offers === 0 && v.status === 'queued' && !v.room && !(await records([d.user.id, e.user.id])).length, { queue: late.queue, waited: await clock(d.page) });
      // Now the cancel is still on its way when the server pairs them.
      d.door.net = net(800); await wait(300); await press(d.page, 'Hủy tìm trận'); await wait(60); await press(e.page, 'Tìm trận');
      await until('a second offer was made', () => offers() === 2 || e.door.of('offer').length === 2); await until('and is gone', async () => (await look(e.page)).status === 'lobby'); await wait(1500);
      const cross = await counts();
      check(id, 'lệnh hủy đang trên đường thì máy chủ ghép: cũng không trận nào, cả hai tự do', cross.offers === 0 && cross.queue === 0 && (await look(d.page)).status === 'lobby' && !(await look(d.page)).offer && !(await records([d.user.id, e.user.id])).length, { queue: cross.queue, offers: cross.offers });
      d.door.net = net(40); await wait(1000);

      // --- D05-03 ---
      const third = 'D05-03', pair = async () => { await Promise.all([press(d.page, 'Tìm trận'), press(e.page, 'Tìm trận')]); return Promise.all([status(d, 'offered'), status(e, 'offered')]); };
      const [one] = await pair(); await press(d.page, 'Nhận trận'); await until('E told', async () => (await screen(e.page)).includes('Đối thủ đã nhận trận')); await wait(4000); await press(e.page, 'Từ chối');
      await status(d, 'lobby'); await status(e, 'lobby'); const said = await screen(d.page), no = await counts();
      check(third, 'D nhận, E từ chối: không trận, cả hai về màn chơi online', no.offers === 0 && no.queue === 0 && said.includes('Đối thủ đã từ chối trận này'), said.slice(0, 160));
      const [two] = await pair(), from = Date.now(), left = parseInt(await clock(d.page), 10);
      check(third, 'ghép lại: đề nghị mới có bộ đếm riêng, đủ 15 giây', two.offer.id !== one.offer.id && left >= 14, { seconds: left });
      await press(d.page, 'Nhận trận'); await shot(d.page, third + '-D-da-nhan'); await status(d, 'lobby'); const took = (Date.now() - from) / 1000; await wait(16_000 - (Date.now() - from));
      const texts = [await screen(d.page), await screen(e.page)], end = await counts();
      check(third, 'E không trả lời: hết hạn sau 15 giây, không kết quả, không xử thua', took > 13.5 && took < 16.5 && end.offers === 0 && !(await records([d.user.id, e.user.id])).length, { seconds: +took.toFixed(1), D: texts[0].slice(0, 160), E: texts[1].slice(0, 160) });
      await shot(e.page, third + '-E-het-han');
      await press(d.page, 'Tìm trận'); await status(d, 'queued'); check(third, 'D tìm lại được ngay', (await counts()).queue === 1); await press(d.page, 'Hủy tìm trận'); await status(d, 'lobby');

      // --- D05-04 ---
      const last = 'D05-04'; await goOnline(f.page, 'room'); await press(f.page, 'Tạo phòng'); const code = await until('room code', async () => (await f.page.locator('.jb-online-code').innerText().catch(() => '')).trim());
      await goOnline(g.page, 'room'); await g.page.locator('#jb-online-code').fill(code); await press(g.page, 'Vào phòng'); await until('both in the room', async () => (await look(f.page)).room?.players.length === 2);
      await press(c.page, 'Tìm trận'); await status(c, 'queued'); await wait(36_000);
      const [vc, vf, vg, n] = [await look(c.page), await look(f.page), await look(g.page), await counts()];
      check(last, 'C chờ quá 30 giây (mức mở rộng tối đa): vẫn chờ, không bị đưa vào phòng nào', vc.status === 'queued' && !vc.room && !vc.offer && n.queue === 1 && n.offers === 0, { waited: await clock(c.page) });
      check(last, 'F và G vẫn ở phòng riêng của mình', [vf, vg].every(v => v.room?.code === code && v.room.state === 'waiting' && v.room.players.length === 2) && !f.door.of('offer').length && !g.door.of('offer').length);
      for (const x of [f, g]) await x.page.getByRole('button', { name: 'Sẵn sàng', exact: true }).click(); await Promise.all([f, g].map(x => onCourt(x.page)));
      const match = (await look(f.page)).room.match, twin = await open('F', 40, 'msedge'); await goOnline(twin.page, 'quick').catch(() => {});
      const refused = await until('second device refused', async () => { const t = await screen(twin.page); return /thiết bị khác|nơi khác/.test(t) && t; }, 20_000); await wait(1000);
      const during = await look(f.page), m = await counts();
      check(last, 'F đang đấu, tìm thường trên máy thứ hai: bị từ chối', !(await look(twin.page))?.room && m.queue === 1, refused.slice(0, 160));
      check(last, 'trận của F vẫn chạy trên máy đầu, F chỉ có một trận', during.room.match === match && during.status === 'room' && during.room.state === 'playing' && during.away === null && m.offers === 0); await shot(twin.page, last + '-may-thu-hai');
      await press(c.page, 'Hủy tìm trận');
    },
  };
  await Promise.all(Object.entries(jobs).map(([id, run]) => run(id).catch(error => check(id, 'chạy hết ca', false, error.stack.slice(0, 600)))));
  const problems = [a, b, c, d, e, f, g].flatMap(x => x.page.problems); check('D05', 'không lỗi trang nào', !problems.length, problems);
});
