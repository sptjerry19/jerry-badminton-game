// F05-05 trên Game thật trong trình duyệt: cùng hạt giống (314159), cùng người chơi tự động, ba lần chơi với đồ mặc định,
// đủ đồ và phụ kiện, đủ đồ nhưng tắt ba hiệu ứng. Vòng lặp thật của game chạy theo đồng hồ giả 60 khung/giây nên mọi khung hình,
// kể cả quãng dừng khi đập, lặp lại được. So từng tích tắc chạm cầu, người đánh, điểm rơi, phán quyết và tỷ số.
import { withGame, saved, control, BASIC, EVERYTHING } from './common.mjs';
const OFF = { showTrail: false, showSmash: false, showCelebration: false }, NEED = ['chạm lưới', 'cứu sát biên', 'phòng thủ', 'đập nhảy'];
const RUNS = { 'mac-dinh': { outfit: BASIC }, 'day-du': { outfit: EVERYTHING }, 'day-du-tat-hieu-ung': { outfit: EVERYTHING, settings: OFF } };
/** Chơi tới khi đủ 10 pha và đủ bốn tình huống, hoặc hết trận. Máy gần như không bao giờ đánh chạm lưới, nên ở pha thứ 9 script hạ cầu
 *  xuống ngang mép lưới khi nó sắp qua lưới lần đầu: một đầu vào cố định, giống nhau ở cả ba lần chơi. */
const play = p => p.evaluate(async need => {
  const g = __qa.game, out = { hits: [], rallies: [], frames: 0, seen: { line: 0, ribbon: 0, swoosh: 0, confetti: 0 } }, situations = new Set(), smash = s => /Smash/.test(s ?? '');
  g.mode = { kind: 'match', difficulty: 'hard', points: 21, doubles: false }; __free = false; __dev.autoplayer(true);
  while (__dev.state().view !== 'play') await new Promise(r => setTimeout(r, 20));
  // Đồng hồ giả: từ đây khung hình chỉ chạy khi script gọi.
  let now = Math.ceil(performance.now()) + 1000, id = 1e9, queue = new Map(); window.requestAnimationFrame = cb => { queue.set(++id, cb); return id; }; window.cancelAnimationFrame = n => { queue.delete(n); };
  while (!queue.has(g.loop.raf)) await new Promise(r => setTimeout(r, 5));
  performance.now = () => now; Object.assign(g.loop, { last: now, acc: 0 }); g.loop.limiter.next = -Infinity; g.hitStop = 0;
  let tick = 0, landing = null, net = 0, last = ''; const step = g.step; let lowered = false; g.step = dt => { tick++; step(dt); const { state, inPlay } = g.shuttle, { pos, vel } = state;
    if (!lowered && out.rallies.length === 8 && g.flow.state === 'rally' && inPlay && pos.z * vel.z < 0 && Math.abs(pos.z) < Math.abs(vel.z) * dt * 3) { pos.y = 1.5; lowered = true; } };
  g.events.on('shuttleHit', e => { const { x, y, z } = e.pos; if (e.shot === 'jumpSmash') situations.add('đập nhảy'); if (smash(last) && !smash(e.shot)) situations.add('phòng thủ');
    if ((e.owner === 'near' ? g.kai : g.mai).lungeDive.state === 'dive' && Math.min(2.59 - Math.abs(x), 6.7 - Math.abs(z)) < .6) situations.add('cứu sát biên'); last = e.shot; out.hits.push([tick, e.owner, e.shot, e.grade, e.speed, x, y, z]); });
  g.events.on('shuttleLanded', e => { landing = e.pos.toArray(); }); g.events.on('shuttleNet', () => { net++; situations.add('chạm lưới'); });
  const P = g.particles, burst = P.burst.bind(P); P.burst = (pos, kind) => { if (kind === 'confetti') out.seen.confetti++; burst(pos, kind); };
  g.events.on('rallyEnded', e => { out.rallies.push({ tick, landing, net, result: JSON.parse(JSON.stringify(e.result)), score: { ...g.flow.rules.score } }); landing = null; net = 0; last = ''; });
  __free = true;
  const enough = () => g.view !== 'play' || g.flow.state === 'gameOver' || out.rallies.length >= 10 && need.every(s => situations.has(s));
  while (!enough() && out.frames < 60000) { now += 1000 / 60; const due = [...queue.values()]; queue.clear(); for (const run of due) run(now); out.frames++; const e = __effects(); out.seen.line += e.line; out.seen.ribbon += e.ribbon; if (e.swoosh && smash(g.figure.near.swing.shot)) out.seen.swoosh++; if (out.frames % 20 === 0) await new Promise(r => setTimeout(r)); if (out.frames % 2000 === 0) console.info(`${out.frames} khung, ${out.rallies.length} pha, ${[...situations]}`); }
  return { ...out, situations: [...situations].sort() };
}, NEED);
await withGame(async (open, browser) => {
  const problems = [], expect = (ok, text) => { if (!ok) problems.push(text); };
  const results = Object.fromEntries(await Promise.all(Object.entries(RUNS).map(async ([name, look]) => { const p = await open({ viewport: { width: 640, height: 360 } }, saved({ character: 'kai', ...look })); await control(p); p.on('console', m => { if (m.type() === 'info') console.error(name, m.text()); }); const r = await play(p); problems.push(...p.errors); return [name, r]; })));
  const base = results['mac-dinh'], report = { browser };
  expect(base.rallies.length >= 10, 'chưa đủ 10 pha'); expect(NEED.every(s => base.situations.includes(s)), 'thiếu tình huống: ' + base.situations);
  for (const [name, r] of Object.entries(results)) {
    const spot = Math.max(0, ...r.rallies.map((x, i) => { const y = base.rallies[i]; return x.landing && y?.landing ? Math.hypot(...x.landing.map((v, k) => v - y.landing[k])) : x.landing === (y?.landing ?? null) ? 0 : 1; }));
    report[name] = { rallies: r.rallies.length, hits: r.hits.length, frames: r.frames, score: r.rallies.at(-1).score, landingGapMm: spot * 1000, sameHits: JSON.stringify(r.hits) === JSON.stringify(base.hits), sameRallies: JSON.stringify(r.rallies) === JSON.stringify(base.rallies), situations: r.situations, drawn: r.seen };
    expect(report[name].sameHits && report[name].sameRallies && spot < .001, name + ': khác bản mặc định');
  }
  const on = results['day-du'].seen, off = results['day-du-tat-hieu-ung'].seen;
  expect(on.ribbon && on.line && on.swoosh && on.confetti, 'bật mà thiếu hiệu ứng'); expect(!off.ribbon && !off.line && !off.swoosh && !off.confetti, 'tắt mà vẫn vẽ'); expect(!base.seen.ribbon, 'đồ mặc định có vệt cầu mua');
  console.log(JSON.stringify({ ...report, problems }, null, 1)); if (problems.length) process.exitCode = 1;
});
