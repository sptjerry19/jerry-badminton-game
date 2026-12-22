// Chơi thật bài 1–6 qua menu Học viện trong Chrome không giao diện. Chạy từ gốc repo, cần PLAYWRIGHT_CORE.
// Vòng lặp khung hình được dừng, thời gian chạy bằng __dev.runSimulation; phím là sự kiện bàn phím,
// nút chuột và điểm ngắm đi qua __dev.press / __dev.aimAt. Không ghi điểm, không ghi kết quả chấm.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { withGame } from '../../A06/2026-12-22/harness.mjs';
const out = name => new URL(name, import.meta.url).pathname, seen = {};
const button = (p, name) => p.getByRole('button', { name, exact: true }).locator('visible=true');
const status = p => p.locator('.jb-menu:not([hidden]) p[role=status]').first().textContent();
const shot = async (p, name) => {
  await p.evaluate(() => { const g = window.__qa.game; if (g.view === 'play') for (let i = 0; i < 12; i++) g.render(1, 1 / 60); });
  await p.screenshot({ path: out(name) });
};
const ready = p => p.evaluate(() => { const g = window.__qa.game; g.loop.stop(); g.runtime.forceRun = true;
  const held = new Set(), key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
  const hold = (code, on) => { if (on !== held.has(code)) { on ? held.add(code) : held.delete(code); key(on ? 'keydown' : 'keyup', code); } };
  const run = () => window.__dev.runSimulation(1 / 120);
  const walk = (x, z) => { const k = g.kai.pos; hold('KeyD', x - k.x > .06); hold('KeyA', k.x - x > .06); hold('KeyS', z - k.z > .06); hold('KeyW', k.z - z > .06);
    return Math.hypot(x - k.x, z - k.z) < .15; };
  const free = () => { for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) hold(k, false); };
  // Làm theo gợi ý của lượt hiện tại cho tới khi cầu vừa chạm vợt.
  window.__strike = wrong => {
    const s = g.lessons.step, from = g.events.lastSeq; let phase = -1, hit = null;
    window.__dev.aimAt(s.aim.x, s.aim.z);
    for (let t = 0; t < 2400 && g.view === 'play' && !hit; t++) {
      const there = s.service || walk(s.stand.x, s.stand.z);
      if (phase < 0 && (s.service ? t > 60 : there && g.shuttle.inPlay && g.shuttle.state.vel.y < 0)) phase = 0;
      if (phase >= 0) {
        if (phase === 0) { if (wrong) key('keydown', 'Space'); if (s.stroke.button === 'smash') key('keydown', 'KeyE'); else window.__dev.press(s.stroke.button, s.service ? 0 : .15); }
        if (phase === 1) { key('keyup', 'KeyE'); key('keyup', 'Space'); }
        if (s.stroke.back) hold('KeyS', phase < 24);
        phase++;
      }
      run(); hit = g.events.recent.find(e => e.seq > from && e.type === 'shuttleHit' && e.data.owner === 'near');
    }
    free();
    return { hint: g.lessons.status.textContent, technique: s.technique, shot: hit?.data.shot ?? null, errorMs: hit && Math.round(hit.data.errorMs), contactY: hit && +hit.data.pos.y.toFixed(2) };
  };
  window.__fly = seconds => { for (let t = 0; t < seconds * 120 && g.view === 'play'; t++) run(); return g.view; };
  window.__move = () => { for (let i = 0; i < 10; i++) { const n = i % 2 ? -1 : 1; window.__dev.aimAt(-n * 1.3, -4.15);
    for (let t = 0; t < 420; t++) { walk(n * .8, 3); run(); } } free(); return g.lessons.status.textContent; };
});
const landed = p => p.evaluate(() => { const e = window.__qa.game.events.recent.filter(e => e.type === 'shuttleLanded').at(-1); return [e.data.pos.x, e.data.pos.z].map(v => +v.toFixed(2)); });
const lessons = p => p.locator('.jb-menu:not([hidden]) select option').allTextContents();
const academy = async p => { await button(p, 'Học viện').first().click(); await button(p, 'Bài học và thử thách').click(); };
const choose = (p, n) => p.locator('.jb-menu:not([hidden]) select').selectOption(String(n));

await withGame(async (open, browser) => {
  const p = await open({ width: 1366, height: 768 });
  await ready(p); await academy(p);
  seen.newProfile = await lessons(p);
  assert.ok(seen.newProfile.slice(1).every(t => t.endsWith('Đang khóa')));
  await choose(p, 2); assert.ok(await button(p, 'Bắt đầu bài chính thức').isDisabled()); seen.locked = await status(p);
  await shot(p, '00-hoc-vien-ho-so-moi.png');
  await choose(p, 1); await button(p, 'Bắt đầu bài chính thức').click();
  seen.lesson1 = await p.evaluate(() => window.__move());
  await shot(p, '01-di-chuyen-va-ngam.png');
  await p.keyboard.press('Escape'); await button(p, 'Về menu').click();
  await academy(p); seen.after1 = await lessons(p);

  const names = { 2: '02-giao-ngan-va-dai', 3: '03-phong-va-nang', 4: '04-bo-nho-va-gai-luoi', 5: '05-tat-va-phan-tat', 6: '06-dap-dung' };
  for (let lesson = 2; lesson <= 6; lesson++) {
    await choose(p, lesson); const attempts = [];
    for (let i = 0; i < 10; i++) {
      await button(p, i ? 'Lượt chính thức tiếp theo' : 'Bắt đầu bài chính thức').click();
      const a = await p.evaluate(() => window.__strike());
      if (i === 0) { await p.evaluate(() => window.__fly(.15)); await shot(p, names[lesson] + '.png'); }
      assert.equal(await p.evaluate(() => window.__fly(8)), 'academy');
      attempts.push({ ...a, landed: await landed(p), panel: await status(p) });
    }
    seen['lesson' + lesson] = attempts;
    if (lesson === 4) { // C05-01: bài 3 đang bay thì đổi sang bài 4.
      await choose(p, 3); await button(p, 'Bắt đầu bài chính thức').click();
      const cut = await p.evaluate(() => window.__strike()); await p.evaluate(() => window.__fly(.3));
      const flying = await p.evaluate(() => window.__qa.game.shuttle.inPlay);
      await p.keyboard.press('Escape'); await choose(p, 4);
      await button(p, 'Bắt đầu bài chính thức').click();
      await p.evaluate(() => window.__strike()); await p.evaluate(() => window.__fly(8));
      const four = await status(p); await choose(p, 3);
      seen.switchLesson = { cut, flying, four, three: await status(p) };
      assert.ok(flying && four.includes('Chính thức: 1/10') && seen.switchLesson.three.includes('Chính thức: 0/10'));
    }
  }
  await choose(p, 6); await button(p, 'Thử / thử lại').click();
  seen.jumpSmash = { ...await p.evaluate(() => window.__strike(true)) }; await p.evaluate(() => window.__fly(8));
  seen.jumpSmash.panel = await status(p); await shot(p, '07-nhay-dap-bi-bao-sai.png');
  await choose(p, 3); await button(p, 'Xem mẫu đường cầu').click();
  seen.sample = await p.evaluate(() => { const g = window.__qa.game, from = g.events.lastSeq; window.__fly(9); return g.events.recent.filter(e => e.seq > from).map(e => e.type + ':' + (e.data.shot ?? '')); });
  seen.samplePanel = await status(p);
  await p.reload(); await p.waitForFunction(() => window.__dev?.state().ready); await academy(p);
  seen.afterReload = await lessons(p);

  // Giả lập giao diện cảm ứng: ép (pointer: coarse), con trỏ chuột đóng vai ngón tay. Không phải điện thoại thật.
  const t = await open({ width: 844, height: 390 }, () => { const real = window.matchMedia.bind(window);
    window.matchMedia = q => q === '(pointer: coarse)' ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : real(q); });
  await ready(t); await academy(t); await choose(t, 3); await button(t, 'Thử / thử lại').click();
  await t.evaluate(() => { window.__dev.teleportKai(.8, 4); const g = window.__qa.game; while (!(g.shuttle.inPlay && g.shuttle.state.vel.y < 0)) window.__dev.runSimulation(1 / 120); g.render(1, 1 / 60); });
  const box = await t.locator('.jb-pad [data-role=hit]').boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
  await t.mouse.move(x, y); await t.mouse.down(); await t.evaluate(() => window.__fly(.05)); await t.mouse.move(x, y - 45); await t.evaluate(() => window.__fly(.1)); await shot(t, '08-goi-y-cam-ung-gia-lap.png');
  await t.mouse.up(); const hint = await t.evaluate(() => window.__qa.game.lessons.status.textContent); await t.evaluate(() => window.__fly(8));
  seen.touch = { hint, panel: await status(t) };
  seen.errors = [...p.errors, ...t.errors]; seen.browser = browser;
}).finally(() => writeFile(out('observed.json'), JSON.stringify(seen, null, 1) + '\n'));
for (const [k, v] of Object.entries(seen)) console.log(k, Array.isArray(v) && v[0]?.panel ? v.map(a => `${a.technique}/${a.shot} ${a.landed} ${a.panel}`).join('\n   ') : JSON.stringify(v));
