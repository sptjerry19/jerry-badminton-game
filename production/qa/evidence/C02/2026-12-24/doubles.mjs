// C02 · trận đôi trên điện thoại GIẢ LẬP: nút gọi đồng đội không bị nút chạm, điểm số hay nút tạm dừng che. node doubles.mjs
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { withGame, phone } from './harness.mjs';
const out = n => fileURLToPath(new URL(n, import.meta.url)), rows = [];
await withGame(async open => {
  const p = await open(phone, '', { left: 47, right: 47, top: 0, bottom: 21 });
  await p.tapOn('.jb-play-entry'); await p.waitForTimeout(200); await p.tapOn('.jb-team button:nth-child(2)'); await p.tapOn('.jb-match .jb-primary'); await p.waitForTimeout(1500);
  for (let i = 0; i < 20 && await p.evaluate(() => window.__game.view) !== 'play'; i++) { const b = p.locator('.jb-menu:not([hidden]) button:has-text("Vào sân")'); if (await b.isVisible()) await p.tapOn('.jb-menu:not([hidden]) button:has-text("Vào sân")'); await p.waitForTimeout(500); }
  assert.ok(await p.evaluate(() => !!window.__game.doubles && window.__game.view === 'play'));
  await p.waitForSelector('.jb-calls:visible');
  // iPhone có tai thỏ nằm ngang, iPhone SE nằm ngang, iPhone có tai thỏ dựng dọc.
  for (const [w, h, insets] of [[844, 390, { left: 47, right: 47, top: 0, bottom: 21 }], [667, 375, { left: 0, right: 0, top: 0, bottom: 0 }], [390, 844, { left: 0, right: 0, top: 47, bottom: 34 }]]) {
    await p.insets(insets);
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(300);
    if (await p.evaluate(() => window.__game.view) === 'pause') { await p.evaluate(() => window.__game.resume()); await p.waitForTimeout(500); }
    for (const left of [false, true]) for (const [size, x, y] of [[1, 0, 0], [1.4, 0, 0], [1.4, 1, 1], [1.4, 0, 1]]) {
      const r = await p.evaluate(([left, size, x, y]) => {
        const s = window.__game.settingsMenu.settings; Object.assign(s, { leftHanded: left, buttonSize: size, hitX: x, hitY: y });
        const i = document.querySelector('[data-key=volume]'); i.dispatchEvent(new Event('input'));
        document.querySelector('.jb-calls output').value = 'Đồng đội đón'; document.querySelector('.jb-pad').dataset.phase = 'rally';
        const items = [...document.querySelectorAll('.jb-score,.jb-toast,.jb-rotate,.jb-pause,.jb-energy,.jb-calls button,.jb-calls output,.jb-pad button')].filter(e => e.getClientRects().length).map(e => {
          const b = e.getBoundingClientRect(); return { k: e.dataset.role ?? (e.className.split(' ')[0] || (e.tagName === 'OUTPUT' ? 'đón' : 'gọi ' + e.textContent.trim())), round: !!e.dataset.role, b: [b.left, b.top, b.right, b.bottom].map(Math.round) }; });
        // Hai vùng này nằm dưới mọi nút: thay vì đo chồng, kiểm từng nút vẫn là phần tử nhận chạm ở giữa.
        const zones = ['move', 'aim'], bad = [...document.querySelectorAll('.jb-pause,.jb-calls button,.jb-chat-toggle,.jb-pad button:not([data-role=move]):not([data-role=aim])')].filter(e => e.getClientRects().length)
          .filter(e => { const b = e.getBoundingClientRect(); return !e.contains(document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2)); }).map(e => 'bị che: ' + (e.dataset.role ?? e.textContent.trim())); items.forEach((a, n) => items.slice(n + 1).forEach(c => {
          if (zones.includes(a.k) || zones.includes(c.k)) return;
          const [A, B] = [a.b, c.b];
          let hit = A[0] < B[2] && B[0] < A[2] && A[1] < B[3] && B[1] < A[3];
          const dist = (o, q) => { const X = (o[0] + o[2]) / 2, Y = (o[1] + o[3]) / 2; return Math.hypot(X - Math.max(q[0], Math.min(q[2], X)), Y - Math.max(q[1], Math.min(q[3], Y))) - (o[2] - o[0]) / 2; };
          if (hit && a.round && c.round) hit = Math.hypot(A[0] + A[2] - B[0] - B[2], A[1] + A[3] - B[1] - B[3]) < A[2] - A[0] + B[2] - B[0];
          else if (hit && a.round) hit = dist(A, B) < 0; else if (hit && c.round) hit = dist(B, A) < 0;
          if (hit) bad.push(a.k + '/' + c.k);
        }));
        return { bad, calls: items.filter(i => /gọi|đón|jb-score|jb-pause|move/.test(i.k)).map(i => i.k + ' ' + i.b) };
      }, [left, size, x, y]);
      rows.push({ screen: w + 'x' + h, left, size, x, y, ...r });
      if ((x && y) || (size === 1)) await p.screenshot({ path: out(`doi-${w}-${left ? 'trai' : 'phai'}-${size}.png`) });
    }
  }
  await writeFile(out('doubles.json'), JSON.stringify({ errors: p.errors, rows }, null, 1));
  console.log(p.errors);
});
for (const r of rows) console.log(r.screen, r.left ? 'trái' : 'phải', r.size, r.x, r.y, r.bad.join(' ') || 'không chồng');
console.log(rows[0].calls, rows[4].calls, rows[8].calls, rows[16].calls);
if (rows.some(r => r.bad.length)) process.exitCode = 1;
