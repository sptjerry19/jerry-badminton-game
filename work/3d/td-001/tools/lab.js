async (page) => {
  await page.setViewportSize({ width: 1920, height: 760 }); const bad = [];
  for (const part of ['head', 'body']) for (const id of ['kai', 'jerry', 'mai', 'bona', 'so10', 'so9', 'pewpew', 'xemesis']) {
    await page.goto(`http://localhost:5181/badminton/work/3d/td-001/tools/lab.html?part=${part}&model=${id === 'kai' ? 'athlete' : 'roster/' + id}.glb&t=${Date.now()}`);
    try { await page.waitForFunction(() => document.title === 'ready', null, { timeout: 15000 }); } catch (e) { bad.push(id); continue; }
    await page.locator('canvas').screenshot({ path: `work/3d/td-001/lab/${part}-${id}.png` });
  }
  return ['done', ...bad];
}
