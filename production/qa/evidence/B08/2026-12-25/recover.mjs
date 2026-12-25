// B08-02 và B08-03. node recover.mjs
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { withGame, world, out, button, shot, saveB, wear, wardrobe, pickCharacter, pickCourt, start, enter, toLobby, openPlay, dressed, equipped, SETS } from './common.mjs';
const BONA = '**/models/roster/bona.glb', viewport = { width: 1280, height: 720 };
const go = p => p.locator('.jb-match .jb-primary').click(), failed = p => p.waitForSelector('.jb-character-load[data-stage=failed]:not([hidden])');
const cases = {
  /** Mẫu Bona trả 404 lần đầu; thử lại khi vẫn lỗi, rồi khôi phục và thử lại. */
  async retry(open) {
    let broken = true; const p = await open({ viewport }, q => q.route(BONA, r => broken ? r.fulfill({ status: 404, body: '' }) : r.continue()));
    await pickCharacter(p, 'bona'); await pickCourt(p, 'professional-arena'); await openPlay(p); await go(p); await failed(p); await p.waitForTimeout(800);
    const r = { failed: await world(p), text: await p.locator('.jb-character-load').innerText(), shot: await shot(p, 'thieu-bona') };
    assert.deepEqual([r.failed.sessions, r.failed.hudVisible, r.failed.view], [0, 0, 'modelLoad']);
    await button(p, 'Thử lại').click(); await p.waitForTimeout(600); await failed(p); r.stillFailed = await world(p); assert.equal(r.stillFailed.sessions, 0);
    broken = false; await button(p, 'Thử lại').click(); await enter(p); r.match = await world(p); r.matchShot = await shot(p, 'bona-sau-thu-lai');
    assert.deepEqual([r.match.sessions, r.match.court, r.match.picks.near, r.match.score, r.match.characters.length, r.match.hudVisible], [1, 'professional-arena', 'bona', { near: 0, far: 0 }, 2, 1]); return [p, r];
  },
  /** Lỗi rồi quay về sảnh, đổi nhân vật và vào trận khác. */
  async back(open) {
    const p = await open({ viewport }, q => q.route(BONA, r => r.fulfill({ status: 404, body: '' })));
    await pickCharacter(p, 'bona'); await openPlay(p); await go(p); await failed(p); await button(p, 'Về menu').click(); await p.waitForTimeout(400);
    const r = { lobby: await world(p), shot: await shot(p, 've-sanh-sau-loi') }; assert.deepEqual([r.lobby.view, r.lobby.sessions, r.lobby.hudVisible], ['main', 0, 0]);
    await pickCharacter(p, 'jerry'); await pickCourt(p, 'training-center'); await start(p, 'mai'); r.match = await world(p);
    assert.deepEqual([r.match.sessions, r.match.court, r.match.picks.near], [1, 'training-center', 'jerry']); return [p, r];
  },
  /** Sân dựng bằng mã trong gói game: chặn mọi tệp mang tên Professional Arena rồi vào trận. */
  async arena(open) {
    const p = await open({ viewport }, q => q.route(u => /professional-arena/.test(u.pathname), r => r.fulfill({ status: 404, body: '' })));
    await pickCourt(p, 'professional-arena'); const n = p.requests.length; await p.waitForTimeout(300); await start(p); const r = { requestsAfterConfirm: p.requests.slice(n), match: await world(p), shot: await shot(p, 'arena-thieu-anh') };
    assert.deepEqual([r.match.sessions, r.match.court, r.match.courtRoots.length], [1, 'professional-arena', 2]); assert.deepEqual(r.requestsAfterConfirm.filter(u => !u.endsWith('-lobby.webp')), []); return [p, r]; // ảnh nền sảnh được trình duyệt hỏi lại, không phải tài nguyên của trận
  },
  /** B08-03: Kai có bộ A, đổi sang Mai mặc bộ B, rồi quay lại Kai với bộ A. */
  async outfits(open) {
    const p = await open({ viewport }), r = {};
    await saveB(p); r.presets = await wear(p, 'A'); await pickCharacter(p, 'kai'); await start(p, 'jerry'); r.kaiA = (await dressed(p)).near; await toLobby(p);
    await pickCharacter(p, 'mai'); await wear(p, 'B'); await p.waitForTimeout(1200); r.lobbyShot = await shot(p, 'sanh-mai-bo-b'); await start(p); r.maiB = (await dressed(p)).near; r.maiEquipped = await equipped(p); r.maiShot = await shot(p, 'mai-bo-b');
    await p.evaluate(() => { const d = __dev; d.forceRun(true); d.autoplayer(true); for (let i = 0; i < 300 && !d.events().some(e => e.type === 'rallyEnded'); i++) d.runSimulation(.1); d.autoplayer(false); d.forceRun(false); });
    r.points = await p.evaluate(() => __dev.state().score); assert.equal(r.points.near + r.points.far > 0, true); await toLobby(p);
    r.presetsAfter = await wear(p, 'B'); assert.deepEqual(r.presetsAfter, ['Bộ A · Mặc định', 'Bộ B']);
    await pickCharacter(p, 'kai'); await wear(p, 'A'); await start(p); r.kaiAgain = (await dressed(p)).near; r.kaiEquipped = await equipped(p); r.kaiShot = await shot(p, 'kai-bo-a-tro-lai'); r.parts = await p.evaluate(() => { const n = []; __qa.game.figure.near.root.traverse(o => o.isMesh && /^Roster/.test(o.material.name) && n.push(o.name)); return n; });
    await toLobby(p); await wear(p, 'B'); await start(p); r.kaiB = (await dressed(p)).near;
    const { character: _, ...kaiB } = r.kaiB, { character, ...maiB } = r.maiB;
    assert.deepEqual([r.maiEquipped, r.kaiEquipped], [SETS.B, SETS.A]); assert.deepEqual(r.kaiAgain, r.kaiA); assert.deepEqual(r.parts, []); assert.equal(character, 'mai');
    assert.deepEqual(maiB, kaiB, 'Mai không mặc bộ B trong sân'); return [p, r];
  },
};
await withGame(async (open, browser) => {
  const log = { browser };
  await Promise.all(Object.entries(cases).map(async ([name, run]) => { let p; try { const [q, r] = await run(async (...a) => p = await open(...a)); log[name] = { pass: true, ...r, errors: q.errors }; } catch (e) { log[name] = { pass: false, error: e.message.slice(0, 900), errors: p?.errors }; process.exitCode = 1; } }));
  await writeFile(out(process.env.REPORT ?? 'recover.json'), JSON.stringify(log, null, 1) + '\n');
  for (const [k, v] of Object.entries(log)) if (k !== 'browser') console.log(k, v.pass, v.error ?? '', JSON.stringify(v.errors));
});
