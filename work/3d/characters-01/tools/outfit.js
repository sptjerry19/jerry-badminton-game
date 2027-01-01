async (page) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message)); await page.setViewportSize({ width: 1600, height: 1200 });
  await page.goto('http://localhost:5181/badminton/work/3d/characters-01/tools/outfit.html');
  try { await page.waitForFunction(() => document.title === 'ready', null, { timeout: 20000 }); } catch (e) { return ['failed', ...errors]; }
  await page.screenshot({ path: 'work/3d/characters-01/after/outfits.png' });
  return [await page.evaluate(() => window.__ready), ...errors];
}
