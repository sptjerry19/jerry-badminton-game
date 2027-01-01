import { readFileSync } from 'node:fs'; import { pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE)), b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
const src = readFileSync('work/3d/td-001/tools/shoot-after.js', 'utf8').replace(/^\s*\/\/.*\n/, '');
await Promise.all([["'kai', 'mai', 'jerry', 'bona'"], ["'so10', 'so9', 'pewpew', 'xemesis'"]].map(async ([ids]) => { const fn = eval('(' + src.replace(/\[\s*'kai'[^\]]*\]/, `[${ids}]`) + ')'); const p = await (await b.newContext({ serviceWorkers: 'block' })).newPage(); console.log(JSON.stringify(await fn(p))); })); await b.close();
