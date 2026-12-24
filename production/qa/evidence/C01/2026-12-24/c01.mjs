// C01-01..05 trên Chrome headless, điện thoại GIẢ LẬP 844×390, ngón tay thật của trình duyệt (CDP), ngắm bằng vuốt.
// Mô phỏng chỉ chạy khi script gọi step(), nên mỗi lần chạm rơi đúng tick đã định. node c01.mjs
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { withGame, phone } from './harness.mjs';
const out = n => fileURLToPath(new URL(n, import.meta.url)), log = {};
const STICK = [1, 150, 260], SWIPE = [2, 480, 150];
async function court(open, options, mode) {
  const p = await open(options);
  if (options.hasTouch) await p.evaluate(mode => window.__game.enter({ kind: 'training', mode }, false), mode);
  else { await p.locator('.jb-dock button', { hasText: 'Tập luyện' }).click(); await p.locator('.jb-home dialog button', { hasText: 'Tập luyện' }).click(); } // bấm thật để trình duyệt cho khóa chuột
  for (let i = 0; i < 40 && await p.evaluate(() => window.__game.view) !== 'play'; i++) {
    const go = p.locator('.jb-character-load button:has-text("Vào sân")'); if (await go.isVisible()) await go.click(); await p.waitForTimeout(250); }
  await p.waitForFunction(() => window.__game.view === 'play');
  await p.evaluate(mode => {
    const g = window.__game, d = window.__dev, real = g.step.bind(g); g.step = () => {}; g.training.setMode(mode);
    g.training.update = () => {}; // máy bắn chỉ bắn khi script gọi
    const build = g.buildIntent.bind(g); window.__seen = {};
    g.buildIntent = dt => { const i = build(dt); for (const k of Object.keys(i)) if (/Pressed|Released|sprint/.test(k) && i[k]) window.__seen[k] = (window.__seen[k] ?? 0) + 1; window.__move = Math.hypot(i.moveX, i.moveY); window.__aim = i.aim.toArray(); return i; };
    window.__sim = n => { for (let k = 0; k < n; k++) real(1 / 120); return window.__look(); };
    window.__look = () => { const k = g.kai; return { x: k.pos.x, y: k.pos.y, z: k.pos.z, vx: k.vel.x, vz: k.vel.z, speed: Math.hypot(k.vel.x, k.vel.z), stamina: k.stamina.value, dive: k.lungeDive.state, swing: g.figure.near.swing.state,
      aim: [g.courtAim.x, g.courtAim.z], sent: window.__aim, bird: g.shuttle.state.pos.toArray(), inPlay: g.shuttle.inPlay, move: window.__move, seen: { ...window.__seen } }; };
    window.__mark = () => { window.__seen = {}; window.__seq = d.events().at(-1)?.seq ?? 0; };
    window.__since = () => d.events(window.__seq).map(e => ({ type: e.type, ...JSON.parse(JSON.stringify(e.data)) }));
    window.__mark();
  }, mode);
  // Trình duyệt gộp các lần kéo tới khung hình kế, nên chờ hai khung rồi mới tính tiếp.
  p.frames = () => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  p.sim = n => p.evaluate(n => window.__sim(n), n); p.mark = () => p.evaluate(() => window.__mark()); p.since = () => p.evaluate(() => window.__since());
  // Nút chỉ hiện sau khung vẽ kế tiếp của view 'play', nên chờ nó hiện rồi mới đo vị trí.
  p.at = async role => { const l = p.locator(`[data-role=${role}]`); await l.waitFor(); const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  // Vuốt từng đoạn ngắn tới khi chấm ngắm về đích, như ngón tay chỉnh dần; đếm số lần chạm.
  p.aimTo = async (x, z, hold = []) => { let strokes = 0;
    for (; strokes < 12; strokes++) { const a = (await p.sim(1)).aim, dx = x - a[0], dz = z - a[1]; if (Math.hypot(dx, dz) < .06) break;
      const [id, sx, sy] = SWIPE, px = Math.max(-120, Math.min(250, dx / .017)), py = Math.max(-70, Math.min(150, dz / .024));
      await p.touch('touchStart', ...hold, SWIPE); await p.touch('touchMove', ...hold, [id, sx + px / 2, sy + py / 2]); await p.touch('touchMove', ...hold, [id, sx + px, sy + py]); await p.touch('touchEnd', [id, sx + px, sy + py]); }
    return { strokes, aim: (await p.sim(1)).aim }; };
  return p;
}
const partial = {};
const cases = {
  async 'C01-01'(open) {
    const p = await court(open, phone, 'free'), r = partial['C01-01'] = {}; const [id, x, y] = STICK;
    await p.touch('touchStart', STICK); await p.touch('touchMove', [id, x, y - 24]); await p.frames(); r.half = await p.sim(60);
    await p.touch('touchMove', [id, x, y - 70]); await p.frames(); r.full = await p.sim(60);
    const back = () => p.evaluate(() => window.__game.kai.pos.set(0, 0, 6)); await back(); // lùi lại để không chạm lưới giữa phép đo
    await p.touch('touchStart', [id, x, y - 70], SWIPE); await p.touch('touchMove', [id, x, y - 70], [2, 560, 170]); await p.frames(); r.aiming = await p.sim(20);
    await p.touch('touchEnd', [2, 560, 170]); await back(); r.oneFinger = await p.sim(120);
    await p.touch('touchEnd', [id, x, y - 70]); r.released = await p.sim(60);
    r.locked = await p.evaluate(() => !!document.pointerLockElement); r.scroll = await p.evaluate(() => scrollX + scrollY);
    assert.ok(r.half.speed > .5 && r.full.speed > r.half.speed * 1.3); assert.ok(!r.released.seen.sprint); assert.notDeepEqual(r.aiming.aim, r.full.aim);
    assert.ok(Math.abs(r.aiming.vx) < .15 && r.aiming.vz < -1 && r.oneFinger.vz < -1 && Math.abs(r.oneFinger.vx) < .15); assert.ok(r.released.speed < .01 && r.released.move === 0); assert.ok(!r.locked && !r.scroll);
    return [p, Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v?.speed === undefined ? v : { speed: v.speed, vx: v.vx, vz: v.vz, aim: v.aim }]))];
  },
  async 'C01-02'(open) {
    const p = await court(open, phone, 'serve'), r = partial['C01-02'] = {};
    for (const box of ['right', 'left']) for (const [name, z] of [['ngan', -2.5], ['dai', -5.6]]) {
      await p.evaluate(b => window.__game.setPracticeServeCourt(b), box); await p.sim(2); await p.waitForSelector('[data-role=serve]:visible');
      const at = await p.evaluate(() => window.__game.getPracticeServeCourt()), target = (at.receiverBox.minX + at.receiverBox.maxX) / 2;
      const a = await p.aimTo(target, z); await p.mark(); await p.sim(1);
      if (name === 'dai' && box === 'right') await p.screenshot({ path: out('ngam-giao-dai.png') });
      const [sx, sy] = await p.at('serve'); await p.touch('touchStart', [3, sx, sy]); await p.sim(4); const early = (await p.since()).length; await p.touch('touchEnd', [3, sx, sy]);
      let ev = []; for (let i = 0; i < 60 && !ev.some(e => e.type === 'shuttleLanded'); i++) { await p.sim(10); ev = await p.since(); }
      const hits = ev.filter(e => e.type === 'shuttleHit'), land = ev.find(e => e.type === 'shuttleLanded');
      const call = await p.evaluate(() => window.__game.getPracticeServeCourt()?.lastCall); r[box + '-' + name] = { swipes: a.strokes, aim: a.aim, box: at.receiverBox, early, shots: hits.map(h => h.shot), land: land?.pos, call };
      await p.sim(240); }
    for (const [k, v] of Object.entries(r)) { assert.equal(v.shots.length, 1, k); assert.equal(v.call, 'in', k); assert.equal(v.shots[0], k.endsWith('ngan') ? 'serveShort' : 'serveLong', k); }
    r.scroll = await p.evaluate(() => scrollX + scrollY); r.locked = await p.evaluate(() => !!document.pointerLockElement); assert.ok(!r.scroll && !r.locked);
    return [p, r];
  },
  async 'C01-03'(open) {
    const p = await court(open, phone, 'smash'), r = partial['C01-03'] = { tries: [] }; const [id, x, y] = STICK, [ax, ay] = await p.at('smash'), [jx, jy] = await p.at('jump');
    const go = [id, x + 40, y], hold = [4, ax, ay];
    for (let jumpAt = 100; jumpAt <= 190; jumpAt += 6) {
      await p.evaluate(() => { const g = window.__game; g.kai.stamina.reset(); g.figure.near.swing.reset(); window.__dev.teleportKai(-.9, 4.2); g.training.feeder.feed('lift', g.kai.pos.clone().set(.35, 0, 4.6)); }); await p.mark();
      await p.touch('touchStart', STICK); await p.touch('touchMove', go); await p.sim(20); await p.touch('touchStart', go, hold); const running = await p.sim(20);
      // Tới điểm đón thì trả cần về giữa nhưng vẫn giữ ngón; nút Đập giữ suốt.
      for (let t = 40; t < jumpAt; t += 5) { const s = await p.sim(5); if (s.x > .2) await p.touch('touchMove', STICK, hold); }
      await p.touch('touchStart', STICK, hold, [5, jx, jy]); await p.sim(2); await p.touch('touchEnd', [5, jx, jy]); let air = await p.sim(14);
      if (jumpAt === 142) await p.screenshot({ path: out('nhay-giu-dap.png') });
      await p.touch('touchEnd', hold); let peak = air.y, s; for (let i = 0; i < 24; i++) { s = await p.sim(5); peak = Math.max(peak, s.y); }
      await p.touch('touchEnd', STICK); s = await p.sim(90); const ev = await p.since(), hits = ev.filter(e => e.type === 'shuttleHit' && e.owner === 'near');
      r.tries.push({ jumpAt, running: running.speed, air: air.y, shots: hits.map(h => h.shot), y: hits[0]?.pos.y, end: { y: s.y, speed: s.speed, swing: s.swing } }); }
    const good = r.tries.filter(t => t.shots.length === 1 && t.shots[0] === 'jumpSmash'); r.good = good.length;
    assert.ok(good.length); assert.ok(r.tries.every(t => t.shots.length <= 1)); assert.ok(good.every(t => t.running > .5 && t.air > 0 && t.end.y === 0 && t.end.speed < .01 && t.end.swing === 'ready'));
    return [p, r];
  },
  async 'C01-04'(open) {
    const p = await court(open, phone, 'free'), r = partial['C01-04'] = {}; const [hx, hy] = await p.at('hit'), [sx, sy] = await p.at('save'), [id, x, y] = STICK;
    await p.aimTo(0, -5.4);
    const drop = (dx, vy) => p.evaluate(([dx, vy]) => { const g = window.__game; g.kai.stamina.reset(); g.figure.near.swing.reset(); window.__dev.teleportKai(0, 3); window.__dev.dropShuttle(dx, 1.7, .4, 0, vy, 5.6); }, [dx, vy]);
    const finish = async () => { let s, ev; for (let i = 0; i < 50; i++) { s = await p.sim(10); ev = await p.since(); } return { hits: ev.filter(e => e.type === 'shuttleHit' && e.owner === 'near').map(h => ({ shot: h.shot, y: h.pos.y })), land: ev.find(e => e.type === 'shuttleLanded')?.pos, s }; };
    r.low = []; for (const wait of [10, 20, 30, 40, 50]) { await drop(.45, -.5); await p.mark(); await p.sim(wait); await p.touch('touchStart', [3, hx, hy]); await p.sim(3); await p.touch('touchEnd', [3, hx, hy]); const f = await finish(); r.low.push({ wait, hits: f.hits, land: f.land }); }
    // Mỗi lượt vào sân với thể lực đầy 100.
    r.save = []; for (const wait of [10, 20, 30, 40, 50]) { await drop(2.1, -.5); await p.mark(); await p.sim(wait); await p.touch('touchStart', STICK); await p.touch('touchMove', [id, x + 60, y]); await p.touch('touchStart', [id, x + 60, y], [3, sx, sy]); await p.sim(5);
      await p.touch('touchEnd', [3, sx, sy]); const during = await p.sim(10); if (wait === 30) await p.screenshot({ path: out('cuu-cau.png') }); const dives = during.dive; const f = await finish(); await p.touch('touchEnd', [id, x + 60, y]); await p.sim(40);
      await p.touch('touchStart', STICK); await p.touch('touchMove', [id, x - 60, y]); const back = await p.sim(40); await p.touch('touchEnd', [id, x - 60, y]); await p.sim(60);
      r.save.push({ wait, dives, spent: 100 - during.stamina, pressed: during.seen.lungePressed, hits: f.hits, land: f.land, after: f.s.dive, moves: back.vx }); }
    const low = r.low.filter(t => t.hits.length), save = r.save.filter(t => t.hits.length);
    assert.ok(low.length && low.every(t => t.hits.length === 1 && !/smash/i.test(t.hits[0].shot) && t.land?.z < 0));
    const under = low.filter(t => t.hits[0].y < .9); assert.ok(under.length && under.every(t => t.hits[0].shot === 'lift')); // chạm khi cầu còn cao thì ra tạt hoặc phông, đúng luật chọn cú
    assert.ok(save.length && save.every(t => t.hits.length === 1 && t.land?.z < 0 && t.pressed === 1 && t.spent > 0 && Math.abs(t.spent - save[0].spent) < 1e-6 && t.moves < -.5));
    return [p, r];
  },
  async 'C01-05'(open) {
    const touch = await court(open, phone, 'free'), pc = await court(open, { viewport: { width: 1280, height: 720 } }, 'free'), r = partial['C01-05'] = {};
    const { aim } = await touch.aimTo(0, -1.5); const [hx, hy] = await touch.at('hit');
    await pc.evaluate(([x, z]) => window.__dev.aimAt(x, z), aim);
    for (const [name, p] of [['touch', touch], ['pc', pc]]) {
      await p.evaluate(() => { const g = window.__game; g.kai.stamina.reset(); g.figure.near.swing.reset(); window.__dev.teleportKai(0, 3.2); window.__dev.dropShuttle(.35, 3.4, 1.2, 0, 1.5, 3); }); await p.mark(); await p.sim(20);
      if (p === touch) await p.touch('touchStart', [3, hx, hy]); else await p.mouse.down(); await p.sim(3);
      if (p === touch) await p.touch('touchEnd', [3, hx, hy]); else await p.mouse.up();
      let hit, tick = 23; for (; tick < 160 && !hit; tick++) { await p.sim(1); hit = (await p.since()).find(e => e.type === 'shuttleHit' && e.owner === 'near'); }
      const s = await p.sim(0), vel = await p.evaluate(() => window.__game.shuttle.state.vel.toArray()); await p.sim(400); const ev = await p.since();
      r[name] = { aim: s.sent, tick, shot: hit?.shot, grade: hit?.grade, vel, land: ev.find(e => e.type === 'shuttleLanded')?.pos, hits: ev.filter(e => e.type === 'shuttleHit').length, seen: s.seen }; }
    assert.equal(r.touch.shot, 'drop'); assert.equal(r.pc.shot, 'drop'); assert.equal(r.touch.tick, r.pc.tick); assert.deepEqual(r.touch.aim, r.pc.aim); assert.deepEqual(r.touch.vel, r.pc.vel); assert.deepEqual(r.touch.land, r.pc.land); assert.equal(r.touch.hits, 1); assert.deepEqual(r.touch.seen, r.pc.seen);
    assert.deepEqual(pc.errors, []); return [touch, r];
  },
};
const only = process.argv.slice(2);
// Lần lượt từng ca và đóng trang sau mỗi ca: chạy cùng lúc làm máy quá tải, thao tác chạm tới trễ.
await withGame(async open => { for (const [k, run] of Object.entries(cases).filter(([k]) => !only.length || only.includes(k))) { const pages = [];
  try { const [p, r] = await run(async options => { const p = await open(options); pages.push(p); return p; }); assert.deepEqual(p.errors, []); log[k] = { pass: true, ...r }; } catch (e) { log[k] = { pass: false, error: e.stack.slice(0, 300), ...partial[k] }; process.exitCode = 1; }
  for (const p of pages) await p.context().close(); } });
if (!only.length) await writeFile(out('c01.json'), JSON.stringify(log, null, 1));
console.log(JSON.stringify(log, (k, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v).slice(0, 9000));
