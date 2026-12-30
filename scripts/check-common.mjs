// What the browser checks of the menus share: the browser, the screen sizes, a signed-in member, and the look at every button.
// ONLY=1366x768,844x390 checks just those sizes. Set PLAYWRIGHT_MODULE to an installed playwright-core entrypoint, and CHROME=chrome to use the installed Chrome.
import { mkdirSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const [url = 'http://127.0.0.1:4173/badminton/', folder] = process.argv.slice(2);
if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname)) throw new Error('Use a local server');
const mod = process.env.PLAYWRIGHT_MODULE ?? 'playwright-core';
const { chromium } = await import(isAbsolute(mod) ? pathToFileURL(mod).href : mod);
export const browser = await chromium.launch({ channel: process.env.CHROME, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=gl'] });
if (folder) mkdirSync(folder, { recursive: true });
export const problems = [], SIZES = [['1920x1080', 44], ['1366x768', 44], ['844x390', 44], ['667x375', 44], ['390x844', 44], ['320x640', 44]].filter(([size]) => !process.env.ONLY || process.env.ONLY.split(',').includes(size));
if (!SIZES.length) throw new Error('ONLY names no known size');
export const shotOf = (page, size) => async name => { if (!folder) return; await page.waitForTimeout(300); await page.screenshot({ path: join(folder, `${size}-${name}.jpg`), type: 'jpeg', quality: 72 }); };

/** The arena behind the lobby is drawn. */
export const ready = page => page.waitForSelector('.jb-lit', { timeout: 25000, state: 'attached' });
/** Press a button of the open menu by its key. */
export const tap = (page, key) => page.locator(`.jb-night:not([hidden]) [data-a="${key}"]:visible`).first().click();

const part = value => Buffer.from(JSON.stringify(value)).toString('base64url');
/** A sign-in token as Jbam's, but signed by nobody. */
export const tokenOf = id => [part({}), part({ sub: id, iat: Date.now() / 1000 | 0, exp: Date.now() / 1000 + 86400 | 0 }), 'x'].join('.');
/** Answers as Jbam would to a member with one of everything to claim. `answer(path, method)` can give other data. */
export async function signIn(page, answer = () => undefined) {
  const now = Date.now(), at = ms => new Date(now + ms).toISOString(), day = 864e5;
  const user = { id: 1, name: 'Người thử', email: 'thu@example.test', member: { avatar: null } };
  const wallet = { now: at(0), balance: 2450, xp: 40, level: 1, items: [], outfit: null, catalogue: { version: 1, prices: { 'shirt-preview': 850, 'racket-c': 9000 } },
    quests: [['daily', 1, 1, 50], ['weekly', 2, 5, 200]].map(([id, wins, goal, coins]) => ({ id, wins, goal, coins, resetsAt: at(day), claimed: false })),
    mails: [{ id: 7, title: 'Quà khai mạc', body: 'Chúc bạn chơi vui.', coins: 100, sentAt: at(-day), claimed: false }, { id: 6, title: 'Bảo trì', body: 'Máy chủ nghỉ từ 2 giờ đến 3 giờ sáng.', coins: 0, sentAt: at(-2 * day), claimed: false }],
    events: [{ id: 'dong', title: 'Giải mùa đông', text: 'Thắng ba trận online.', opensAt: at(-day), closesAt: at(day), joined: false }, { id: 'xuan', title: 'Hội xuân', text: 'Đánh đôi cùng bạn bè.', opensAt: at(day), closesAt: at(2 * day), joined: false }] };
  await page.context().route(target => target.pathname.startsWith('/api/'), route => {
    const path = new URL(route.request().url()).pathname.replace('/api', '');
    if (path.includes('/quests/')) { wallet.quests[0].claimed = true; wallet.balance += 50; }
    if (path.includes('/mails/')) { wallet.mails[0].claimed = true; wallet.balance += 100; }
    if (path.endsWith('/purchases')) { const { item, price } = route.request().postDataJSON(); wallet.items.push(item); wallet.balance -= price; }
    if (path.endsWith('/join')) wallet.events[0].joined = true;
    const data = answer(path, route.request().method()) ?? (path.startsWith('/badminton/') ? wallet : path === '/me/game-progress' ? { version: 0, data: null } : path.startsWith('/me') ? user : path.includes('/people/') ? { data: [], has_more: false } : []);
    return route.fulfill({ json: { success: true, message: '', data } });
  });
  await page.evaluate(([token, user]) => { localStorage.setItem('bm_token', token); localStorage.setItem('bm_user', user); }, [tokenOf(1), JSON.stringify(user)]);
  await page.reload({ waitUntil: 'commit' });
  await ready(page);
}

/** Wait for what slides in, but not for what never ends. */
export const settled = page => page.evaluate(() => Promise.race([new Promise(done => setTimeout(done, 1200)), Promise.allSettled(document.getAnimations().filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished))]).then(() => {}));
/** Buttons too small, cut off, covered, or outside the screen. Lists that scroll may go on below or beside it. */
export const inspect = (page, least, scope = '.jb-night:not([hidden])') => page.evaluate(([least, scope]) => {
  const out = [], wide = document.documentElement.scrollWidth - innerWidth, modal = document.querySelector('dialog[open]');
  if (wide > 0) out.push(`page is ${wide}px too wide`);
  const scrolls = b => { for (let e = b.parentElement; e; e = e.parentElement) if (/auto|scroll/.test(getComputedStyle(e).overflow) && (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1)) return true; return false; };
  for (const b of document.querySelector(scope).querySelectorAll('button')) {
    if (!b.checkVisibility({ visibilityProperty: true }) || modal && !modal.contains(b)) continue;
    const r = b.getBoundingClientRect(), name = (b.getAttribute('aria-label') || b.textContent).trim().slice(0, 28);
    if (innerWidth < 1000 && (r.height < least - .5 || r.width < least - .5)) out.push(`${name}: ${Math.round(r.width)}x${Math.round(r.height)}`);
    // The contents themselves: the light that sweeps over a pressed button reaches past its edge.
    const words = document.createRange(); words.selectNodeContents(b); const w = words.getBoundingClientRect();
    if (w.left < r.left - 2 || w.right > r.right + 2) out.push(`${name}: text cut off`);
    if (scrolls(b)) continue;
    if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) out.push(`${name}: outside the screen`);
    else if (!b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) out.push(`${name}: covered`);
  }
  return out;
}, [least, scope]);

/** One size at a time: several WebGL pages at once make each other time out. */
export async function checkAll(check, name) {
  try { for (const size of SIZES) await check(size).catch(error => problems.push(`${size[0]} stopped: ${error.message.split('\n').slice(0, 4).join(' ')}`)); } finally { await browser.close(); }
  console.log(problems.length ? problems.join('\n') : `${name} OK at ${SIZES.map(size => size[0]).join(', ')}`);
  process.exitCode = problems.length ? 1 : 0;
}
