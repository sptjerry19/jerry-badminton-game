// D03-01, 02, 03: three full matches side by side on the real backend and match server, each in Chrome (A) and Edge (B). See README.md.
import { readFile } from 'node:fs/promises';
import { evidence, look, onCourt, PERFECT, privateMatch, until } from '../../../../../scripts/jbam-play.mjs';

const CASES = [['D03-01', 'A', 'B', { rttMs: 40, jitterMs: 0, lossPercent: 0 }], ['D03-02', 'C', 'D', { rttMs: 100, jitterMs: 20, lossPercent: 1 }], ['D03-03', 'E', 'F', { rttMs: 180, jitterMs: 40, lossPercent: 3 }]];
const only = process.argv[2]?.split(','), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const plain = ({ rally, winner, score, server }) => ({ rally, winner, score, server });

await evidence('d03', { users: ['A', 'B', 'C', 'D', 'E', 'F'] }, async ({ stack, device, check, shot }) => {
  await Promise.all(CASES.filter(([id]) => !only || only.includes(id)).map(async ([id, one, two, net], n) => {
    const [a, b] = await Promise.all([device(one, { net, mode: 'auto', seed: 42 + n }), device(two, { net, mode: 'auto', seed: 142 + n, channel: 'msedge' })]);
    await privateMatch(a.page, b.page);
    const start = await onCourt(a.page), match = start.room.match, frames = start.frames, began = Date.now();
    let compared = 0, wrong = 0;
    const word = () => [...(a.door.rallies.get(match)?.values() ?? [])].sort((x, y) => x.rally - y.rally).map(plain);
    // Every rally, as soon as both screens have been told: same number, score and next server as the match server said.
    const [va, vb] = await until(id + ' last point', async () => {
      const views = await Promise.all([look(a.page), look(b.page)]), server = word();
      for (const both = Math.min(...views.map(v => v.rallies?.length ?? 0)); compared < both; compared++) if (!views.every(v => same(plain(v.rallies[compared]), server[compared]))) wrong++;
      // The case wants a net touch; when none came by itself, A plays for the tape until there is one.
      if (server.length >= 6) await a.page.evaluate(tape => { window.__qa.tape = tape; }, !a.door.nets.size);
      return views.every(v => v.latest?.winner) && compared === server.length && views;
    }, 420_000);
    for (const { door } of [a, b]) door.net = PERFECT;
    const [oa, ob] = await Promise.all([a, b].map(p => until(id + ' result', async () => { const v = await look(p.page); return v.room?.state === 'over' && v; })));
    await Promise.all([a, b].map(p => p.page.locator('.jb-online-score').waitFor()));
    const text = await Promise.all([a, b].map(async p => [await p.page.locator('.jb-online-card h1').innerText(), await p.page.locator('.jb-online-score').innerText()]));
    await shot(a.page, id + '-A'); await shot(b.page, id + '-B');

    const server = word(), last = server.at(-1), { winner, score } = oa.room.result, id_ = side => stack.users[side === 'near' ? one : two].id;
    const [ha, hb] = await Promise.all([a, b].map(async p => (await (await fetch(`${stack.match.replace('ws', 'http')}/badminton/matches`, { headers: { authorization: `Bearer ${p.user.token}` } })).json()).matches));
    const lines = (await readFile(stack.historyFile, 'utf8')).split('\n').filter(l => l.includes(match)).map(l => JSON.parse(l).result);
    const qa = await a.page.evaluate(() => { const { shown, hits } = window.__qa; return { shown, hits }; }), shownB = await b.page.evaluate(() => window.__qa.shown);
    check(id, 'mỗi pha: hai máy trùng máy chủ về mã pha, điểm, người giao', wrong === 0 && compared === server.length, { rallies: server.length, wrong });
    check(id, 'mỗi pha đúng một điểm, không mã pha nào lặp', server.every((r, i) => r.rally === i + 1 && r.score.near + r.score.far === i + 1));
    // The last rally shows as a score only; its "server" is the winner on every screen.
    const path = ['0,0,near', ...server.map(r => `${r.score.near},${r.score.far},${r.server}`)];
    check(id, 'bảng điểm trên cả hai màn hình đi đúng từng bước đó', same(qa.shown, path) && same(shownB, path), same(qa.shown, path) && same(shownB, path) ? undefined : { path, a: qa.shown, b: shownB });
    check(id, 'cùng người thắng, tỷ số và mã trận ở hai máy, máy chủ, lịch sử', same(oa.room.result, ob.room.result) && oa.room.match === match && ob.room.match === match && same(last.score, score) && last.winner === winner
      && lines.length === 1 && lines[0].winner === id_(winner) && lines[0].end === 'score' && [ha, hb].every(h => h.length === 1 && h[0].match === match) && same(ha[0].score, [score.near, score.far]) && same(hb[0].score, [score.far, score.near]), { score, winner, text });
    check(id, 'màn kết quả ghi đúng', same(text, [[winner === 'near' ? 'Bạn thắng!' : 'Bạn thua', `${score.near} – ${score.far}`], [winner === 'far' ? 'Bạn thắng!' : 'Bạn thua', `${score.far} – ${score.near}`]]));
    check(id, 'không còn lệnh chờ, một kết nối và một NetClient suốt trận', va.pending === 0 && vb.pending === 0 && a.door.sockets === 1 && b.door.sockets === 1 && va.clients === 1 && vb.clients === 1, { pending: [va.pending, vb.pending], sockets: [a.door.sockets, b.door.sockets] });
    const smashes = side => Math.max(0, ...qa.hits.filter(h => h.owner === side && /smash/i.test(h.shot)).map(h => h.speed * 3.6)), best = lines[0].players.map(p => p.smashKmh);
    check(id, 'tốc độ đập trong bản ghi khớp các cú đập đã thấy', Math.abs(best[0] - smashes('near')) <= 1 && Math.abs(best[1] - smashes('far')) <= 1, { record: best, seen: [smashes('near'), smashes('far')].map(Math.round) });
    const rallies = [...a.door.rallies.get(match).values()], near = v => Math.abs(Math.abs(v[0]) - 2.59) < .4 || Math.abs(Math.abs(v[1]) - 6.7) < .4;
    check(id, 'trận có giao, đập, chạm lưới và cầu sát biên', qa.hits.some(h => h.shot.startsWith('serve')) && qa.hits.some(h => /smash/i.test(h.shot)) && a.door.nets.size > 0 && rallies.some(r => r.at && near(r.at)),
      { hits: qa.hits.length, smashes: qa.hits.filter(h => /smash/i.test(h.shot)).length, nets: a.door.nets.size, nearLine: rallies.filter(r => r.at && near(r.at)).length });
    check(id, 'không có lỗi trên trang', !a.page.problems.length && !b.page.problems.length, [...a.page.problems, ...b.page.problems]);
    const numbers = (v, door) => ({ rttMs: Math.round(v.rttMs), inputAckP95Ms: Math.round(v.stats.inputAckP95Ms), corrections: v.stats.corrections, correctionP95Metres: +v.stats.correctionP95Metres.toFixed(2), correctionMaxMetres: +v.stats.correctionMaxMetres.toFixed(2), commands: v.stats.commands, held: `${door.lost}/${door.pieces}` });
    check(id, 'số liệu', true, { net, seconds: Math.round((Date.now() - began) / 1000), fps: Math.round((va.frames - frames) / ((Date.now() - began) / 1000)), A: numbers(va, a.door), B: numbers(vb, b.door) });
  }));
});
