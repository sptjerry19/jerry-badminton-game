// Close pictures of the shirt from behind in five poses: node close.mjs <id…> → lab/front-<id>.png
import { pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE)), b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all(process.argv.slice(2).map(async arg => { const [id, shirt = ''] = arg.split(':'); const p = await (await b.newContext({ viewport: { width: 1900, height: 960 }, serviceWorkers: 'block' })).newPage(); p.on('console', m => m.text().includes('wearMs') && console.log(id, m.text())); p.on('pageerror', e => console.log(id, String(e)));
  await p.goto(`http://localhost:5181/badminton/work/3d/td-001/tools/poses.html?shirt=${shirt}&model=${id === 'kai' ? 'athlete' : 'roster/' + id}.glb`); await p.waitForFunction(() => document.title === 'ready', null, { timeout: 25000 }); await p.locator('canvas').screenshot({ path: `work/3d/outfit-02/lab/front-${id}${shirt}.png` }); }));
await b.close();
