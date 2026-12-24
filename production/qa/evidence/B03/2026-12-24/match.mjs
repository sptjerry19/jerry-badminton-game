// B03-02: node match.mjs <mouse|keyboard|touch>. Menu thao tác bằng thiết bị giả lập của Chrome. Hai người giao cầu thật (autoplayer dev và bot Khó);
// sau mỗi cú giao, cầu được đặt rơi trong hoặc ngoài ô nhận để ra đúng 11–9. Trọng tài và luật của game tự tính từng điểm; không gọi setScore.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { withGame, out, world, openPlay } from './harness.mjs';
const mode = process.argv[2]; assert.ok(['mouse', 'keyboard', 'touch'].includes(mode));
await withGame(async (open, browser) => {
  const p = await open(mode === 'touch' ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } });
  const log = [], loads = [], shot = async n => { const f = `match-${mode}-${n}.png`; await p.screenshot({ path: out(f) }); return f; };
  const focus = async l => { const h = await l.elementHandle(); for (let i = 1; i <= 40; i++) { await p.keyboard.press('Tab'); if (await h.evaluate(e => document.activeElement === e)) {
    await p.bringToFront(); return i; } } // Tab đi vòng qua thanh công cụ của trình duyệt; phím giả lập không tự trả tiêu điểm cửa sổ như phím thật, và thiếu nó Chrome từ chối khóa chuột
    throw new Error('Tab không tới được nút'); };
  const press = async l => { if (mode === 'mouse') await l.click(); else if (mode === 'touch') await l.tap(); else { log.push(await focus(l)); await p.keyboard.press('Enter'); } };
  // Danh sách <select> gốc của hệ điều hành nằm ngoài trang: chuột/chạm mở được, mục trong đó chỉ chọn được bằng phím khi tự động hóa.
  const pick = async (label, key) => { const s = p.getByLabel(label, { exact: true }); if (mode === 'keyboard') { log.push(await focus(s)); await p.keyboard.press('Space'); await p.waitForTimeout(250); await p.keyboard.press(key); await p.keyboard.press('Enter'); await p.waitForTimeout(150); }
    else { await (mode === 'mouse' ? s.click() : s.tap()); await p.waitForTimeout(250); await p.keyboard.press(key); await p.keyboard.press('Enter'); await p.waitForTimeout(150); } };
  const button = name => p.getByRole('button', { name, exact: true }).and(p.locator(':visible'));
  await press(p.locator('.jb-switch button', { hasText: '❯' }));
  await press(p.locator('.jb-court')); await p.waitForTimeout(200); await shot('court-dialog');
  if (mode === 'keyboard') await p.keyboard.press('ArrowUp'); else await press(p.locator('dialog label', { hasText: 'Professional Arena' }));
  await p.waitForTimeout(500);
  await openPlay(p, press); await pick('Đối thủ máy', 'Home'); await pick('Độ khó', 'End');
  const lobby = await world(p), lobbyShot = await shot('lobby');
  assert.deepEqual([lobby.name, lobby.lobby['Đối thủ máy'], lobby.lobby['Độ khó'], lobby.lobby['Điểm thắng'], lobby.courtLabel, lobby.dialogs, lobby.sessions], ['Mai', 'kai', 'hard', '11', 'Professional Arena', 1, 0]);
  const enter = async l => { await press(l);
    // Đổi nhân vật thì game dừng ở màn tải và chờ bấm Vào sân; đấu lại thì vào thẳng.
    const go = button('Vào sân'); await p.waitForFunction(() => window.__dev.state().view === 'play' || [...document.querySelectorAll('.jb-character-load button')].some(b => b.textContent === 'Vào sân' && b.getClientRects().length));
    if (await go.count()) { loads.push(await shot('ready')); await press(go); }
    await p.waitForFunction(() => window.__dev.state().view === 'play', null, { timeout: 8000 }); await p.waitForTimeout(900); return world(p); };
  const start = await enter(p.locator('.jb-match .jb-primary')), startShot = await shot('start');
  const expected = w => assert.deepEqual([w.court, w.courtRoots.length, w.mode, w.score, w.picks, w.characters, w.hudInDom, w.hudVisible, w.menusVisible, w.serve, w.action, w.stamina],
    ['professional-arena', 2, { kind: 'match', difficulty: 'hard', points: 11, doubles: false }, { near: 0, far: 0 }, { near: 'mai', far: 'kai' }, ['mai', 'kai'], 1, 1, [], 'holding', 'none', 100]);
  expected(start); assert.equal(start.sessions, 1);
  const finish = await p.evaluate(() => {
    const d = window.__dev, g = window.__qa.game, first = d.events().at(-1).seq, order = [...Array(9)].flatMap(() => ['near', 'far']).concat('near', 'near'), rallies = [];
    let seq = first; const types = {};
    const drain = () => { const e = d.events(seq); for (const x of e) { if (x.seq !== seq + 1) throw new Error('mất sự kiện'); seq = x.seq; types[x.type] = (types[x.type] ?? 0) + 1; } return e; };
    d.forceRun(true); d.autoplayer(true);
    for (const want of order) {
      const seen = []; let n = 0; const server = g.flow.rules.server, b = g.flow.rules.receiverBox();
      while (g.flow.state !== 'rally' && n++ < 1500) { d.runSimulation(.02); seen.push(...drain()); }
      const serve = seen.find(e => e.type === 'shuttleHit'); if (!serve || serve.data.owner !== server) throw new Error('không có cú giao thật: ' + g.flow.state);
      const outer = Math.abs(b.minX) > Math.abs(b.maxX) ? b.minX : b.maxX, s = Math.sign(outer), back = Math.abs(b.minZ) > Math.abs(b.maxZ) ? b.minZ : b.maxZ;
      d.dropShuttle(outer + s * (want === server ? -.3 : .6), .3, back - Math.sign(back) * .3, 0, -6, 0);
      let ended; n = 0; while (!ended && n++ < 200) { d.runSimulation(.02); ended = drain().find(e => e.type === 'rallyEnded'); }
      if (ended?.data.result.winner !== want) throw new Error('sai người thắng pha: ' + JSON.stringify(ended?.data.result));
      rallies.push({ server, winner: want, call: ended.data.result.call, score: { ...g.flow.rules.score } });
    }
    for (let n = 0; n < 1000 && d.state().view !== 'result'; n++) { d.runSimulation(.02); drain(); }
    d.autoplayer(false); d.forceRun(false);
    return { rallies, types, view: d.state().view, score: d.state().score };
  });
  assert.deepEqual([finish.view, finish.score, finish.types.gameOver, finish.types.rallyEnded], ['result', { near: 11, far: 9 }, 1, 20]);
  await p.waitForTimeout(300);
  const result = await world(p), resultShot = await shot('result'), resultText = await p.evaluate(() => [...document.querySelectorAll('.jb-menu')].find(e => e.getClientRects().length).innerText);
  assert.ok(resultText.includes('Mai 11 : 9 Kai'), resultText); assert.equal(result.hudVisible, 0); assert.equal(result.sessions, 1);
  const rematch = await enter(button('Đấu lại')), rematchShot = await shot('rematch');
  expected(rematch); assert.equal(rematch.sessions, 2);
  if (mode === 'touch') await p.locator('.jb-pause').tap(); else await p.keyboard.press('Escape');
  await p.waitForFunction(() => window.__dev.state().view === 'pause'); await p.waitForTimeout(200);
  await press(button('Về menu')); await p.waitForTimeout(600);
  const back = await world(p), backShot = await shot('back');
  assert.deepEqual([back.view, back.lobby, back.name, back.courtLabel, back.hudVisible, back.pointerLock, back.sessions, back.menusVisible], ['main', lobby.lobby, 'Mai', 'Professional Arena', 0, false, 2, ['jb-menu jb-home jb-preview-live']]);
  await openPlay(p, press); await pick('Điểm thắng', 'End'); await press(button('Đóng')); await press(p.locator('.jb-switch button', { hasText: '❯' }));
  const accepts = await world(p); assert.deepEqual([accepts.lobby['Điểm thắng'], accepts.name, accepts.sessions, accepts.view], ['21', 'Jerry', 2, 'main']);
  await writeFile(out(`match-${mode}.json`), JSON.stringify({ browser, mode, tabCounts: log, loads, lobby, start, finish, resultText, result, rematch, back, accepts, shots: [lobbyShot, startShot, resultShot, rematchShot, backShot], errors: p.errors }, null, 1) + '\n');
  console.log(mode, 'xong', resultText.replace(/\n+/g, ' | '), 'errors', p.errors);
});
