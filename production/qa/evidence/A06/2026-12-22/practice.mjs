// A06-02 và A06-04 trên mã hiện tại.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { withGame, out } from './harness.mjs';
await withGame(async (open, browser) => {
  const p = await open({ width: 1366, height: 768 });
  await p.evaluate(() => { const f = window.__qa.Feeder.prototype, o = f.feed; window.feeds = []; f.feed = function (...a) { window.feeds.push(a[0]); return o.apply(this, a); }; });
  await p.getByRole('button', { name: 'Học viện' }).click();
  await p.getByRole('button', { name: 'Tập luyện', exact: true }).click();
  await p.waitForFunction(() => window.__dev.state().view === 'play');
  const drills = await p.evaluate(() => {
    const d = window.__dev, g = window.__qa.game; d.forceRun(true); const r = [];
    const k = code => window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })), n = () => window.feeds.length;
    for (const digit of [1, 2, 3]) { k('Digit' + digit); const i = n(); d.runSimulation(2.9); const before = n() - i; d.runSimulation(.1); const due = n() - i; k('KeyT');
      r.push({ mode: g.training.mode, before, due, afterT: n() - i, feeds: window.feeds.slice(i) }); }
    for (const digit of [4, 5]) { k('Digit' + digit); const i = n(); d.runSimulation(4); const auto = n() - i; k('KeyT'); r.push({ mode: g.training.mode, auto, manual: n() - i }); }
    k('Digit1'); g.training.stats.miss(); k('KeyB'); k('KeyR'); const cleared = g.training.stats.snapshot(); const i = n(); d.runSimulation(4); const off = n() - i;
    k('KeyB'); d.runSimulation(3); const one = n() - i; d.runSimulation(3); r.push({ cleared, off, one, two: n() - i }); return r;
  });
  const [s, f, t, sv, fr, last] = drills;
  assert.deepEqual([s, f, t].map(x => [x.mode, x.before, x.due, x.afterT]), [['smash', 0, 1, 2], ['defense', 0, 1, 2], ['net', 0, 1, 2]]);
  assert.ok(s.feeds.every(x => x === 'lift') && f.feeds.every(x => x === 'smash' || x === 'drive') && t.feeds.every(x => x === 'short'));
  assert.deepEqual([sv, fr], [{ mode: 'serve', auto: 0, manual: 0 }, { mode: 'free', auto: 0, manual: 1 }]);
  assert.deepEqual([last.off, last.one, last.two], [0, 1, 2]); assert.ok(Object.values(last.cleared).every(x => x === 0));
  const stats = await p.evaluate(() => {
    const { game: g, THREE } = window.__qa, m = g.training, hud = () => { window.__dev.runSimulation(1 / 120); return m.stats.snapshot(); };
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit5' })); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' }));
    const pos = new THREE.Vector3(-1.8, 0, -5.85);
    const seq = () => { for (const [owner, speed] of [['near', 40], ['far', 55]]) g.events.emit('shuttleHit', { owner, pos, shot: 'jumpSmash', speed, grade: 'perfect', errorMs: -20 });
      g.events.emit('swingMissed', { owner: 'near' }); g.events.emit('shuttleLanded', { pos, lastHitter: 'near' }); g.events.flush(); };
    seq(); const first = hud(); m.active = false; seq(); const inactive = hud(); m.active = true;
    window.__qaFirst = first; return { first, inactive };
  });
  await p.waitForFunction(() => document.querySelector('.jb-score').textContent.includes('144 km/h'));
  const hud = await p.locator('.jb-score').textContent();
  await p.keyboard.press('r');
  const reset = await p.evaluate(() => ({ now: window.__qa.game.training.stats.snapshot(), kept: window.__qaFirst }));
  const want = { hits: 1, misses: 1, fastestSmashKmh: 144, avgTimingMs: 20, targetHits: 1 };
  assert.deepEqual(stats.first, want); assert.deepEqual(stats.inactive, want); assert.deepEqual(reset.kept, want);
  assert.ok(Object.values(reset.now).every(x => x === 0)); assert.deepEqual(p.errors, []);
  await writeFile(out('practice.json'), JSON.stringify({ browser, node: process.version, drills, stats, hud, reset }, null, 1) + '\n');
  console.log('practice OK', hud);
});
