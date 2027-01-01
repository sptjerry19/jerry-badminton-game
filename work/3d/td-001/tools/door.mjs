import { pathToFileURL } from 'node:url';
import { jbamStack } from '../../../../scripts/jbam-stack.mjs'; import { frontDoor } from '../../../../scripts/jbam-play.mjs';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE)), stack = await jbamStack({ backend: process.env.JBAM_BACKEND, root: process.cwd(), users: ['A'], workers: 1 });
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
for (const [name, url] of [['direct', stack.url], ['door', (await frontDoor(stack.url)).url], ['direct2', stack.url]]) {
  const p = await (await b.newContext()).newPage(), open = new Map(), t = Date.now(); let n = 0;
  p.on('request', r => { n++; open.set(r.url(), Date.now() - t); }); for (const e of ['requestfinished', 'requestfailed']) p.on(e, r => open.delete(r.url()));
  await p.goto(url, { timeout: 15000 }).catch(e => console.log(e.message.slice(0, 50))); console.log(name, 'load', Date.now() - t, 'requests', n, [...open].slice(0, 6)); await p.close();
}
await b.close(); await stack.stop(); process.exit(0);
