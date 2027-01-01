import { pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE)), b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all([0, 1, 2].map(async side => { const p = await b.newPage({ viewport: { width: 1890, height: 1800 } }); if (!side) p.on('console', m => console.log(m.text().slice(0, 120)));
  await p.goto(`http://localhost:5181/badminton/work/3d/outfit-02/dbg.html?side=${side}&fov=8&h=.5&x=-.12&far=2.3&model=roster/bona.glb`); await p.waitForFunction(() => document.title === 'ready', null, { timeout: 25000 }); await p.locator('canvas').screenshot({ path: `work/3d/outfit-02/lab/dbg${side}.png`, clip: undefined }); }));
await b.close();
