// TD-003 timing: old and new source trees interleaved (A B B A), only one browser drawing at a time.
// node ab.mjs <old root> <new root> <courts|all> <rounds>
// "frame": game.render + readPixels for each frame. "stream": 30 frames sent without waiting, one readPixels at the end, per frame; keeps the GPU busy so its clock stays up.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
const { open, enter, COURTS } = await import(path.resolve('work/3d/upgrade-20261230-113901/tools/lib.mjs'));
const [oldRoot, newRoot, list = 'all', rounds = '12'] = process.argv.slice(2), courts = list === 'all' ? COURTS : list.split(',');
const clock = readdirSync('/sys/class/drm').map(d => `/sys/class/drm/${d}/gt_act_freq_mhz`).find(f => { try { readFileSync(f); return true; } catch { return false; } });
const s = [await open({ root: oldRoot, port: 5321 }), await open({ root: newRoot, port: 5322 })];
const run = async (page, stream) => { const mhz = [], timer = clock && setInterval(() => mhz.push(+readFileSync(clock, 'utf8')), 25);
  const t = await page.evaluate(stream => { const g = __game, gl = g.renderer.getContext(), px = new Uint8Array(4), t = [], wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    for (let i = 0; i < 6; i++) { g.render(1, 1 / 60); wait(); }
    if (stream) for (let k = 0; k < 2; k++) { const a = performance.now(); for (let i = 0; i < 30; i++) g.render(1, 1 / 60); wait(); t.push((performance.now() - a) / 30); }
    else for (let i = 0; i < 30; i++) { const a = performance.now(); g.render(1, 1 / 60); wait(); t.push(performance.now() - a); }
    return t; }, stream); clearInterval(timer); return { t, mhz }; };
const q = (a, p) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * p)], f = a => [.25, .5, .75].map(p => q(a, p).toFixed(1)).join('/');
console.log('court, mode | old q1/median/q3 | new q1/median/q3 | median diff | per-round diff q1 median q3 | MHz old new');
for (const court of courts) {
  for (const x of s) { await enter(x.page, court); await x.page.waitForTimeout(1200); await run(x.page, false); }
  for (const stream of [false, true]) {
    const t = [[], []], d = [], hz = [[], []];
    for (let r = 0; r < +rounds; r++) { const m = []; for (const k of r % 2 ? [1, 0] : [0, 1]) { const b = await run(s[k].page, stream); t[k].push(...b.t); hz[k].push(...b.mhz); m[k] = q(b.t, .5); } d.push(m[1] - m[0]); }
    console.log((court + (stream ? ' stream' : ' frame')).padEnd(27), '|', f(t[0]), '|', f(t[1]), '|', (q(t[1], .5) - q(t[0], .5)).toFixed(2), '|', [.25, .5, .75].map(p => q(d, p).toFixed(2)).join(' '), '|', ...hz.map(h => h.length ? Math.round(h.reduce((a, b) => a + b) / h.length) : '-'));
  }
}
console.log('errors', JSON.stringify(s.map(x => x.errors.slice(0, 4)))); for (const x of s) await x.close();
