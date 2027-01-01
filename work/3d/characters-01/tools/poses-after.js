// Pose sheets of the trial build, same cameras as poses.js.
async (page) => {
  const out = 'work/3d/characters-01/after/poses', errors = [], w = 'work/3d/characters-01/export/';
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  for (const [id, model] of [['kai', 'athlete.glb'], ['mai', 'roster/mai.glb&left']])
    for (const [tag, extra] of [['quarter', '&view=quarter'], ['back', '&view=back'], ['front', '&view=front']]) {
      await page.goto(`http://localhost:5181/badminton/work/3d/characters-01/tools/poses.html?model=${w}${model}${extra}`);
      try { await page.waitForFunction(() => document.title === 'ready', null, { timeout: 15000 }); } catch (e) { return ['failed', id, tag, ...errors]; }
      await page.screenshot({ path: `${out}/${id}-${tag}.jpeg`, type: 'jpeg', quality: 90 });
    }
  return ['ok', ...errors];
}
