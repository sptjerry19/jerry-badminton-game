// Close look at the trial build in the game's light. Set globalThis.__ids for other characters.
async (page) => {
  const out = 'work/3d/characters-01/after/sheet', w = 'work/3d/characters-01/export/', errors = [];
  await page.setViewportSize({ width: 1600, height: 1000 });
  for (const id of ['kai', 'mai', 'jerry', 'bona', 'so10', 'so9', 'pewpew', 'xemesis']) {
    await page.goto(`http://localhost:5181/badminton/work/3d/characters-01/tools/poses.html?view=sheet&model=${w}${id === 'kai' ? 'athlete' : 'roster/' + id}.glb${id === 'mai' ? '&left' : ''}`);
    try { await page.waitForFunction(() => document.title === 'ready', null, { timeout: 15000 }); } catch (e) { errors.push(id + e.message); continue; }
    await page.screenshot({ path: `${out}/${id}.jpeg`, type: 'jpeg', quality: 90 });
  }
  return ['done', ...errors];
}
