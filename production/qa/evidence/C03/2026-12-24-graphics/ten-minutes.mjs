// C03-02 bước 2: đo khung hình bot đấu bot liên tục theo thời gian thật, rồi phát lại đúng trận đó ở 60 và 30 FPS.
// node ten-minutes.mjs [phút=10] [low|medium|high=high] [sân=jerry-outdoor]. OUT: thư mục ghi kết quả, mặc định cạnh script.
// jerry-outdoor mức Cao là sân nặng nhất theo số tam giác trong graphics.json. Chạy trên máy rảnh, điện thoại GIẢ LẬP dpr 3.
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { withGame, phone } from '../../C02/2026-12-24/harness.mjs';
const [minutes = '10', preset = 'high', court = 'jerry-outdoor'] = process.argv.slice(2), label = { low: 'Thấp', medium: 'Vừa', high: 'Cao' }[preset];
assert.ok(+minutes > 0 && label && ['jerry-outdoor', 'training-center', 'professional-arena'].includes(court), 'tham số: [phút] [low|medium|high] [sân]');
const dir = process.env.OUT ?? fileURLToPath(new URL('.', import.meta.url)); await mkdir(dir, { recursive: true });

// Vào trận bot-bot. Hết trận thì vào ngay trận mới trong cùng bước mô phỏng, nên lượt nào cũng nối trận ở đúng một bước.
const start = async (p, court, limit) => {
  await p.evaluate(([court, limit]) => { const g = window.__game, mode = { kind: 'match', difficulty: 'normal', points: 21 }, q = window.__run = { steps: 0, hits: 0, finished: [] };
    g.events.on('shuttleHit', () => q.hits++); g.autopilot = true;
    const step = g.step.bind(g); g.step = dt => { if (g.view !== 'play' || q.steps >= limit) return; q.steps++; step(dt);
      if (g.view === 'result') { q.finished.push({ ...g.flow.rules.score }); g.enter(mode, false, court); } };
    q.read = () => ({ steps: q.steps, simulated: +g.time.toFixed(4), hits: q.hits, finished: q.finished, score: { ...g.flow.rules.score }, shuttle: g.shuttle.state.pos.toArray() });
    g.enter(mode, false, court); }, [court, limit]);
  await p.waitForFunction(() => window.__game.view === 'play', null, { timeout: 60000 });
};
const report = list => { const s = [...list].sort((a, b) => a - b), at = q => +s[Math.ceil(q * s.length) - 1].toFixed(2), under = ms => +(s.filter(x => x < ms).length / s.length).toFixed(4);
  return { frames: s.length, p50: at(.5), p95: at(.95), p99: at(.99), max: at(1), under17: under(17), under17_5: under(17.5), under34: under(34) }; };
assert.deepEqual(report([10, 17, 17.2, 40]), { frames: 4, p50: 17, p95: 40, p99: 40, max: 40, under17: .25, under17_5: .75, under34: .75 });

const log = { minutes: +minutes, preset, court };
await withGame(async (open, browser) => {
  log.browser = browser;
  const p = await open({ ...phone, deviceScaleFactor: 3 }), view = v => p.waitForFunction(v => window.__game.view === v, v), press = t => p.tapOn(`.jb-menu:not([hidden]) button:has-text("${t}")`);
  await p.tapOn('.jb-settings-link'); await view('settings'); await press('Hình ảnh'); await press(label); await press('60 FPS');
  await start(p, court, Infinity);
  const live = await p.evaluate(async ms => { const g = window.__game, gl = g.renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info'), raf = [], drawn = []; let lost = 0;
    g.renderer.domElement.addEventListener('webglcontextlost', () => lost++);
    await new Promise(r => setTimeout(r, 1000)); // bỏ giây đầu như bảng số đo của game
    const render = g.render; g.render = (alpha, dt) => { drawn.push(dt * 1000); render.call(g, alpha, dt); };
    await new Promise(done => { let first, last; const tick = now => { if (last === undefined) first = now; else raf.push(now - last); last = now; if (now - first < ms) requestAnimationFrame(tick); else done(); }; requestAnimationFrame(tick); });
    const c = g.renderer.domElement, i = g.renderer.info.render;
    return { raf, drawn, contextLosses: lost, view: g.view, scene: { pixelRatio: g.renderer.getPixelRatio(), canvas: [c.width, c.height], calls: i.calls, triangles: i.triangles, court: g.courtScene.id },
      renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), run: window.__run.read() }; }, minutes * 60000);
  Object.assign(log, { renderer: live.renderer, softwareRendering: /swiftshader|llvmpipe|softpipe|software|basic render/i.test(live.renderer), scene: live.scene, raf: report(live.raf), drawn: report(live.drawn), contextLosses: live.contextLosses, errors: p.errors });
  // Quy tắc của ca: từ 95% khung dưới 17 ms, tính trên khung game thật sự vẽ (dt mà bảng số đo của game nhận).
  log.target60 = log.drawn.under17 >= .95;
  log.note = 'raf: khoảng cách giữa hai requestAnimationFrame; drawn: giữa hai khung game vẽ. Màn 60 Hz có nhịp 16,67 ms, chỉ cách mốc 17 ms 0,33 ms, nên dao động dấu thời gian cũng đẩy khung đúng nhịp qua mốc. under17 thấp mà under17_5 cao là dao động quanh nhịp 60 Hz; cả hai cùng thấp là khung bị trễ hoặc bỏ. target60 chỉ dùng under17, under17_5 chỉ để đọc.';
  assert.equal(live.view, 'play', 'trận bị dừng giữa phép đo'); await p.context().close();

  // Phát lại từ cùng hạt giống, đúng số bước của lượt thời gian thật, qua GameLoop và render của game; không vẽ WebGL.
  const replay = async fps => { const q = await open({ ...phone, viewport: { width: 320, height: 160 } });
    await q.evaluate(() => { const g = window.__game; g.loop.stop(); g.renderer.render = () => {}; }); await start(q, court, live.run.steps);
    const r = await q.evaluate(([fps, steps]) => { const g = window.__game; while (window.__run.steps < steps && g.view === 'play') { g.loop.advance(1 / fps); g.render(g.loop.alpha, 1 / fps); } return window.__run.read(); }, [fps, live.run.steps]);
    log.errors.push(...q.errors); await q.context().close(); assert.equal(r.steps, live.run.steps, `lượt ${fps} FPS dừng sớm`); return r; };
  const fps60 = await replay(60), fps30 = await replay(30), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  log.replay = { live: live.run, fps60, fps30, same: same(fps60, fps30), sameAsLive: same(live.run, fps60) };
}).catch(e => { console.error(e); log.failed = e.message; });
await writeFile(path.join(dir, 'ten-minutes.json'), JSON.stringify(log, null, 1) + '\n'); console.log(JSON.stringify(log, null, 1));
// Không đạt 60 FPS là kết quả đo, không phải lỗi script; mã thoát khác 0 khi phép đo hỏng hoặc hai lượt phát lại khác nhau.
process.exitCode = log.failed || log.errors.length || log.contextLosses || !log.replay.same ? 1 : 0;
