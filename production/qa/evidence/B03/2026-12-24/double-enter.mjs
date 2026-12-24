// Khoanh nguyên nhân của B03-04 bước 2: Tab tới nút Chơi ngay, bấm Enter hai lần, ghi lại từng click thật và lúc tiêu điểm rời nút.
import { writeFile } from 'node:fs/promises';
import { withGame, out, world, openPlay } from './harness.mjs';
const name = process.argv[2] ?? 'double-enter';
await withGame(async (open, browser) => {
  const rows = [], p = await open({ viewport: { width: 1280, height: 720 } }), play = p.locator('.jb-match .jb-primary');
  await openPlay(p); await p.evaluate(() => { window.__clicks = []; window.__blur = null; const b = document.querySelector('.jb-match .jb-primary');
    b.addEventListener('click', e => window.__clicks.push({ t: Math.round(e.timeStamp), trusted: e.isTrusted, viewBefore: window.__qa.game.view, buttonVisible: b.getClientRects().length > 0 }), true);
    b.addEventListener('blur', () => { window.__blur = Math.round(performance.now()); }); });
  for (const gap of [120, 120, 60, 200, 400]) { // lần đầu là trận đầu tiên sau khi tải trang
    await p.evaluate(() => { window.__clicks.length = 0; window.__blur = null; window.__qa.sessions.length = 0; });
    await openPlay(p); const h = await play.elementHandle(); for (let i = 0; i < 40 && !await h.evaluate(e => document.activeElement === e); i++) await p.keyboard.press('Tab');
    await p.keyboard.press('Enter'); await p.waitForTimeout(gap); await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
    const w = await world(p), r = await p.evaluate(() => ({ clicks: [...window.__clicks], blurAt: window.__blur }));
    rows.push({ gap, sessions: w.sessions, hudVisible: w.hudVisible, characters: w.characters, msBetweenClicks: r.clicks[1] && r.clicks[1].t - r.clicks[0].t, msFocusStayed: r.blurAt && r.blurAt - r.clicks[0].t, clicks: r.clicks });
    await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'Về menu', exact: true }).and(p.locator(':visible')).click(); await p.waitForTimeout(300);
  }
  await writeFile(out(name + '.json'), JSON.stringify({ browser, rows, errors: p.errors }, null, 1) + '\n'); for (const r of rows) console.log(JSON.stringify(r)); console.log(p.errors);
});
