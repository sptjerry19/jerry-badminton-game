// E05-04, phần máy khách. Chạy từ gốc repo; PLAYWRIGHT_CORE, CHROME_ARGS và PORT như README. Một trang Chrome, không cần máy chủ trận.
// GIAY: số giây đo mỗi thể thức (mặc định 60, thay cho 10 phút của ca). Bốn nhân vật đều do máy chơi.
import { writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
process.env.CHROME_ARGS = (process.env.CHROME_ARGS ?? '--use-angle=d3d11 --enable-gpu') + ' --js-flags=--expose-gc --enable-precise-memory-info';
const { withGame, desktop } = await import(pathToFileURL(path.join(import.meta.dirname, '../../G01/2026-12-24/harness.mjs')).href);
const out = name => path.join(import.meta.dirname, name), seconds = Number(process.env.GIAY || 60), COURT = 'professional-arena';
const load = () => os.loadavg().map(n => +n.toFixed(2)), busy = [];
const report = { máy: os.cpus()[0].model, 'nhân': os.cpus().length, 'giây mỗi thể thức': seconds, 'cỡ màn hình': '1280×720', 'đồ họa': 'thấp', sân: COURT };
await withGame(async (open, version) => {
  const p = await open(desktop); p.setDefaultTimeout(60000);
  report.chrome = version;
  report.gpu = await p.evaluate(() => { const gl = window.__game.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'không rõ'; });
  await p.evaluate(() => { const g = window.__game; g.runtime.forceRun = true; g.autopilot = true; g.__config.graphics.preset = 'low'; g.applyGraphics(); });
  const enter = (doubles, picks) => p.evaluate(async ([doubles, court, picks]) => {
    const g = window.__game;
    g.enter({ kind: 'match', difficulty: 'normal', points: 21, doubles }, false, court, picks ?? undefined);
    for (let n = 0; g.view !== 'play'; n++) { if (n > 600) throw new Error('chưa vào trận: ' + g.view); await new Promise(r => setTimeout(r, 100)); }
  }, [doubles, COURT, picks]);
  /** Nhân vật trong cảnh, bộ nhớ sau khi dọn rác, tài nguyên GPU. */
  const kept = () => p.evaluate(async () => {
    const g = window.__game, figures = g.scene.children.filter(o => o.userData.characterId); for (let n = 0; n < 3; n++) { gc(); await new Promise(r => setTimeout(r, 60)); }
    return { 'nhân vật trong cảnh': figures.length, 'nhân vật hiện': figures.filter(f => f.visible).length, 'bộ nhớ JS MB': Math.round(performance.memory.usedJSHeapSize / 104857.6) / 10,
      'hình khối': g.renderer.info.memory.geometries, 'họa tiết': g.renderer.info.memory.textures };
  });
  for (const [name, doubles] of [['đơn', false], ['đôi', true]]) {
    await enter(doubles); await p.waitForTimeout(3000);
    const before = load();
    await p.evaluate(() => { const g = window.__game; g.perf.meter.reset(); const { render } = g.renderer.info, seen = window.__seen = { calls: [], triangles: [], timer: 0, step: [], render: [] };
      for (const part of ['step', 'render']) { const own = g[part].bind(g); g[part] = (...a) => { const t = performance.now(); own(...a); seen[part].push(performance.now() - t); }; }
      seen.timer = setInterval(() => { seen.calls.push(render.calls); seen.triangles.push(render.triangles); }, 250); });
    await p.waitForTimeout(seconds * 1000 + 1000);
    const r = await p.evaluate(() => { const g = window.__game, { calls, triangles, timer, step, render } = window.__seen; clearInterval(timer); delete g.step; delete g.render; const p95 = l => +l.sort((a, b) => a - b)[Math.floor(l.length * .95)].toFixed(2); const mean = l => Math.round(l.reduce((a, b) => a + b, 0) / l.length), f = g.perf.meter.report();
      return { khung: f.frames, 'p95 ms': f.p95, 'dưới 34 ms %': +(f.under34 * 100).toFixed(2), 'dưới 17 ms %': +(f.under17 * 100).toFixed(2), 'một bước mô phỏng, p95 ms': p95(step), 'JS của một khung vẽ, p95 ms': p95(render), 'lần vẽ (trung bình, nhiều nhất)': [mean(calls), Math.max(...calls)], 'tam giác (trung bình, nhiều nhất)': [mean(triangles), Math.max(...triangles)], 'tỷ số': { ...g.flow.rules.score }, màn: g.view }; });
    await p.screenshot({ path: out(doubles ? 'doi-do-hoa-thap.jpg' : 'don-do-hoa-thap.jpg'), type: 'jpeg', quality: 82 });
    const after = load(); report[name] = { ...r, ...await kept(), 'tải máy trước, sau': [before[0], after[0]] };
    busy.push(before[0], after[0]);
  }
  const turns = [], cast = ['kai', 'mai', 'jerry', 'bona'];
  // Mười lần đổi cùng nhân vật, rồi mười lần đổi cả nhân vật để lần nào cũng phải nạp lại người.
  for (const [label, picks] of [['cùng nhân vật', () => undefined], ['đổi cả nhân vật', n => ({ near: cast[n % 4], far: cast[(n + 1) % 4] })]]) {
    const before = await kept();
    for (let n = 0; n < 10; n++) { await enter(n % 2 === 1, picks(n)); await p.waitForTimeout(1500); turns.push({ kiểu: label, 'thể thức': n % 2 ? 'đôi' : 'đơn', ...await kept() }); }
    await enter(false, picks(8)); await p.waitForTimeout(1500);
    report[`mười lần đổi, ${label}`] = { trước: before, 'sau, đang ở trận đơn': await kept(), lượt: turns.splice(0) };
  }
  report['lỗi trang'] = [...new Set(p.errors)].filter(e => e !== '401 /api/me');
});
report['máy đang bận lúc đo'] = Math.max(...busy) > 2.5;
report['đạt'] = { '≥ 95 % khung dưới 34 ms': report['đơn']['dưới 34 ms %'] >= 95 && report['đôi']['dưới 34 ms %'] >= 95,
  'không còn nhân vật thừa': Object.entries(report).filter(([k]) => k.startsWith('mười')).every(([, r]) => r.lượt.every(t => t['nhân vật trong cảnh'] <= 4 && t['nhân vật hiện'] === (t['thể thức'] === 'đôi' ? 4 : 2)) && r['sau, đang ở trận đơn']['nhân vật hiện'] === 2) };
await writeFile(out('client-load.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1).replace(/\n\s{3,}/g, ' '));
process.exit(Object.values(report['đạt']).every(Boolean) && !report['lỗi trang'].length ? 0 : 1);
