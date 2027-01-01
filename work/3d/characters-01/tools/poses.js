// Pose sheets of the models listed, from the game's own loader. Edit `out` and `models` per run.
async (page) => {
  const out = 'work/3d/characters-01/baseline/poses', errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  for (const [id, model] of [['kai', 'models/athlete.glb'], ['mai', 'models/roster/mai.glb'], ['xemesis', 'models/roster/xemesis.glb']])
    for (const [tag, extra] of [['quarter', '&view=quarter'], ['back', '&view=back'], ['clay', '&view=quarter&clay=1']]) {
      await page.goto(`http://localhost:5181/badminton/work/3d/characters-01/tools/poses.html?model=${model}${extra}`);
      try { await page.waitForFunction(() => document.title === 'ready', null, { timeout: 15000 }); } catch (e) { return ['failed', id, tag, ...errors]; }
      await page.screenshot({ path: `${out}/${id}-${tag}.jpeg`, type: 'jpeg', quality: 90 });
    }
  return ['ok', ...errors];
}
