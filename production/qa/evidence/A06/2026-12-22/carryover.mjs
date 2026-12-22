// Tách hai nguyên nhân: (1) thể lực trận trước dồn sang trận sau, (2) phím bấm ở menu còn chờ rồi chạy trong trận.
import { withGame } from './harness.mjs';
await withGame(async open => {
  const p = await open({ width: 640, height: 400 });
  const play = async () => { await p.locator('.jb-match .jb-primary').click(); await p.waitForFunction(() => window.__dev.state().view === 'play'); };
  const probe = label => p.evaluate(label => { const d = window.__dev; d.forceRun(true); const s0 = d.state().kai.stamina; d.runSimulation(.05); const k = d.state().kai; d.forceRun(false);
    return [label, 'stamina', s0, '->', +k.stamina.toFixed(1), 'action', k.lungeDive, 'grounded', k.grounded].join(' '); }, label);
  const toMenu = async () => { await p.waitForTimeout(1500); await p.evaluate(() => document.exitPointerLock()); await p.waitForFunction(() => window.__dev.state().view === 'pause'); await p.locator('button:visible', { hasText: 'Về menu' }).click(); };
  await play(); console.log(await probe('trận đầu'));
  await p.evaluate(() => window.__qa.game.kai.stamina.spend(60));
  await toMenu(); await play(); console.log(await probe('(1) sau khi tiêu 60, vào trận mới'));
  await toMenu(); await p.evaluate(() => window.__qa.game.kai.stamina.reset());
  await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press('q');
  await play(); console.log(await probe('(2) bấm Q ở menu rồi vào trận'));
  await toMenu(); await play();
  await p.waitForTimeout(1500);
  for (let i = 0; i < 3; i++) {
    const s = await p.evaluate(() => { const g = window.__qa.game; return { lock: !!document.pointerLockElement, view: g.view, flow: g.flow.state, server: g.flow.rules.server, serve: g.figure.near.serve.state, time: g.time, scale: g.loop.timeScale, autopilot: g.autopilot, force: g.runtime.forceRun }; });
    console.log('giao lần', i, JSON.stringify(s)); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(1500);
  }
  console.log(await p.evaluate(() => window.__dev.events().slice(-6).map(e => e.type).join()));
});
