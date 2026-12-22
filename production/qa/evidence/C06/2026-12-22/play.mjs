// Chơi thật bài 7–12 qua menu Học viện trong Chrome không giao diện. Chạy từ gốc repo:
//   PLAYWRIGHT_CORE=.../index.mjs CACHE=/thư/mục/tạm node production/qa/evidence/C06/2026-12-22/play.mjs
// Vòng lặp khung hình được dừng, thời gian chạy bằng __dev.runSimulation. Phím là sự kiện bàn phím tổng hợp,
// nút chuột và điểm ngắm đi qua __dev.press / __dev.aimAt. Không ghi điểm, không ghi kết quả chấm.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE).href);
const { createServer } = await import(pathToFileURL(path.resolve('node_modules/vite/dist/node/index.js')).href);
const out = name => new URL(name, import.meta.url).pathname, seen = {}, errors = [];
const probe = { name: 'c06-observer', enforce: 'pre', transform(code, id) {
  if (id.split('?')[0].endsWith('/src/game/Game.ts')) return code.replace(' start():void{', ' start():void{(window as any).__qa={game:this};');
} };
const button = (p, name) => p.getByRole('button', { name, exact: true }).locator('visible=true');
const status = p => p.locator('.jb-menu:not([hidden]) p[role=status]').first().textContent();
const shot = async (p, name) => {
  await p.evaluate(() => { const g = window.__qa.game; if (g.view === 'play') for (let i = 0; i < 12; i++) g.render(1, 1 / 60); });
  await p.screenshot({ path: out(name) });
};
const ready = p => p.evaluate(() => {
  const g = window.__qa.game; g.loop.stop(); g.runtime.forceRun = true;
  const held = new Set(), key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
  const hold = (code, on) => { if (on !== held.has(code)) { on ? held.add(code) : held.delete(code); key(on ? 'keydown' : 'keyup', code); } };
  const walk = (x, z, r = .06) => { const k = g.kai.pos; hold('KeyD', x - k.x > r); hold('KeyA', k.x - x > r); hold('KeyS', z - k.z > r); hold('KeyW', k.z - z > r); return Math.hypot(x - k.x, z - k.z) < .15; };
  // Chơi cả lượt theo gợi ý; stop: dừng sau lần chạm thứ n để chụp. idle: đứng yên vung sai chỗ.
  window.__play = ({ wrong, stop } = {}) => {
    if (window.__s === undefined) window.__s = { step: null, answered: false, phase: -1, from: g.events.lastSeq, hits: [] };
    const st = window.__s;
    for (let t = 0; t < 6000 && g.view === 'play'; t++) {
      const step = g.lessons.step;
      if (step !== st.step) Object.assign(st, { step, answered: false, phase: -1 });
      const play = st.answered && step.finish || step, route = step.route?.[g.lessons.part];
      window.__dev.aimAt(play.aim.x, play.aim.z);
      if (route) { hold('ShiftLeft', true); walk(route.x, route.z, .1); }
      else {
        const spot = st.answered ? window.__landing() : null, off = wrong === 'far' ? 1.9 : 0;
        const there = spot ? walk(spot.x - .35, spot.z + .45) : walk(step.stand.x + off, step.stand.z), b = play.stroke.button, s = g.shuttle;
        if (st.phase < 0 && s.inPlay && (b === 'save' ? s.state.pos.z > 0 : (there || wrong === 'far') && (s.state.vel.y < 0))) st.phase = 0;
        if (st.phase >= 0) {
          if (st.phase === 0) { if (play.stroke.jump && wrong !== 'ground') key('keydown', 'Space'); if (b === 'smash') key('keydown', 'KeyE'); else if (b === 'save') key('keydown', 'KeyQ'); else window.__dev.press(b, .15); }
          if (st.phase === 1) for (const k of ['Space', 'KeyE', 'KeyQ']) key('keyup', k);
          if (play.stroke.back) hold('KeyS', st.phase < 24);
          st.phase++;
        }
      }
      window.__dev.runSimulation(1 / 120);
      for (const e of g.events.recent) if (e.seq > st.from) { st.from = e.seq; if (e.type === 'shuttleHit') {
        st.hits.push(`${e.data.owner} ${e.data.shot} ${Math.round(e.data.speed * 3.6)}km/h bot ${g.mai.pos.z.toFixed(2)}`);
        if (e.data.owner === 'far') { st.answered = true; st.phase = -1; }
        if (st.hits.length === stop) { for (let n = 0; n < 18 && g.view === 'play'; n++) window.__dev.runSimulation(1 / 120); return { hint: g.lessons.status.textContent, hits: st.hits, far: g.figure.far.root.visible }; }
      } }
      if (route && stop && g.lessons.part === stop) return { hint: g.lessons.status.textContent };
    }
    for (const k of [...held]) hold(k, false);
    const hits = st.hits; window.__s = undefined; return { hits, view: g.view };
  };
  // Điểm rơi: tính bằng cùng phép dự đoán mà trò chơi dùng để vẽ vòng đón.
  window.__landing = () => { g.predictionT = 0; const s = g.shuttle.state, l = window.__predict(s); return l ?? s.pos; };
});
const lessons = p => p.locator('.jb-menu:not([hidden]) select option').allTextContents();
const academy = async p => { await button(p, 'Học viện').first().click(); await button(p, 'Bài học và thử thách').click(); };
const choose = (p, n) => p.locator('.jb-menu:not([hidden]) select').selectOption(String(n));

const v = await createServer({ root: path.resolve('.'), cacheDir: path.join(process.env.CACHE, 'c06-vite'), logLevel: 'error', plugins: [probe],
  server: { host: '127.0.0.1', port: 5191, strictPort: true, hmr: false, watch: null } });
await v.listen(); let b;
try {
  b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] }); seen.browser = b.version();
  const open = async (viewport, init) => {
    const p = await (await b.newContext({ viewport })).newPage(); p.on('pageerror', e => errors.push(e.message));
    if (init) await p.addInitScript(init);
    // Hồ sơ kiểu cũ, chưa có trường kỷ lục, đã qua bài 1–6.
    await p.addInitScript(() => { const k = 'badminton.profile.default'; if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ version: 1, id: 'default', name: 'Khách',
      appearance: { avatar: 'kai', character: 'kai', outfit: 'default', court: 'default' }, settings: { sensitivity: .0022, invertY: false, volume: .7, showLanding: null },
      academy: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 }, recent: [] })); });
    await p.goto('http://127.0.0.1:5191/'); await p.waitForFunction(() => window.__dev?.state().ready && window.__qa);
    await p.evaluate(async () => { const [{ predictLanding }, { config }] = await Promise.all([import('/src/shuttle/ShuttlePhysics.ts'), import('/src/game/GameConfig.ts')]);
      window.__predict = s => predictLanding(s, config.shuttle)?.pos; });
    await ready(p); await academy(p); return p;
  };
  const p = await open({ width: 1366, height: 768 });
  seen.before = await lessons(p); assert.ok(seen.before[6].endsWith('Đã mở') && seen.before[7].endsWith('Đang khóa'));
  const names = { 7: 'nhay-dap', 8: 'phong-thu', 9: 'cuu-cau', 10: 'sau-goc', 11: 'lien-hoan', 12: 'chien-thuat' }, stop = { 7: 1, 8: 1, 9: 1, 10: 1, 11: 2, 12: 2 };
  for (let lesson = 7; lesson <= 12; lesson++) {
    await choose(p, lesson); const log = [];
    for (let i = 0; i < 10; i++) {
      await button(p, i ? 'Lượt chính thức tiếp theo' : 'Bắt đầu bài chính thức').click();
      let mid; if (i === 0) { mid = await p.evaluate(stop => window.__play({ stop }), stop[lesson]); await shot(p, `${String(lesson).padStart(2, '0')}-${names[lesson]}.png`); }
      const r = await p.evaluate(wrong => window.__play({ wrong }), lesson === 8 && (i === 2 || i === 5) ? 'far' : lesson === 7 && i === 9 ? 'ground' : null);
      assert.equal(await p.evaluate(() => window.__qa.game.view), 'academy'); log.push({ ...mid && { mid }, hits: r.hits, panel: await status(p) });
    }
    seen['lesson' + lesson] = log;
    if (lesson === 8) {
      seen.faults = await p.locator('.jb-menu:not([hidden]) li').allTextContents(); await shot(p, '13-tong-ket-loi.png');
      const saved = await p.evaluate(() => localStorage.getItem('badminton.profile.default')); seen.fixes = [];
      for (let i = 0; i < seen.faults.length; i++) {
        await button(p, i ? 'Tập lỗi tiếp theo' : 'Tập lại lỗi').click();
        const mid = await p.evaluate(() => window.__play({ stop: 1 })); if (!i) await shot(p, '14-tap-lai-loi.png');
        await p.evaluate(() => window.__play()); seen.fixes.push({ mid, panel: await status(p) });
      }
      seen.faultsAfter = await p.locator('.jb-menu:not([hidden]) li').allTextContents(); await shot(p, '15-sau-khi-sua-loi.png');
      assert.equal(await p.evaluate(() => localStorage.getItem('badminton.profile.default')), saved);
    }
  }
  await shot(p, '16-het-lo-trinh.png');
  await p.reload(); await p.waitForFunction(() => window.__dev?.state().ready); await academy(p);
  seen.afterReload = await lessons(p); seen.saved = await p.evaluate(() => JSON.parse(localStorage.getItem('badminton.profile.default')).academyBest);
  await p.context().close();
} finally {
  await b?.close(); await v.close(); seen.errors = errors;
  await writeFile(out('observed.json'), JSON.stringify(seen, null, 1) + '\n');
}
for (const [k, x] of Object.entries(seen)) console.log(k, Array.isArray(x) && x[0]?.panel ? x.map(a => (a.mid ? a.mid.hint + ' | ' : '') + (a.hits ?? []).join(', ') + ' => ' + a.panel).join('\n   ') : JSON.stringify(x));
