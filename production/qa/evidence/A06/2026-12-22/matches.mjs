// A06-01: sáu cấu hình từ menu. Cú giao đầu bằng chuột thật, phần còn lại do autoplayer dev chơi, không ép điểm.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { withGame, out } from './harness.mjs';
const world = () => { const g = window.__qa.game, r = window.__qa.game.flow.rules; let n = 0; g.scene.traverse(() => n++);
  return { nodes: n, rootsInScene: ['near', 'far'].filter(s => g.figure[s].root.parent === g.scene).length,
    characterRoots: g.scene.children.filter(o => o.userData.characterId).length,
    kind: g.mode.kind, difficulty: g.mode.difficulty, points: g.mode.points, score: { ...r.score },
    action: g.kai.lungeDive.state, stamina: [g.kai.stamina.value, g.mai.stamina.value], stats: structuredClone(g.flow.stats?.snapshot?.() ?? null) }; };
const lane = async (open, configs) => {
  const p = await open({ width: 960, height: 540 }), rows = [];
  for (const [difficulty, points] of configs) {
    await p.getByLabel('Độ khó').selectOption(difficulty);
    await p.getByLabel('Điểm thắng').selectOption(String(points));
    const before = await p.evaluate(() => window.__dev.events().at(-1)?.seq ?? 0);
    await p.locator('.jb-match .jb-primary').click();
    await p.waitForFunction(() => window.__dev.state().view === 'play' && document.pointerLockElement);
    const start = await p.evaluate(world);
    assert.deepEqual([start.kind, start.difficulty, start.points, start.score], ['match', difficulty, points, { near: 0, far: 0 }]);
    await p.waitForTimeout(1500);
    await p.mouse.down(); await p.mouse.up();
    await p.waitForFunction(s => window.__dev.events(s).some(e => e.type === 'shuttleHit' && e.data.owner === 'near'), before, { timeout: 15000 }).catch(async e => { throw new Error(difficulty + points + ' giao không ra: ' + JSON.stringify(await p.evaluate(() => [window.__dev.state().view, window.__dev.state().flow, !!document.pointerLockElement, window.__qa.game.figure.near.serve.state, window.__dev.events().slice(-4).map(x => [x.seq, x.type])])) + e.message); });
    const finish = await p.evaluate(s => {
      const d = window.__dev, rallies = []; let seq = s, returns = 0, mismatch = 0, over = 0, stats, t = 0;
      d.forceRun(true); d.autoplayer(true);
      for (; t < 6000 && d.state().view !== 'result'; t++) {
        for (let k = 0; k < 4 && d.state().view !== 'result'; k++) d.runSimulation(.25);
        for (const e of d.events(seq)) {
          if (e.seq !== seq + 1) throw new Error('event gap'); seq = e.seq;
          if (e.type === 'shuttleHit' && e.data.owner === 'near') returns++;
          if (e.type === 'gameOver') { over++; stats = e.data.stats; }
          if (e.type === 'rallyEnded') { rallies.push(e.data.result.winner);
            const n = rallies.filter(w => w === 'near').length, s2 = d.state().score;
            if (s2.near + s2.far === rallies.length && s2.near !== n) mismatch++; }
        }
      }
      d.autoplayer(false); d.forceRun(false);
      return { rallies, returns, mismatch, over, stats, seconds: t, view: d.state().view, score: d.state().score, seq };
    }, before);
    const tally = { near: 0, far: 0 }; for (const w of finish.rallies) tally[w]++;
    const cap = points === 21 ? 30 : 15, hi = Math.max(tally.near, tally.far), lo = Math.min(tally.near, tally.far);
    assert.equal(finish.view, 'result'); assert.equal(finish.over, 1); assert.equal(finish.mismatch, 0);
    assert.deepEqual(tally, finish.score);
    assert.ok(hi === cap || (hi >= points && hi - lo >= 2 && (hi === points || hi - lo === 2)), JSON.stringify(tally));
    const frozen = () => p.evaluate(() => { const s = window.__dev.state(); delete s.camera; return JSON.stringify([s, window.__dev.events().at(-1).seq, !!document.pointerLockElement]); });
    const a = await frozen();
    await p.keyboard.down('w'); await p.keyboard.press('Space'); await p.keyboard.press('e'); await p.keyboard.press('q');
    await p.mouse.click(45, 45); await p.waitForTimeout(250); await p.keyboard.up('w');
    assert.equal(await frozen(), a); assert.ok(a.endsWith('false]'));
    const summary = await p.getByRole('button', { name: 'Đấu lại', exact: true }).evaluate(x => x.parentElement.querySelector('p').textContent);
    for (const s of [`${tally.near} : ${tally.far}`, `Đập nhanh nhất: ${Math.round(finish.stats.fastestSmashKmh)} km/h`,
      `Thắng trực tiếp: ${finish.stats.winners.near}`, `Tự đánh hỏng: ${finish.stats.errors.near}`]) assert.ok(summary.includes(s), summary);
    const screenshot = `result-${difficulty}-${points}.png`; await p.screenshot({ path: out(screenshot) });
    await p.getByRole('button', { name: 'Đấu lại', exact: true }).click();
    await p.waitForFunction(() => window.__dev.state().view === 'play');
    const rematch = await p.evaluate(world);
    const types = await p.evaluate(s => window.__dev.events(s).map(e => e.type), finish.seq);
    assert.deepEqual({ ...rematch, action: 0, stamina: 0 }, { ...start, nodes: rematch.nodes, action: 0, stamina: 0 }); const staminaReset = rematch.stamina.every(x => x === 100) && start.stamina.every(x => x === 100) && rematch.action === 'none'; assert.ok(types.every(t => t === 'serveReady'), types.join());
    assert.equal(rematch.characterRoots, start.characterRoots);
    await p.waitForFunction(() => document.pointerLockElement); await p.waitForTimeout(1500); await p.evaluate(() => document.exitPointerLock());
    await p.getByRole('button', { name: 'Về menu', exact: true }).last().waitFor();
    await p.locator('button:visible', { hasText: 'Về menu' }).click(); await p.locator('.jb-match .jb-primary').waitFor();
    rows.push({ staminaReset, difficulty, points, tally, rallies: finish.rallies.join(' '), nearHits: finish.returns, simSeconds: finish.seconds,
      summary, screenshot, start, rematch, rematchEvents: types });
    console.log(difficulty, points, tally, `sim ${finish.seconds}s`, 'stamina', start.stamina, rematch.stamina, 'nodes', start.nodes, rematch.nodes);
  }
  assert.deepEqual(p.errors, []);
  return rows;
};
await withGame(async (open, browser) => {
  const results = (await Promise.all([lane(open, [['easy', 11], ['normal', 21], ['hard', 11]]), lane(open, [['hard', 21], ['normal', 11], ['easy', 21]])])).flat();
  await writeFile(out('matches.json'), JSON.stringify({ browser, node: process.version, results }, null, 1) + '\n');
  if (!results.every(r => r.staminaReset)) { console.error('FAIL: thể lực không về 100 khi vào trận mới'); process.exitCode = 1; }
});
