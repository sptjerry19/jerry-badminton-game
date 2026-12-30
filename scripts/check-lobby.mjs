// Goes through every lobby screen in a real browser at six screen sizes: node scripts/check-lobby.mjs <game url> [folder for screenshots]
// PART=screens, ways, wardrobe, profile or match runs one part. The settings of check-common.mjs apply.
import { browser, checkAll, inspect, problems, ready, settled, shotOf, signIn, tap, url } from './check-common.mjs';

const parts = process.env.PART?.split(',') ?? ['screens', 'ways', 'wardrobe', 'profile', 'match'];
/** Screens by the keys that lead there from home, with the title they must show. */
const SCREENS = [['match', 'Tùy chỉnh trận', 'match'], ['bot', 'Chọn đối thủ', 'match', 'bot'], ['player', 'Vận động viên', 'player'], ['venue', 'Chọn sân', 'venue'], ['online', 'Chơi online', 'online'],
  ['training', 'Tập luyện', 'go/training'], ['social', 'Cộng đồng', 'go/social'], ['profile', 'Hồ sơ khách', 'go/profile'], ['rewards', 'Nhiệm vụ', 'go/profile', 'reward'],
  ['wardrobe', 'Tủ đồ', 'go/profile', 'kit'], ['shop', 'Cửa hàng', 'go/profile', 'shop'], ['profiles', 'Hồ sơ khách', 'go/profile', 'profiles'], ['academy', 'Học viện', 'go/training', 'academy'],
  ['settings-controls', 'Cài đặt', 'go/settings', 'tab/0'], ['settings-picture', 'Cài đặt', 'go/settings', 'tab/1'], ['settings-sound', 'Cài đặt', 'go/settings', 'tab/2'], ['settings-help', 'Cài đặt', 'go/settings', 'tab/3'],
  ['controls', 'Điều khiển', 'go/settings', 'tab/0', 'controls']];

async function check(size) { for (const part of parts) await run(part, size); }
async function run(part, [size, least]) {
  const [width, height] = size.split('x').map(Number), touch = width < 1000, say = text => problems.push(`${size} ${text}`);
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch }), page = await context.newPage();
  page.setDefaultTimeout(6000);
  page.on('pageerror', error => say(`error: ${error.message}`));
  await page.addInitScript(() => {
    const held = window.__held = new Set();
    navigator.getGamepads = () => window.__pad ? [{ id: 'Test pad', index: 0, mapping: 'standard', connected: true, timestamp: performance.now(), axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: held.has(i), touched: held.has(i), value: +held.has(i) })) }, null, null, null] : [null, null, null, null];
  });
  await page.goto(url, { waitUntil: 'commit' }); await ready(page);
  const shot = shotOf(page, size), go = key => tap(page, key), menu = page.locator('.jb-night:not([hidden])');
  const reach = wanted => page.waitForFunction(v => document.querySelector('[data-view]').dataset.view === v, wanted, { timeout: 20000 }).catch(async () => say(`expected view ${wanted}, got ${await page.evaluate(() => document.querySelector('[data-view]').dataset.view)}`));
  const title = () => menu.locator('.bar :is(h1,h2)').textContent(), fits = async name => { await settled(page); for (const text of await inspect(page, least)) say(`${name}: ${text}`); await shot(name); };
  const pressed = key => menu.locator(`[data-a="${key}"]`).getAttribute('aria-pressed'), foot = () => menu.locator('footer').innerText();
  const expect = async (what, found, wanted) => { if (!String(await found).includes(wanted)) say(`${what}: "${await found}", not "${wanted}"`); };
  const press = async button => { await page.evaluate(b => window.__held.add(b), button); await page.waitForTimeout(70); await page.evaluate(b => window.__held.delete(b), button); await page.waitForTimeout(90); };
  const PARTS = { screens, ways, wardrobe, profile, match };
  await page.waitForTimeout(600); await PARTS[part](); await context.close();

  async function screens() {
    await fits('home');
    for (const [name, wanted, ...keys] of SCREENS) {
      for (const key of keys) await go(key);
      await expect(name, title(), wanted); await fits(name);
      await go('go/home'); await menu.locator('.hero').waitFor();
    }
    // Each way back leads where the player came from, by the button and by Escape.
    await go('match'); await go('Thể thức/Đánh đôi'); await fits('doubles'); await go('bot'); await go('pick/jerry');
    await expect('after picking a rival', title(), 'Tùy chỉnh trận'); await expect('rival', menu.locator('[data-a=bot]').textContent(), 'Jerry');
    await go('mate'); await go('pick/jerry'); await expect('a taken mate', title(), 'Chọn đồng đội'); await go('pick/bona'); await expect('mate', menu.locator('[data-a=mate]').textContent(), 'Bona');
    await go('Độ khó/Khó'); await go('Điểm thắng/21 điểm'); await expect('summary', foot(), 'Đánh đôi · Khó · 21 điểm');
    await page.keyboard.press('Escape'); await expect('home', menu.locator('.hero').innerText(), '21 điểm');
    await go('next'); await expect('next character', menu.locator('.name').innerText(), 'MAI'); await go('prev');
  }
  /** Ways between the menus that once led astray. */
  async function ways() {
    const focused = () => page.evaluate(() => document.activeElement?.dataset.a ?? '');
    await go('go/profile'); await go('kit'); await go('go/profile'); await expect('profile from the wardrobe', title(), 'Hồ sơ khách');
    await menu.locator('[data-a=kit]').focus(); await page.keyboard.press('Enter'); await reach('wardrobe'); await page.keyboard.press('Escape'); await reach('main');
    if (await focused() !== 'kit') say(`the focus did not return to what opened the wardrobe (on "${await focused()}")`);
    await go('shop'); await go('go/settings'); await go('tab/0'); await go('controls'); await go('go/settings'); await go('done'); await expect('settings by way of the controls', title(), 'Cửa hàng');
    await go('back'); await go('mail'); await go('go/settings'); await go('done');
    if (await page.locator('.jb-rewards [data-key=tab-mails]').getAttribute('aria-pressed') !== 'true') say('the letters turned into another tab');
    await go('go/home');
    // A lost graphics context: the poster shows, and the arena when it is back.
    const has = name => page.waitForSelector('.jb-' + name, { state: 'attached', timeout: 5000 }).catch(() => say(`the lobby is not ${name} after its graphics were ${name === 'lit' ? 'back' : 'lost'}`));
    await page.evaluate(() => { const gl = document.querySelector('.night-stage canvas').getContext('webgl2'); window.__lose = gl.getExtension('WEBGL_lose_context'); window.__lose.loseContext(); });
    await has('fallback'); await go('next'); await page.waitForTimeout(400); if (await page.locator('.jb-lit').count()) say('a dead arena covers the poster');
    await page.evaluate(() => window.__lose.restoreContext()); await has('lit');
  }
  async function wardrobe() {
    // Wardrobe: what is owned is worn at once, what is not is only tried on.
    await go('go/profile'); await go('kit'); await go('item/shirt-b'); await go('item/shirt-c'); await expect('trial', foot(), 'đang mặc thử'); await fits('wardrobe-try');
    await go('undo'); if (await pressed('item/shirt-b') !== 'true') say('undo does not bring back what was worn');
    await go('back'); await expect('back from the wardrobe', title(), 'Hồ sơ khách');
    // Shop: leaving the question buys nothing, answering it does.
    await go('shop'); const purse = wanted => expect('purse', menu.locator('.over').textContent(), wanted);
    await purse('2.450'); await go('item/shirt-preview'); await go('buy'); await fits('shop-confirm');
    if (await page.evaluate(() => document.activeElement.textContent) !== 'Hủy') say('the question about buying does not start on Cancel');
    await go('close'); await purse('2.450'); await go('buy'); await go('yes'); await purse('1.600'); await expect('bought', foot(), 'Đã mua');
    await page.reload({ waitUntil: 'commit' }); await ready(page); await go('go/profile'); await go('kit'); if (await pressed('item/shirt-preview') !== 'true') say('the outfit was forgotten');
    if (size === '1366x768' || size === '320x640') await member({ page, go, say, fits, expect, purse, menu, title });
  }
  async function profile() {
    // The guest's new name and character reach the lobby.
    await go('go/profile'); await go('profiles'); const guest = page.locator('.jb-guest-profile');
    for (const index of [1, 2, 3, 0]) { await guest.locator('[role=tab]').nth(index).click(); await fits('profiles-' + index); }
    await guest.locator('input[type=text]').fill('Linh thử'); await guest.getByRole('button', { name: 'Đổi tên' }).click();
    await guest.locator('[role=tab]').nth(1).click(); await guest.locator('.jb-profile-character button').nth(1).click(); await guest.getByRole('button', { name: 'Lưu diện mạo và sân' }).click();
    // Settings: kept over a reload; a reset asks first.
    await go('go/settings'); await go('tab/1'); await go('Hiệu ứng sân/Tắt'); await go('done'); await expect('settings lead back', title(), 'Hồ sơ khách');
    await page.reload({ waitUntil: 'commit' }); await ready(page);
    await expect('name', page.locator('.jb-top .user').textContent(), 'Linh thử'); await expect('character', menu.locator('.name').innerText(), 'MAI');
    await go('go/settings'); await go('tab/1'); if (await pressed('Hiệu ứng sân/Tắt') !== 'true') say('the switched-off setting came back');
    await go('reset'); await fits('settings-reset'); await go('yes'); if (await pressed('Hiệu ứng sân/Bật') !== 'true') say('the reset changed nothing');
  }
  async function match() {
    // From a lesson to the court and back.
    await go('go/training'); await go('academy'); const academy = page.locator('.jb-academy'), official = academy.getByRole('button', { name: 'Bắt đầu bài chính thức' });
    await academy.locator('[data-lesson="2"]').click(); if (await official.isEnabled()) say('a locked lesson can be started');
    await academy.getByRole('button', { name: 'Thử / thử lại' }).click(); await reach('play');
    // A real Escape may only free the mouse, which pauses.
    await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }))); await reach('academy');
    await go('back'); await expect('back from the academy', title(), 'Tập luyện'); await go('go/home');
    if (touch) await go('play');
    else {
      // The pad alone must reach the start button and begin the match.
      await page.evaluate(() => { window.__pad = true; dispatchEvent(new Event('gamepadconnected')); });
      const onPlay = () => page.evaluate(() => document.activeElement?.dataset.a === 'play');
      for (const button of [13, 13, 14, 14, 14, 14, 14, 12, 12, 14, 12, 14]) { await press(button); if (await onPlay()) break; }
      if (!await onPlay()) say(`gamepad did not reach the start button (on "${await page.evaluate(() => document.activeElement?.textContent.trim())}")`);
      await press(0);
    }
    await reach('play'); await shot('court');
    if (await page.locator('.night-stage:not([hidden])').count()) say('the lobby arena is still there during the match');
    // Settings opened from a pause lead back to it.
    await page.keyboard.press('Escape'); await reach('pause'); await page.locator('.jb-menu:not([hidden])').getByRole('button', { name: 'Cài đặt' }).click(); await reach('settings');
    await fits('settings-paused');
    // Where a page cannot fill the screen (iPhone), the help must not end the match.
    if (touch) {
      await page.evaluate(() => { document.documentElement.requestFullscreen = undefined; }); await go('tab/1'); await menu.locator('.row [data-a=full]').click();
      await expect('fullscreen help', page.locator('dialog[open]').innerText(), 'Safari'); await go('close');
    }
    await go('done'); await reach('pause');
  }
}
/** What only somebody signed in has: coins, rewards and Jbam's own prices. */
async function member({ page, go, say, fits, expect, purse, menu, title }) {
  await signIn(page); await page.locator('.jb-top .user .jb-count:visible').waitFor({ timeout: 3000 }).catch(() => say('rewards to claim are not marked'));
  await go('go/profile'); await expect('member', title(), 'Hồ sơ'); await go('reward');
  const box = page.locator('.jb-rewards');
  for (const [tab, key, said] of [['quests', 'quest-daily', 'Đã nhận 50 xu.'], ['events', 'join-dong', 'Đã ghi danh.'], ['mails', 'mail-7', 'Đã nhận 100 xu.']]) {
    await box.locator(`[data-key=tab-${tab}]`).click(); await fits('member-' + tab); await box.locator(`[data-key=${key}]`).click();
    await box.getByText(said, { exact: true }).waitFor().catch(() => say(`${tab}: "${said}" was not shown`));
  }
  await go('back'); await go('shop'); await purse('2.600');
  if (await menu.locator('.tile').count() !== 2) say('the shop shows things Jbam does not sell');
  await go('item/racket-c'); await expect('too expensive', menu.locator('[data-a=buy]').textContent(), 'Thiếu xu'); if (await menu.locator('[data-a=buy]').isEnabled()) say('something too expensive can be bought');
  await go('item/shirt-preview'); await go('buy'); await go('yes'); await purse('1.750'); await go('go/home');
}
await checkAll(check, 'Lobby');
