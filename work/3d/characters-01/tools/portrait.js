async (page) => {
  await page.setViewportSize({ width: 512, height: 512 }); const bad = [];
  for (const id of ['kai', 'mai', 'jerry', 'bona', 'so10', 'so9', 'pewpew', 'xemesis']) {
    await page.goto(`http://localhost:5181/badminton/work/3d/characters-01/tools/portrait.html?model=models/${id === 'kai' ? 'athlete' : 'roster/' + id}.glb${id === 'xemesis' ? '&eye=1.13&dist=1.68' : ''}`);
    try { await page.waitForFunction(() => document.title === 'ready', null, { timeout: 15000 }); } catch (e) { bad.push(id); continue; }
    await page.screenshot({ path: `work/3d/characters-01/after/portraits/${id}.png` });
  }
  return ['done', ...bad];
}
