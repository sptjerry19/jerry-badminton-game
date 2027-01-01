// Fixed in-game pictures of every character; run on the dev build through Playwright. Same poses and cameras before and after.
async (page) => {
  const dir = 'D:/jerry/jerry-badminton-game/work/3d/outfit-02/' + 'after';
  await page.setViewportSize({ width: 900, height: 900 });
  const log = [];
  for (const id of ['kai', 'mai', 'jerry', 'bona', 'so10', 'so9', 'pewpew', 'xemesis']) {
    await page.goto('http://localhost:5181/badminton/');
    await page.waitForFunction(() => window.__dev, null, { timeout: 20000 });
    await page.waitForTimeout(1200);
    await page.evaluate(id => {
      const seat = (n, side, characterId, inputSource) => ({ id: 's' + n, teamId: side === 'near' ? 'A' : 'B', side, characterId, displayName: characterId, inputSource });
      __dev.forceRun(true);
      __dev.setRoster({ seats: [seat(1, 'near', id, 'keyboard'), seat(2, 'far', 'mai', 'bot')], localControllerSeatId: 's1', viewerSeatId: 's1' });
      __dev.startRoster(); __dev.forceRun(true);
    }, id);
    await page.waitForTimeout(2500);
    const at = await page.evaluate(() => { __dev.teleportKai(0, 3.2); return __dev.state().kai.pos; });
    const [x, , z] = Array.isArray(at) ? at : [at.x, at.y, at.z];
    const X = 0, Z = 3.2;
    const cams = { front: [X, 1.0, Z - 2.6, X, .72, Z], quarter: [X + 1.7, 1.15, Z - 1.9, X, .72, Z], back: [X + .5, 1.3, Z + 2.6, X, .72, Z], face: [X + .22, 1.28, Z - .62, X, 1.2, Z], hair: [X - .35, 1.42, Z + .6, X, 1.24, Z] };
    for (const [name, c] of Object.entries(cams)) {
      await page.evaluate(c => { __dev.teleportKai(0, 3.2); __dev.lookFrom(...c); }, c);
      await page.waitForTimeout(250);
      await page.locator('canvas').first().screenshot({ path: `${dir}/${id}-${name}.jpeg`, type: 'jpeg', quality: 90 });
    }
    log.push([id, await page.evaluate(() => JSON.stringify(__dev.renderInfo()))]);
  }
  return log;
}
