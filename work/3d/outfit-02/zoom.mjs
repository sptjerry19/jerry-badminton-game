// node zoom.mjs [h=.75] [far=2.3] <id…> → lab/zoom-<id>.jpg
import { pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE)), b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
const o = {}, ids = process.argv.slice(2).filter(a => { const m = /^(h|far|tag)=(.+)/.exec(a); if (m) o[m[1]] = m[2]; return !m; });
await Promise.all(ids.map(async arg => { const [id, shirt = ''] = arg.split(':'), p = await (await b.newContext({ viewport: { width: 1890, height: 1800 }, serviceWorkers: 'block' })).newPage(); p.on('pageerror', e => console.log(id, String(e)));
  await p.goto(`http://localhost:5181/badminton/work/3d/outfit-02/zoom.html?h=${o.h ?? .75}&far=${o.far ?? 2.3}&shirt=${shirt}&model=${id === 'kai' ? 'athlete' : 'roster/' + id}.glb`); await p.waitForFunction(() => document.title === 'ready', null, { timeout: 25000 }); await p.locator('canvas').screenshot({ type: 'jpeg', quality: 90, path: `work/3d/outfit-02/lab/zoom-${id}${shirt}${o.tag ?? ''}.jpg` }); }));
await b.close();
