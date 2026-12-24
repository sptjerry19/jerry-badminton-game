// Chơi cả một bài chính thức bằng ngón chạm giả lập, vào từ menu Học viện thật.
import { prepare, begin, play } from './touchPlayer.mjs';
export const saved = p => p.evaluate(() => { const d = JSON.parse(localStorage.getItem('badminton.profile.default')); return { academy: d.academy, academyBest: d.academyBest }; });
export const profile = p => p.evaluate(() => JSON.parse(localStorage.getItem('badminton.profile.default')));
export const options = p => p.locator('.jb-menu:not([hidden]) select option').allTextContents();
export const faults = p => p.locator('.jb-menu:not([hidden]) li').allTextContents();
const settle = p => p.evaluate(() => { const g = window.__qa.game; if (g.view === 'play') for (let i = 0; i < 12; i++) g.render(1, 1 / 60); });
export const shot = async (p, file) => { await settle(p); await p.screenshot({ path: file }); };
/** Bài 1: kéo cần vào vòng vàng, vuốt để đưa vòng ngắm vào vòng xanh, đứng chờ tín hiệu. `skip`: các lượt không ngắm. */
export async function playFirst(p, { skip = [], file } = {}) {
  await p.press1('Bắt đầu bài chính thức'); await p.view('play'); await begin(p);
  let at = null, trial = 0, aimed = 0, shotAt = 0; const lines = new Set(), log = [];
  const look = ticks => p.evaluate(ticks => { const g = window.__qa.game; for (let i = 0; i < ticks; i++) window.__dev.runSimulation(1 / 240); g.render(1, ticks / 240);
    const m = g.lessons.movement, s = m.engine.snapshot(); return { trial: m.trial, wait: m.wait, finished: s.finished, results: s.results.map(r => r.outcome), text: g.lessons.status.textContent, x: g.kai.pos.x, z: g.kai.pos.z, ax: g.courtAim.x, az: g.courtAim.z }; }, ticks);
  for (let n = 0; n < 1500; n++) {
    const s = await look(4); lines.add(s.text.replace(/\d+\.\d giây/, 'N giây').replace(/Lượt \d+/, 'Lượt n')); if (s.finished) { log.push(...s.results); break; } if (s.wait > 0) continue;
    if (s.trial !== trial) { trial = s.trial; aimed = 0; }
    const side = trial % 2 ? 1 : -1, dx = side * .8 - s.x, dz = 3 - s.z, d = Math.hypot(dx, dz); // hai vòng nhìn thấy trên sân
    if (d > .2) { const pull = Math.min(48, 14 + d * 60); if (!at) await p.touch('touchStart', [1, 150, 250]); at = [1, 150 + dx / d * pull, 250 + dz / d * pull]; await p.touch('touchMove', at); }
    else if (at) { await p.touch('touchEnd', at); at = null; }
    else if (aimed < 3 && !skip.includes(trial) && Math.hypot(-side * 1.3 - s.ax, -4.15 - s.az) > .2) { aimed++; const ex = 600 + (-side * 1.3 - s.ax) / .017, ey = 170 + (-4.15 - s.az) / .024;
      await p.touch('touchStart', [2, 600, 170]); await p.touch('touchMove', [2, (600 + ex) / 2, (170 + ey) / 2]); await look(2); await p.touch('touchMove', [2, ex, ey]); await look(2); await p.touch('touchEnd', [2, ex, ey]); }
    else if (file && !shotAt) { shotAt = 1; await shot(p, file); }
  }
  const line = await p.evaluate(() => window.__qa.game.lessons.status.textContent);
  await p.tapOn('.jb-pause'); await p.press1('Về menu'); await p.view('main'); await p.academy();
  return { results: log, line, texts: [...lines] };
}
/** Bài 2–12. `wrong`: { số lượt: kiểu sai } hoặc hàm (lượt, các lượt đã chơi). Chụp giữa lượt đầu vào `file`. */
export async function playLesson(p, n, { wrong = {}, file } = {}) {
  await p.choose(n); const log = [];
  for (let i = 1; i <= 10; i++) {
    await p.press1(i === 1 ? 'Bắt đầu bài chính thức' : 'Lượt chính thức tiếp theo'); await p.view('play').catch(async e => { await p.screenshot({ path: (process.env.TEMP ?? '.') + '/ket.png' }); throw new Error(`bài ${n} lượt ${i}: ` + await p.panel() + ' ' + e.message); }); await begin(p);
    const how = typeof wrong === 'function' ? wrong(i, log) : wrong[i]; let seen = 0, done = i > 1 || !file;
    // Chụp khi gợi ý, vùng đích và cầu tới cùng ở trên màn hình; trò chơi đứng yên trong lúc chụp.
    const r = await play(p, { wrong: how, onState: async s => { if (done || !(s.step?.service || s.route || s.shuttle.inPlay) || seen++ < (s.step?.service ? 3 : 10)) return; done = true; await shot(p, file); } });
    if (r.view === 'play') throw new Error(`bài ${n} lượt ${i} không kết thúc: ` + JSON.stringify(r));
    log.push({ wrong: how, hint: r.texts, hits: r.hits, aim: r.aimed, lands: r.lands, panel: (await p.panel()).split(' · Chính thức')[0] });
  }
  return { log, faults: await faults(p), panel: await p.panel(), correct: log.filter(x => /(^| · )Đạt( ·|$)/.test(x.panel)).length };
}
export { prepare };
