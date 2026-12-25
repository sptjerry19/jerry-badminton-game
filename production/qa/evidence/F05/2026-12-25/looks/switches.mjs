// F05-05 bước 2 trên giao diện thật: gạt ba công tắc trong Cài đặt rồi xem hiệu ứng ở sảnh, đánh đơn với bot, đánh đôi.
// Cũng chụp mục Hình ảnh ở bốn cỡ màn hình và đếm lượt vẽ trên khung điện thoại 844×390 (giả lập).
import { withGame, saved, control, sheet, png, out, BASIC, EVERYTHING } from './common.mjs';
const SWITCHES = ['Vệt cầu', 'Hiệu ứng đập', 'Pháo giấy ăn mừng'];
const button = (p, name) => p.getByRole('button', { name, exact: true }).and(p.locator(':visible'));
/** Mở Cài đặt từ sảnh, đặt cả ba công tắc, bấm Xong. */
async function set(p, on) {
  await button(p, 'Cài đặt').first().click(); await button(p, 'Hình ảnh').click();
  for (const label of SWITCHES) await p.getByLabel(label, { exact: true }).setChecked(on);
  await p.locator('.jb-config footer .jb-primary').click(); await p.waitForFunction(() => __dev.state().view === 'main');
}
/** Chơi tự động `points` điểm, vẽ liên tục, ghi lại hiệu ứng nào từng hiện. */
const watch = (p, points) => p.evaluate(async points => { const g = __qa.game, seen = { line: 0, ribbon: 0, swooshOnSmash: 0, sparksOnSmash: 0, confetti: 0, smashes: 0, points: 0, frames: 0 }; let shot = '';
  const P = g.particles, burst = P.burst.bind(P); P.burst = (pos, kind) => { if (kind === 'confetti') seen.confetti++; if (kind === 'spark' && /Smash/.test(shot)) seen.sparksOnSmash++; burst(pos, kind); };
  // Nghe trước Feedback để biết tia lửa thuộc cú nào.
  const list = g.events.listeners, first = e => { shot = e.shot; if (/Smash/.test(shot)) seen.smashes++; }; list.set('shuttleHit', [first, ...list.get('shuttleHit')]);
  const off = g.events.on('rallyEnded', () => { seen.points++; });
  for (let n = 0; n < 6000 && (seen.points < points || seen.smashes < 1); n++) { __sim(3); await __frames(1); seen.frames++; const e = __effects(); seen.line += e.line; seen.ribbon += e.ribbon; const s = g.figure.near.swing; if (e.swoosh && /Smash/.test(s.shot ?? '')) seen.swooshOnSmash++; }
  off(); list.set('shuttleHit', list.get('shuttleHit').filter(l => l !== first)); P.burst = burst; return seen; }, points);
const lobbyTrail = p => p.evaluate(async () => { const v = __qa.game.menu.viewer; let ribbon = 0; const t0 = performance.now(); while (performance.now() - t0 < 4300) { await __frames(1); if (v.flight?.trail.ribbon?.visible) ribbon++; } return ribbon; });
await withGame(async (open, browser) => {
  const report = { browser }, problems = [], expect = (ok, text) => { if (!ok) problems.push(text); };
  await Promise.all([
    (async () => { // Công tắc
      const p = await open({ viewport: { width: 1000, height: 600 } }, saved({ character: 'mai', outfit: EVERYTHING })); await control(p); await p.waitForFunction(() => document.querySelector('.jb-preview-live'));
      for (const on of [false, true]) {
        await set(p, on); const row = { stored: await p.evaluate(() => { const { showTrail, showSmash, showCelebration } = JSON.parse(localStorage.getItem('badminton.profile.default')).settings; return [showTrail, showSmash, showCelebration]; }), lobbyRibbonFrames: await lobbyTrail(p) };
        for (const [mode, doubles] of [['don', false], ['doi', true]]) {
          await p.evaluate(doubles => { const g = __qa.game; g.mode = { kind: 'match', difficulty: 'normal', points: 21, doubles }; __dev.autoplayer(true); __free = false; }, doubles);
          await p.waitForFunction(() => __dev.state().view === 'play'); row[mode] = await watch(p, 3); await p.evaluate(() => { __dev.autoplayer(false); __qa.game.show('main'); __free = true; });
        }
        report[on ? 'bat' : 'tat'] = row; expect(row.stored.every(v => v === on), 'không lưu công tắc ' + on);
        for (const mode of ['don', 'doi']) { const s = row[mode]; expect(s.smashes > 0 && s.points >= 3, mode + ': thiếu cú đập');
          if (on) expect(s.line && s.ribbon && s.swooshOnSmash && s.sparksOnSmash && s.confetti, `${mode}: bật mà thiếu hiệu ứng ${JSON.stringify(s)}`);
          else expect(!s.line && !s.ribbon && !s.swooshOnSmash && !s.sparksOnSmash && !s.confetti, `${mode}: tắt mà vẫn vẽ ${JSON.stringify(s)}`); }
        expect(on ? row.lobbyRibbonFrames > 0 : row.lobbyRibbonFrames === 0, 'vệt ở sảnh sai khi ' + on);
      }
      await p.reload(); await p.waitForFunction(() => window.__dev?.state().ready); report.reload = await p.evaluate(() => { const s = __qa.game.profiles.current().profile.settings; return [s.showTrail, s.showSmash, s.showCelebration]; });
      problems.push(...p.errors);
    })(),
    (async () => { // Ảnh mục Hình ảnh
      const cells = []; let last;
      for (const [w, h] of [[1366, 768], [844, 390], [667, 375], [390, 844]]) { const p = last = await open({ viewport: { width: w, height: h }, hasTouch: w < 900, isMobile: w < 900 });
        await button(p, 'Cài đặt').first().click(); await button(p, 'Hình ảnh').click(); const row = p.getByLabel(SWITCHES[2], { exact: true }); await row.scrollIntoViewIfNeeded(); await p.waitForTimeout(150);
        // Chữ không đè lên nút gạt, nút không ra khỏi bảng; đo khung chữ thật bằng Range.
        const rows = await p.evaluate(labels => { const panel = document.querySelector('.jb-config-panel section').getBoundingClientRect();
          return labels.map(name => { const input = [...document.querySelectorAll('.jb-config-panel input[type=checkbox]')].find(e => e.closest('label')?.textContent.includes(name) || e.getAttribute('aria-label') === name), row = input.closest('label') ?? input.parentElement, text = [...row.childNodes].flatMap(n => n === input ? [] : [n]), box = input.getBoundingClientRect(); const range = document.createRange(); range.setStartBefore(text[0]); range.setEndAfter(text.at(-1)); const words = range.getBoundingClientRect(); return { name, gap: Math.round(box.left - words.right), right: Math.round(panel.right - box.right) }; }); }, SWITCHES);
        expect(rows.every(r => r.gap >= 0 && r.right >= -1), `${w}×${h}: hàng công tắc bị tràn ${JSON.stringify(rows)}`); (report.rows ??= {})[`${w}×${h}`] = rows;
        cells.push({ label: `${w}×${h}`, png: await png(p) }); if (w !== 390) await p.context().close(); }
      await sheet(last, 'cai-dat.jpg', cells, 2, 640, 360);
    })(),
    (async () => { // Lượt vẽ trên khung điện thoại
      report.draws = {};
      for (const [name, outfit] of [['mac-dinh', BASIC], ['day-du', EVERYTHING]]) { const p = await open({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, saved({ character: 'bona', outfit })); await control(p);
        await p.evaluate(() => { __dev.autoplayer(true); __free = false; }); await p.waitForFunction(() => __dev.state().view === 'play');
        report.draws[name] = await p.evaluate(async () => { const calls = [], tris = []; for (let i = 0; i < 400; i++) { __sim(4); await __frames(1); const r = __dev.renderInfo(); calls.push(r.calls); tris.push(r.triangles); } const mean = a => Math.round(a.reduce((x, y) => x + y) / a.length * 10) / 10; return { calls: mean(calls), maxCalls: Math.max(...calls), triangles: Math.round(mean(tris)) }; });
        if (name === 'day-du') await p.screenshot({ path: out('dien-thoai.jpg'), type: 'jpeg', quality: 82 }); problems.push(...p.errors); await p.context().close(); }
      const { 'mac-dinh': a, 'day-du': b } = report.draws; expect(b.calls - a.calls <= 1, 'lượt vẽ tăng');
    })(),
  ]);
  console.log(JSON.stringify({ ...report, problems }, null, 1)); if (problems.length) process.exitCode = 1;
});
