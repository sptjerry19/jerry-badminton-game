// Chạy từ gốc repo; PLAYWRIGHT_CORE, CHROME_ARGS và PORT như README. Ai đánh thì hiệu ứng của ai: gọi thẳng các móc trong Game, không có máy chủ.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const { withGame, desktop } = await import(pathToFileURL(path.resolve('production/qa/evidence/G01/2026-12-24/harness.mjs')).href);
await withGame(async launch => {
  const p = await launch(desktop);
  await p.evaluate(() => { const g = window.__game, equipped = { ...g.wardrobeStore.open('default').equipped, trail: 'trail-c', smash: 'smash-b', celebration: 'celebration-b' }, open = g.wardrobeStore.open.bind(g.wardrobeStore); g.wardrobeStore.open = id => ({ ...open(id), equipped }); });
  await p.evaluate(() => window.__game.enter({ kind: 'match', difficulty: 'normal', points: 11 }, false));
  await p.waitForFunction(() => window.__game.view === 'play' && window.__game.outfitFx.outfit?.trail === 'trail-c', null, { timeout: 30000 });
  const seen = await p.evaluate(async () => {
    const g = window.__game, { GameEvents } = await import('/badminton/src/game/GameEvents.ts'), { Feedback } = await import('/badminton/src/game/Feedback.ts'), out = {}; g.loop.stop();
    const flying = () => { g.particles.update(1e-6); return g.particles.geo.drawRange.count; };
    const hit = (events, owner, seatId, after = () => {}) => { g.particles.update(9); events.emit('shuttleHit', { owner, seatId, pos: g.kai.pos.clone(), speed: 60, shot: 'jumpSmash', grade: 'good', errorMs: 0 }); events.flush(); after(); return [g.trail.beaded, flying()]; };
    const room = (format, seats) => ({ id: 'r', points: 11, format, court: 'jerry-outdoor', players: seats.map(([seat, side, character], n) => ({ seat, side, character, name: seat, id: n + 1, bot: false })) });
    out['đấu máy: mình đánh'] = hit(g.events, 'near'); out['đấu máy: máy đánh'] = hit(g.events, 'far');
    Object.defineProperty(g.online, 'match', { configurable: true, get: () => ({ scene: { score: { near: 0, far: 0 } } }) });
    for (const [name, format, seats, own] of [['đơn', 'singles', [['s1', 'near', 'kai'], ['s2', 'far', 'mai']], 'near'], ['đôi', 'doubles', [['s1', 'near', 'kai'], ['s2', 'near', 'jerry'], ['s3', 'far', 'mai'], ['s4', 'far', 'bona']], 'near']]) {
      const picks = format === 'doubles' ? { near: 'kai', far: 'mai', partners: { near: 'jerry', far: 'bona' } } : { near: 'kai', far: 'mai' };
      if (!await g.loadCourt(picks, 'jerry-outdoor')) throw new Error('chưa tải được nhân vật');
      const stage = g.stageOnline(room(format, seats), 's1'), events = new GameEvents(); new Feedback(events, stage.effects); g.syncWardrobe();
      // Như OnlineMatch: phát sự kiện không có ghế, rồi mới nói ai đánh.
      const told = mine => () => stage.struck({ own: mine, by: 's1', grade: 'good', ms: 0, speed: 60 });
      out[`online ${name}: mình đánh`] = hit(events, own, undefined, told(true)); out[`online ${name}: người khác cùng bên hoặc bên kia`] = hit(events, own, undefined, told(false));
    }
    return out;
  });
  console.log(JSON.stringify(seen));
  const ok = Object.entries(seen).every(([name, [beaded, count]]) => name.includes('mình đánh') ? beaded && count === 28 : !beaded && count === 10);
  console.log(ok ? 'ĐẠT' : 'HỎNG'); process.exitCode = ok ? 0 : 1;
});
