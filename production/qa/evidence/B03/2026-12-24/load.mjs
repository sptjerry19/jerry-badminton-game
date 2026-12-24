// B03-03: giữ phản hồi ít nhất 5 giây và tới khi trận mới đã mở, bằng chặn mạng của Playwright. Sân không tải gì khi vào trận, nên tệp bị giữ là mẫu nhân vật bona.glb.
import { writeFile } from 'node:fs/promises';
import { withGame, out, world, openPlay } from './harness.mjs';
const HOLD = 5000, FILE = '/models/roster/bona.glb';
const countAudio = () => { window.__audio = { contexts: 0, starts: 0 }; const A = window.AudioContext; window.AudioContext = class extends A { constructor(...a) { super(...a); window.__audio.contexts++; } };
  const s = AudioScheduledSourceNode.prototype.start; AudioScheduledSourceNode.prototype.start = function (...a) { window.__audio.starts++; return s.apply(this, a); }; };
await withGame(async (open, browser) => {
  const results = [], button = (p, name) => p.getByRole('button', { name, exact: true }).and(p.locator(':visible'));
  const page = async held => { const net = { requested: 0, delivered: 0 }; net.gate = new Promise(f => net.release = f);
    const p = await open({ viewport: { width: 1280, height: 720 } }, async q => { await q.addInitScript(countAudio);
      if (held) await q.route('**' + FILE, async r => { net.requested ||= Date.now(); await Promise.all([net.gate, new Promise(f => setTimeout(f, HOLD))]); await r.continue(); });
      q.on('requestfinished', r => { if (r.url().endsWith(FILE)) net.delivered = Date.now(); }); });
    return [p, net]; };
  const court = async (p, name) => { await p.locator('.jb-court').click(); await p.locator('dialog label', { hasText: name }).click(); await p.waitForTimeout(150); };
  const look = async p => ({ ...await world(p), audioCount: await p.evaluate(() => ({ ...window.__audio })) });
  const shot = async (p, n) => { const f = `load-${n}.png`; await p.screenshot({ path: out(f) }); return f; };
  { // Sân có tải gì không: đổi từng sân, giữ nguyên nhân vật.
    const [p] = await page(false), rows = [];
    for (const name of ['Training Center', 'Professional Arena', 'Jerry Outdoor']) {
      await court(p, name); const n = p.requests.length; await p.evaluate(() => { window.__stages = []; const g = window.__qa.game, f = g.show; g.show = v => { window.__stages.push(v); return f.call(g, v); }; });
      await openPlay(p); await p.locator('.jb-match .jb-primary').click(); await p.waitForTimeout(700);
      const w = await world(p); rows.push({ name, court: w.court, screens: await p.evaluate(() => window.__stages), requestsAfterConfirm: p.requests.slice(n) });
      await p.evaluate(() => { delete window.__qa.game.show; }); await p.keyboard.press('Escape'); await button(p, 'Về menu').click(); }
    results.push({ name: 'premise', rows, errors: p.errors }); await p.context().close();
  }
  for (const [name, seat, cancel] of [['rival', 'far', 'click'], ['player', 'near', 'Escape']]) {
    const [p, net] = await page(true), row = { name, held: FILE, seat, cancel };
    await court(p, 'Training Center');
    if (seat === 'far') { await openPlay(p); await p.getByLabel('Đối thủ máy').selectOption('bona'); } else await p.locator('.jb-switch button', { hasText: '❮' }).click();
    await openPlay(p); await p.locator('.jb-match .jb-primary').click(); await p.waitForTimeout(400);
    row.loading = await look(p); row.loadingButtons = await p.locator('.jb-character-load button:visible').allTextContents(); row.loadingShot = await shot(p, name + '-loading');
    if (cancel === 'click') await button(p, 'Về menu').click(); else await p.keyboard.press('Escape');
    await p.waitForTimeout(150); row.cancelledBeforeResponse = net.delivered === 0; row.lobby = await look(p);
    await court(p, 'Jerry Outdoor');
    if (seat === 'far') { await openPlay(p); await p.getByLabel('Đối thủ máy').selectOption('mai'); } else await p.locator('.jb-switch button', { hasText: '❯' }).click();
    await openPlay(p); await p.locator('.jb-match .jb-primary').click();
    await p.waitForFunction(() => window.__dev.state().view === 'play' || [...document.querySelectorAll('.jb-character-load button')].some(b => b.textContent === 'Vào sân' && b.getClientRects().length));
    if (await button(p, 'Vào sân').count()) await button(p, 'Vào sân').click();
    await p.waitForTimeout(500); row.match = await look(p); row.responseStillHeld = net.delivered === 0; row.matchShot = await shot(p, name + '-match-before-late'); net.release();
    while (!net.delivered) await p.waitForTimeout(100);
    row.heldMs = net.delivered - net.requested; await p.waitForTimeout(2000);
    row.afterLate = await look(p); row.afterShot = await shot(p, name + '-match-after-late');
    await p.keyboard.press('Escape'); await button(p, 'Về menu').click(); await p.waitForTimeout(500);
    row.lobbyAfter = await look(p); row.lobbyShot = await shot(p, name + '-lobby-after');
    row.unchanged = ['view', 'sessions', 'court', 'courtRoots', 'picks', 'characters', 'hudInDom', 'hudVisible', 'canvases', 'menusVisible', 'audioCount', 'score', 'serve'].filter(k => JSON.stringify(row.match[k]) !== JSON.stringify(row.afterLate[k]));
    row.errors = p.errors; results.push(row); await p.context().close();
  }
  { // Hủy rồi ở lại sảnh: phản hồi muộn không được tự mở trận.
    const [p, net] = await page(true); await court(p, 'Training Center'); { await openPlay(p); await p.getByLabel('Đối thủ máy').selectOption('bona'); }
    await openPlay(p); await p.locator('.jb-match .jb-primary').click(); await p.waitForTimeout(300); await button(p, 'Về menu').click(); net.release();
    while (!net.delivered) await p.waitForTimeout(100); await p.waitForTimeout(2000);
    results.push({ name: 'stay-in-lobby', afterLate: await look(p), errors: p.errors });
  }
  await writeFile(out('load.json'), JSON.stringify({ browser, results }, null, 1) + '\n');
  for (const r of results) console.log(JSON.stringify(r.rows ?? { name: r.name, buttons: r.loadingButtons, before: r.cancelledBeforeResponse, stillHeld: r.responseStillHeld, ms: r.heldMs, lobby: r.lobby && [r.lobby.view, r.lobby.sessions], match: r.match && [r.match.view, r.match.court, r.match.sessions, r.match.picks, r.match.audioCount], late: [r.afterLate.view, r.afterLate.court, r.afterLate.sessions, r.afterLate.picks, r.afterLate.hudVisible, r.afterLate.audioCount], diffKeys: r.unchanged, errors: r.errors }));
});
