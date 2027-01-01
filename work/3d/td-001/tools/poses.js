async (page) => {
  await page.setViewportSize({ width: 1900, height: 960 }); const bad = []; page.on('pageerror', e => bad.push(String(e)));
  for (const [id, gear] of [['kai', 0], ['mai', 1], ['bona', 1], ['pewpew', 1], ['so9', 0]]) {
    await page.goto(`http://localhost:5181/badminton/work/3d/td-001/tools/poses.html?${gear ? 'gear=1&' : ''}model=${id === 'kai' ? 'athlete' : 'roster/' + id}.glb&t=${Date.now()}`);
    try { await page.waitForFunction(() => document.title === 'ready', null, { timeout: 15000 }); } catch (e) { bad.push(id); continue; }
    await page.locator('canvas').screenshot({ path: `work/3d/td-001/lab/poses-${id}.png` });
  }
  return bad;
}
