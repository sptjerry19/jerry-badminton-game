// C03-02 trong trình duyệt, điện thoại GIẢ LẬP, dpr 3: ba mức đồ họa, 30/60 FPS và bảng số đo. node graphics.mjs
// Thời gian khung hình ở đây là của GPU máy tính, không phải số liệu điện thoại. Đo ba sân × ba mức; lần vẽ và tam giác không phụ thuộc máy.
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { withGame, phone } from '../../C02/2026-12-24/harness.mjs';
const out = n => fileURLToPath(new URL(n, import.meta.url)), log = { presets: {}, replay: {} };
await withGame(async (open, browser) => {
  const size = { ...phone, deviceScaleFactor: 3 };
  const p = await open(size);
  const press = t => p.tapOn(`.jb-menu:not([hidden]) button:has-text("${t}")`), view = v => p.waitForFunction(v => window.__game.view === v, v);
  await p.tapOn('.jb-settings-link'); await view('settings'); await press('Hình ảnh'); await press('Thấp');
  await p.evaluate(() => document.querySelector('[data-key=showPerf]').click()); await p.screenshot({ path: out('cai-dat-hinh-anh.png') });
  // Đứng yên trong bài Tự do trên sân có khán giả, cùng góc nhìn.
  await p.evaluate(() => window.__game.enter({ kind: 'training', mode: 'free' }, false)); await view('play');
  for (const court of ['jerry-outdoor', 'training-center', 'professional-arena']) { await p.evaluate(c => window.__game.enter({ kind: 'training', mode: 'free' }, false, c), court); await view('play'); log.presets[court] = {};
  for (const [preset, label] of [['low', 'Thấp'], ['medium', 'Vừa'], ['high', 'Cao']]) {
    await p.evaluate(() => window.__game.openSettings()); await view('settings'); await press('Hình ảnh'); await press(label);
    await p.evaluate(() => window.__game.show('play')); await p.waitForTimeout(2500);
    log.presets[court][preset] = await p.evaluate(() => { const g = window.__game, i = g.renderer.info.render, c = g.renderer.domElement; let sun, crowd;
      g.courtScene.root.traverse(o => { if (o.isDirectionalLight) sun = o.castShadow; if (o.name === 'Spectators') crowd = o.visible; });
      return { screenDpr: devicePixelRatio, pixelRatio: g.renderer.getPixelRatio(), canvas: [c.width, c.height], calls: i.calls, triangles: i.triangles, shadows: sun, spectators: crowd, panel: document.querySelector('.jb-perf').textContent }; });
    const s = p; await s.screenshot({ path: out(`${court}-${preset}.png`), scale: 'css' });
  } }
  // Cùng một trận bot-bot, chạy qua đúng GameLoop và render của game với bước khung 1/60 và 1/30 giây.
  for (const doubles of [false, true]) { const runs = [];
    for (const fps of [60, 30]) {
      const q = await open({ ...phone, viewport: { width: 320, height: 160 } });
      runs.push(await q.evaluate(async ([fps, doubles]) => { const g = window.__game; g.loop.stop(); g.renderer.render = () => {}; let hits = 0; g.events.on('shuttleHit', () => hits++);
        g.autopilot = true; g.enter({ kind: 'match', difficulty: 'normal', points: 11, doubles }, false); for (let n = 0; g.view !== 'play' && n < 300; n++) await new Promise(r => setTimeout(r, 100)); if (g.view !== 'play') throw new Error('chưa vào trận: ' + g.view);
        let sim = 0; const step = g.step.bind(g); g.step = dt => { if (sim < 14400) { sim++; step(dt); } };
        while (sim < 14400 && g.view === 'play') { g.loop.advance(1 / fps); g.render(g.loop.alpha, 1 / fps); }
        return { score: { ...g.flow.rules.score }, simulated: +g.time.toFixed(4), hits, view: g.view, shuttle: g.shuttle.state.pos.toArray() }; }, [fps, doubles]));
      assert.deepEqual(q.errors, []); await q.context().close();
    }
    log.replay[doubles ? 'doi' : 'don'] = { fps60: runs[0], fps30: runs[1], same: JSON.stringify(runs[0]) === JSON.stringify(runs[1]) };
  }
  log.errors = p.errors; log.browser = browser;
}).catch(e => { console.error(e); process.exitCode = 1; });
await writeFile(out('graphics.json'), JSON.stringify(log, null, 1)); console.log(JSON.stringify(log, null, 1));
