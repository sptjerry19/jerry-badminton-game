// C08-04: đi mọi menu bằng D-pad ở hai cỡ màn hình. node menu.mjs
import { readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { desktop, out, phone, withBrowser } from './harness.mjs';
const { users } = JSON.parse(readFileSync(process.env.STACK)), log = { problems: [], screens: [] }, only = process.argv[2];
/** Trong trang: từ nút đang chọn, thử cả bốn hướng ở từng nút tới được. Danh sách nút lấy độc lập với code của game. */
async function crawl() {
  const root = document.querySelector('.ui') ?? document.body, box = e => (e.matches('input[type=radio],input[type=checkbox]') ? e.closest('label') ?? e : e), name = e => ((e.ariaLabel || e.closest('label')?.textContent || e.textContent || e.title || e.placeholder || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 40)) + (e.type ? ` [${e.type}]` : '');
  const top = e => { const b = box(e).getBoundingClientRect(), hit = document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2); return Boolean(hit && (box(e).contains(hit) || hit.closest('label')?.contains(e))); };
  const start = document.activeElement, all = [...root.querySelectorAll('button,select,a[href],input:not([type=hidden]),textarea,summary')].filter(e => !e.disabled && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && box(e).getBoundingClientRect().width).filter(e => { box(e).scrollIntoView({ block: 'nearest' }); return top(e); });
  const view = __g.view, reached = new Set([start]), queue = [start], bad = []; let presses = 0;
  while (queue.length) {
    const from = queue.shift();
    for (const way of ['down', 'right', 'up', 'left']) {
      if ((way === 'left' || way === 'right') && from.matches('select,input[type=range]')) continue;
      if (document.activeElement !== from) { from.focus({ preventScroll: true }); box(from).scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
      await __press(way, 1); presses++; const at = document.activeElement; if (__g.view !== view) return { left: `rời màn vì bấm ${way} ở ${name(from)}` };
      if (at === document.body || !top(at)) bad.push(`${name(from)} ${way} → ${name(at)}: không nhìn thấy`);
      else if (getComputedStyle(at).outlineStyle === 'none' && getComputedStyle(box(at)).outlineStyle === 'none') bad.push(`${name(at)}: không có viền chọn`);
      if (!reached.has(at)) { reached.add(at); queue.push(at); }
    }
  }
  return { start: name(start), controls: all.length, reached: reached.size, presses, missing: all.filter(e => e.isConnected && !reached.has(e)).map(name), bad: [...new Set(bad)] };
}
const state = p => p.evaluate(() => `${__g.view}${document.querySelector('dialog[open]') ? '+hộp thoại' : ''}${[...document.querySelectorAll('.jb-community-drawer')].some(e => e.checkVisibility()) ? '+ngăn' : ''}`);
const click = (p, name) => p.walk(p.button(name));
/** Cách tới từng màn, chỉ bằng tay cầm; và màn đúng ra phải thấy sau một lần bấm B. */
const screens = {
  sanh: { go: async p => p.press('down') },
  'chon-tran': { inside: 'dialog', go: p => p.choose('.jb-play-entry'), back: 'main' },
  'cai-dat': { go: p => p.choose('.jb-settings-link'), back: 'main', tabs: '.jb-config nav button' },
  'ho-so': { go: p => p.choose('.jb-profile'), back: 'main' },
  'trang-bi': { go: async p => { await p.choose(p.button('Trang bị')); await p.waitForSelector('.jb-wardrobe[data-ready=true]'); }, back: 'main' },
  'cua-hang': { inside: ':not(.jb-checkout *)', go: async p => { await p.choose(p.button('Cửa hàng')); await p.waitForSelector('.jb-wardrobe[data-ready=true]'); }, back: 'main' },
  'chon-san': { go: p => p.choose('.jb-court'), back: 'main' },
  'khu-online': { go: async p => { await p.choose('.jb-hub-open'); await p.view('hub'); await p.waitForTimeout(1500); }, back: 'main', who: users.Mai },
  'ban-be': { go: async p => { await p.choose('.jb-friends'); await p.waitForTimeout(1500); }, back: 'main', inside: '.jb-community-drawer', who: users.Mai },
  'dieu-khien': { go: async p => { await p.choose(p.locator('.jb-dock button', { hasText: 'Tập luyện' })); await p.waitForTimeout(400); await p.choose(p.button('Điều khiển')); await p.view('controls'); }, back: 'main' },
  'hoc-vien': { go: async p => { await p.choose('.jb-profile'); await p.view('profiles'); await p.choose(p.button('Học viện')); await p.view('academy'); }, back: 'profiles' },
  'choi-online': { go: async p => { await p.choose('.jb-play-entry'); await p.waitForTimeout(300); await p.walk('dialog .jb-mode select'); await p.press('right'); await p.choose('dialog .jb-match .jb-primary'); await p.view('online'); await p.waitForTimeout(1200); }, back: 'main', who: users.Linh },
  'tam-dung': { go: async p => { await p.choose('.jb-play-entry'); await p.waitForTimeout(300); await p.choose('dialog .jb-match .jb-primary'); await p.view('play'); await p.waitForTimeout(600); await p.press('start'); await p.view('pause'); }, back: 'play' },
};
await withBrowser(async open => {
  const jobs = Object.entries(screens).filter(([n]) => !only || only.split(',').includes(n)).flatMap(([name, s]) => [['1366x768', desktop], ['844x390', phone]].map(([size, o]) => ({ name, s, size, o })));
  const work = async () => { for (let job; (job = jobs.shift());) {
    const { name, s, size, o } = job, row = { name, size }; log.screens.push(row); let p;
    try {
      p = await open({ ...o, who: s.who }); await p.press('down'); await s.go(p); await p.waitForTimeout(500); if (await p.evaluate(() => !document.activeElement.matches('button,select,input,a'))) row.focusLost = await p.at();
      if (s.inside && !await p.evaluate(q => q.startsWith(':') ? document.activeElement.matches(q) : Boolean(document.activeElement.closest(q)), s.inside)) log.problems.push(`${name} ${size}: mở ra đứng ở "${await p.at()}"`); await p.shot(`menu-${name}-${size}`); Object.assign(row, await p.evaluate(crawl)); if (row.left) throw new Error(row.left);
      if (row.missing.length) log.problems.push(`${name} ${size}: không tới được ${row.missing.join(' | ')}`); if (row.bad.length) log.problems.push(`${name} ${size}: ${row.bad.join(' | ')}`);
      if (s.back) { row.from = await state(p); await p.press('b'); await p.waitForTimeout(400); row.back = await state(p); if (row.back !== s.back) log.problems.push(`${name} ${size}: B từ ${row.from} về ${row.back}, đúng ra ${s.back}`); }
      if (p.errors.length) log.problems.push(`${name} ${size}: lỗi trang ${p.errors}`);
    } catch (e) { log.problems.push(`${name} ${size}: ${e.message.split('\n')[0]}`); await p?.shot(`menu-${name}-${size}-loi`).catch(() => {}); }
    await p?.context().close(); console.log(JSON.stringify(row));
  } };
  await Promise.all([work(), work(), work(), work()]);
});
await writeFile(out(process.env.REPORT ?? 'menu.json'), JSON.stringify(log, null, 1) + '\n'); console.log(JSON.stringify(log.problems, null, 1)); if (log.problems.length) process.exitCode = 1;
