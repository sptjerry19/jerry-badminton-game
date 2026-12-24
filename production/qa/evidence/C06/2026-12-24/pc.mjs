// PC 1366x768. Bài 7: phím W/A/S/D, Space và E thật, bấm ngay khi cầu bắt đầu rơi như gợi ý. Bài 12: vùng cuối sân nhìn từ xa trên từng sân.
import { writeFile } from 'node:fs/promises';
import { withGame, desktop, guest, outFor } from '../../C04/2026-12-24/harness.mjs';
import { begin, prepare } from '../../C04/2026-12-24/touchPlayer.mjs';
const out = outFor(import.meta.url), stars = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, 1])), courts = ['jerry-outdoor', 'training-center', 'professional-arena'];
await withGame(async open => {
  const p = await open(desktop, guest(stars)), seen = { bai7: [] }; await p.academy(); await prepare(p); await p.choose(7);
  const tick = n => p.evaluate(n => { const g = window.__qa.game; for (let i = 0; i < n && g.view === 'play'; i++) window.__dev.runSimulation(1 / 120); if (g.view === 'play') g.render(1, 1 / 60);
    const s = g.shuttle, k = g.lessons.step?.stand; return { view: g.view, text: g.lessons.status.textContent, y: s.state.pos.y, vy: s.state.vel.y, inPlay: s.inPlay, dx: k ? k.x - g.kai.pos.x : 0, dz: k ? k.z - g.kai.pos.z : 0, hits: g.events.recent.filter(e => e.seq > window.__from && e.type === 'shuttleHit').map(e => `${e.data.shot} ${Math.round(e.data.speed * 3.6)}km/h`) }; }, n);
  for (let i = 0; i < 4; i++) { await p.press1('Thử / thử lại'); await p.view('play'); await begin(p); let s, done = false; const keys = new Set(), hold = async (k, on) => { if (on !== keys.has(k)) { on ? keys.add(k) : keys.delete(k); await p.keyboard[on ? 'down' : 'up'](k); } };
      const start = await tick(1);
      for (let n = 0; n < 1200; n++) { s = await tick(1); if (s.view !== 'play') break;
        await hold('KeyD', s.dx > .08); await hold('KeyA', s.dx < -.08); await hold('KeyS', s.dz > .08); await hold('KeyW', s.dz < -.08);
        if (!done && s.inPlay && s.vy < 0) { done = true; await p.keyboard.down('Space'); await p.keyboard.down('KeyE'); await tick(2); await p.keyboard.up('Space'); await p.keyboard.up('KeyE'); } }
      for (const k of [...keys]) await hold(k, false);
      seen.bai7.push({ hint: start.text, hits: s.hits, panel: (await p.panel()).split(' · Chính')[0] }); }
  await p.choose(12); await p.press1('Thử / thử lại'); await p.view('play');
  for (const court of courts) { await p.evaluate(court => { const g = window.__qa.game; g.loop.stop(); g.courtScene.switchTo(court); g.lessons.answered = true; g.kai.pos.set(.8, 0, 5); g.courtAim.set(-1.2, 0, -5.7); g.aimPoint.copy(g.courtAim); g.updateCameraAim();
    g.lessons.markStep(g.lessons.step); g.lessons.say(g.lessons.step.finish.pc); for (let i = 0; i < 40; i++) g.render(1, 1 / 60); }, court); await p.waitForTimeout(1500); await p.evaluate(() => window.__qa.game.render(1, 1 / 60)); await p.screenshot({ path: out(`vung-cuoi-san-${court}.png`) }); }
  seen.errors = p.errors; await writeFile(out('pc.json'), JSON.stringify(seen, null, 1) + '\n'); console.log(JSON.stringify(seen, null, 1));
});
