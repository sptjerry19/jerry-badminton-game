// Takes the pictures of players and courts again, from the running game: node scripts/shoot-previews.mjs [http://localhost:5181/badminton/] [name…]
// Names: a player id, a court id, `overview` (docs/jerry-court.png), `loading` (the picture of the loading screen and lobby) or `model` (docs/jerry-court.glb); none means all of them.
// Needs `npm run dev`. PLAYWRIGHT_MODULE and CHROME work as in check-common.mjs.
import { writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [url = 'http://localhost:5181/badminton/', ...only] = process.argv.slice(2), root = fileURLToPath(new URL('..', import.meta.url));
if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname)) throw new Error('Use a local server');
const PLAYERS = ['kai', 'mai', 'jerry', 'bona', 'so10', 'so9', 'pewpew', 'xemesis'];
const COURTS = ['jerry-outdoor', 'school-court', 'sunset-park', 'rooftop-court', 'training-center', 'professional-arena', 'night-stadium', 'championship-arena'];
/** Where the pictures are taken from, in court metres. Worked out from the lines of the first pictures, whose cameras nobody wrote down. */
const MENU = { eye: [4.58, 3.55, 8.82], to: [-1.28, .8, -3.78], fov: 54.1, size: [480, 300], scale: 3 };
const OVERVIEW = { eye: [8.98, 8.2, 15.03], to: [.31, .8, 0], fov: 48.2, size: [1440, 818], scale: 1 };
const wanted = name => !only.length || only.includes(name);

const mod = process.env.PLAYWRIGHT_MODULE ?? 'playwright-core', { chromium } = await import(isAbsolute(mod) ? pathToFileURL(mod).href : mod);
const browser = await chromium.launch({ channel: process.env.CHROME, args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
const context = await browser.newContext(), problems = [];
/** Shrink a screenshot in the browser, which can write WebP. */
async function save(page, png, [w, h], file) {
  const data = await page.evaluate(async ([src, w, h, type]) => {
    const image = await createImageBitmap(await (await fetch(src)).blob(), { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }), canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    canvas.getContext('2d').drawImage(image, 0, 0); return canvas.toDataURL(type, .86);
  }, ['data:image/png;base64,' + png.toString('base64'), w, h, file.endsWith('.webp') ? 'image/webp' : 'image/png']);
  writeFileSync(join(root, file), Buffer.from(data.split(',')[1], 'base64')); console.log(file);
}

for (const id of PLAYERS.filter(wanted)) {
  const page = await context.newPage(); page.on('pageerror', e => problems.push(`${id}: ${e}`)); await page.setViewportSize({ width: 512, height: 512 });
  // The helmet hides a face seen from above, and its wearer is shorter.
  await page.goto(`${url}scripts/roster-portrait.html?model=models/${id === 'kai' ? 'athlete' : 'roster/' + id}.glb${id === 'xemesis' ? '&eye=1.07&dist=1.36' : ''}`);
  await page.waitForFunction(() => document.title === 'ready', null, { timeout: 30000 });
  await save(page, await page.screenshot(), [512, 512], `public/models/roster/${id}.webp`); await page.close();
}

const courts = COURTS.filter(wanted), shots = [...courts.map(id => [id, MENU, `public/courts/${id}.webp`]), ...(wanted('overview') ? [['jerry-outdoor', OVERVIEW, 'docs/jerry-court.png']] : [])];
if (shots.length) {
  const page = await context.newPage(); page.on('pageerror', e => problems.push(String(e)));
  // The scene is reached through the game itself, which the page keeps to itself.
  await page.route('**/src/main.ts*', async route => { const answer = await route.fetch(), body = (await answer.text()).replace('new Game(canvas, renderer).start()', '(globalThis.__game = new Game(canvas, renderer)).start()'); await route.fulfill({ response: answer, body }); });
  await page.goto(url); await page.waitForFunction(() => globalThis.__game && globalThis.__dev, null, { timeout: 30000 }); await page.waitForSelector('.jb-lit', { state: 'attached', timeout: 60000 });
  await page.addStyleTag({ content: 'body > :not(#game, :has(#game)), #app > :not(#game) { visibility: hidden !important } #game { visibility: visible !important }' });
  for (const [court, view, file] of shots) {
    const scale = view.scale; await page.setViewportSize({ width: view.size[0] * scale, height: view.size[1] * scale });
    await page.evaluate(court => {
      const seat = (n, side, characterId, inputSource) => ({ id: 's' + n, teamId: side === 'near' ? 'A' : 'B', side, characterId, displayName: characterId === 'kai' ? 'Kai' : 'Mai', inputSource });
      __dev.forceRun(true); __dev.setRoster({ seats: [seat(1, 'near', 'kai', 'keyboard'), seat(2, 'far', 'mai', 'bot')], localControllerSeatId: 's1', viewerSeatId: 's1' }); __dev.startRoster();
      if (!__game.openCourt(court)) throw new Error('No court ' + court); __game.courtScene.switchTo(court); __game.applyGraphics(); __dev.teleportKai(0, 2.45);
    }, court);
    await page.waitForLoadState('networkidle'); await page.waitForTimeout(2500);
    await page.evaluate(({ eye, to, fov }) => { __dev.lookFrom(...eye, ...to); __game.camera.fov = fov; __game.camera.updateProjectionMatrix(); }, view); await page.waitForTimeout(400);
    await save(page, await page.screenshot(), view.size, file);
  }
  await page.close();
}
if (wanted('loading')) {
  // Without motion the lobby always stands at the same moment. Twice the pixels give smooth edges.
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce' }); page.on('pageerror', e => problems.push(`loading: ${e}`));
  await page.goto(url, { waitUntil: 'commit' }); await page.waitForSelector('.jb-lit', { state: 'attached', timeout: 60000 }); await page.waitForLoadState('networkidle');
  await page.addStyleTag({ content: 'body * { visibility: hidden !important } .night-stage canvas { visibility: visible !important }' });
  await page.evaluate(async () => { (await import(new URL('src/game/GameConfig.ts', location.href).href)).config.graphics.preset = 'high'; dispatchEvent(new Event('resize')); });
  await page.waitForFunction(() => { const c = document.querySelector('.night-stage canvas'); return c.width > 1600 && getComputedStyle(c).opacity === '1'; }); await page.waitForTimeout(1500);
  await save(page, await page.screenshot(), [1600, 900], 'public/ui/night-poster.webp'); await page.close();
}
if (wanted('model')) {
  const page = await context.newPage(); page.on('pageerror', e => problems.push(String(e))); await page.goto(`${url}scripts/export-court.html`);
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('#export')]); await file.saveAs(join(root, 'docs/jerry-court.glb')); console.log('docs/jerry-court.glb');
}
await browser.close();
if (problems.length) { console.error(problems.join('\n')); process.exitCode = 1; }
