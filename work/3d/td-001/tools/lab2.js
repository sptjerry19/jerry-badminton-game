async (page) => {
  await page.setViewportSize({ width: 1920, height: 760 });
  for (const id of ['kai', 'mai', 'pewpew']) {
    await page.goto(`http://localhost:5181/badminton/work/3d/td-001/tools/lab.html?part=body&model=${id === 'kai' ? 'athlete' : 'roster/' + id}.glb&t=${Date.now()}`);
    await page.waitForFunction(() => document.title === 'ready', null, { timeout: 15000 });
    await page.locator('canvas').screenshot({ path: `work/3d/td-001/lab/body-${id}.png` });
  }
}
