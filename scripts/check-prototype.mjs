// Holds the lobby against prototypes/night-arena, element by element: node scripts/check-prototype.mjs <game url> [folder for screenshots]
// Build the prototype first (node prototypes/night-arena/build.mjs). The settings of check-common.mjs apply.
import { pathToFileURL } from 'node:url';
import { browser, checkAll, problems, ready, shotOf, tap, url } from './check-common.mjs';

const PROTOTYPE = pathToFileURL('prototypes/night-arena/dist/Jerry-UX.html').href;
/** Prototype screens by the keys that lead there, and those of the game where they differ. */
const SCREENS = [['home', []], ['match', ['match']], ['bot', ['match', 'bot']], ['player', ['player']], ['kit', ['player', 'kit']], ['venue', ['venue']], ['online', ['online']],
  ['training', ['tab/training'], ['go/training']], ['social', ['tab/social'], ['go/social']], ['profile', ['profile'], ['go/profile']],
  ['settings', ['settings'], ['go/settings']], ['picture', ['settings', 'set/cat/1'], ['go/settings', 'tab/1']], ['sound', ['settings', 'set/cat/2'], ['go/settings', 'tab/2']]];
/** Parts on both sides. The game has more athletes, courts, clothes and settings, so of a list only the first ones count. */
const PARTS = [['header', 'header', '.jb-top'], ['logo', 'header .brand svg'], ['places', 'header nav button', '.jb-top nav button'], ['tools', 'header .icon', '.jb-top .icon'], ['user', 'header .user', '.jb-top .user'],
  ['tag', '.tag'], ['headline', '.hero h1'], ['facts', '.meta'], ['start', '.actions .primary'], ['adjust', '.actions .secondary'], ['online', '.hero .online'], ['court', '.world'], ['name', '.name strong'], ['arrows', '.name .icon'],
  ['back', '.bar .icon'], ['title', '.bar h2'], ['over', '.bar .over'], ['tabs', '.tabs button', '.tabs button', 'kit'], ['rows', '.row', '.row'], ['row title', '.row b'], ['choice', '.seg'], ['option', '.seg button'], ['slider', '.slider'],
  ['tiles', '.tile', '.tile', 'kit'], ['aside', 'aside button', '.layout aside button:not([hidden])'], ['topic', '.info h3'], ['topic button', '.info .primary'], ['footer', '.panel footer'], ['footer note', '.panel footer .muted'], ['footer button', '.panel footer button:last-child']];
/** Differences on purpose, on the narrowest phone: the face is 44 px wide to be easy to hit, and "Học viện" next to "Tự do" needs two lines. */
const MEANT = ['320x640 tools 1', '320x640 tiles 5'];
const STYLES = ['color', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'textTransform', 'borderRadius', 'borderTopWidth', 'clipPath', 'opacity'];
const read = (page, side) => page.evaluate(([parts, styles, side]) => Object.fromEntries(parts.map(([name, a, b]) => [name, [...document.querySelectorAll(side ? `.jb-night:not([hidden]) ${b ?? a}`.replace('header .brand', '.jb-top .brand') : a)]
  .filter(e => e.checkVisibility()).map(e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return { text: e.textContent.trim(), box: [r.x, r.y, r.width, r.height].map(n => Math.round(n)), style: Object.fromEntries(styles.map(k => [k, s[k].replaceAll('"', '').replaceAll("'", '')])) }; })])), [PARTS, STYLES, side]);

async function check([size]) {
  const [width, height] = size.split('x').map(Number), touch = width < 1000, options = { viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' };
  const open = async (address, lit) => { const page = await (await browser.newContext(options)).newPage(); page.setDefaultTimeout(6000); 
    // The prototype says that ranked play is not open yet; here the server says so.
    await page.route('**/badminton/ws', route => route.fulfill({ json: { off: ['ranked'] } })); await page.route('**/api/me', route => route.fulfill({ status: 401, json: {} }));
    await page.goto(address, { waitUntil: 'commit' }); await lit(page); await page.mouse.move(1, height - 1); return page; };
  const seen = [];
  // One after the other: two arenas at once are too much for a small computer.
  for (const side of [0, 1]) {
    const page = await open(side ? url : PROTOTYPE, side ? ready : p => p.waitForSelector('body.lit', { timeout: 25000 })), shot = shotOf(page, size + (side ? '-game' : '-prototype'));
    // It also starts with "Vừa" chosen, the game with "Cao".
    if (side) { await tap(page, 'go/settings'); await tap(page, 'tab/1'); await tap(page, 'Độ phân giải/Vừa'); await tap(page, 'tab/0'); await tap(page, 'go/home'); }
    const go = key => side ? tap(page, key) : page.locator(`[data-a="${key}"]:visible`).first().click(), found = seen[side] = {};
    for (const [name, a, b = a] of SCREENS) {
      for (const key of side ? b : a) await go(key);
      await page.mouse.move(1, height - 1); await page.waitForTimeout(350); found[name] = await read(page, side); await shot(name);
      if (name !== 'home') await go(side ? 'go/home' : 'tab/home');
    }
    await page.context().close();
  }
  for (const [screen] of SCREENS) for (const [part, , , skip] of PARTS) {
    const [a, b] = seen.map(s => s[screen][part]), where = `${size} ${screen}, ${part}`;
    if (skip === screen || !a.length && !b.length) continue;
    if (!a.length !== !b.length) { problems.push(`${where}: ${a.length} in the prototype, ${b.length} in the game`); continue; }
    a.slice(0, b.length).forEach((want, i) => {
      const got = b[i], same = want.text === got.text;
      for (const key of STYLES) if (want.style[key] !== got.style[key]) problems.push(`${where} ${i + 1}: ${key} ${got.style[key]}, not ${want.style[key]}`);
      // Other words are as wide as they are; the place and the height still count.
      const off = [0, 1, 2, 3].filter(k => (same || k === 1 || k === 3) && Math.abs(want.box[k] - got.box[k]) > 1);
      if (off.length && !MEANT.includes(`${size} ${part} ${i + 1}`)) problems.push(`${where} ${i + 1} "${got.text.slice(0, 20)}": at ${got.box}, not ${want.box}`);
    });
  }
}
await checkAll(check, 'Prototype comparison');
