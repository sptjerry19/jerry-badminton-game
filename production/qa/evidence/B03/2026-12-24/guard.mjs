// B03-04: node guard.mjs <locked|mouse|keys|touch>. Mục khóa và xác nhận hai lần liên tiếp.
import { writeFile } from 'node:fs/promises';
import { withGame, out, world, openPlay } from './harness.mjs';
const touchOptions = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, desktop = { viewport: { width: 1280, height: 720 } };
const part = process.argv[2], cases = { locked: [], mouse: [['mouse', 0], ['mouse', 120]], keys: [['Enter', 0], ['Enter', 120], ['Space', 120]], touch: [['touch', 0], ['touch', 120]] }[part];
await withGame(async (open, browser) => {
  const locked = [], doubles = [];
  for (const input of part === 'locked' ? ['keyboard', 'touch'] : []) {
    const p = await open(input === 'touch' ? touchOptions : desktop); await p.waitForTimeout(500);
    const items = await p.evaluate(() => [...document.querySelectorAll('.jb-home button:disabled, .jb-home option:disabled')].map(e => ({ tag: e.tagName, text: e.textContent.trim(), title: e.title, ariaLabel: e.ariaLabel, describedBy: e.getAttribute('aria-describedby') })));
    const before = await world(p), text = () => p.evaluate(() => document.body.innerText), t0 = await text(), n = p.requests.length, tries = [];
    if (input === 'touch') for (const b of await p.locator('.jb-home button:disabled').all()) { const r = await b.boundingBox(); await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); await p.waitForTimeout(200); tries.push({ tapped: (await b.textContent()).trim() || await b.getAttribute('aria-label'), textChanged: await text() !== t0 }); }
    else { const reached = []; for (let i = 0; i < 25; i++) { await p.keyboard.press('Tab'); reached.push(await p.evaluate(() => document.activeElement.ariaLabel || document.activeElement.textContent.trim())); } tries.push({ tabStops: [...new Set(reached)] }); }
    await openPlay(p, input === 'touch' ? l => l.tap() : undefined);
    const mode = p.getByLabel('Chế độ', { exact: true });
    if (input === 'touch') { await mode.tap(); await p.waitForTimeout(250); } else await mode.focus();
    const values = []; for (const k of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'End']) { await p.keyboard.press(k); values.push(await mode.inputValue()); } await p.keyboard.press('Enter'); values.push(await mode.inputValue());
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    const after = await world(p), shot = `locked-${input}.png`; await p.screenshot({ path: out(shot) });
    locked.push({ input, items, tries, modeValues: values, view: after.view, sessions: after.sessions, picksChanged: JSON.stringify(before.lobby) !== JSON.stringify(after.lobby), requests: p.requests.slice(n), shot, errors: p.errors }); await p.context().close();
  }
  for (const [input, gap] of cases) for (const path of ['same-pair', 'new-pair']) {
    const p = await open(input === 'touch' ? touchOptions : desktop); await p.waitForTimeout(300);
    await openPlay(p, input === 'touch' ? l => l.tap() : undefined);
    if (path === 'new-pair') await p.getByLabel('Đối thủ máy').selectOption('jerry');
    const twice = async l => { const r = await l.boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      const once = () => input === 'mouse' ? p.mouse.click(x, y) : input === 'touch' ? p.touchscreen.tap(x, y) : p.keyboard.press(input);
      if (!['mouse', 'touch'].includes(input)) await l.focus(); await once(); if (gap) await p.waitForTimeout(gap); await once(); };
    await twice(p.locator('.jb-match .jb-primary')); await p.waitForTimeout(1500);
    const first = await world(p), row = { input, gap, path, afterConfirm: { view: first.view, sessions: first.sessions } };
    if (path === 'new-pair' && first.view === 'modelLoad') { await twice(p.locator('.jb-character-load button', { hasText: 'Vào sân' })); await p.waitForTimeout(1500); }
    const w = await world(p); row.end = { view: w.view, sessions: w.sessions, hudInDom: w.hudInDom, hudVisible: w.hudVisible, characters: w.characters, flow: w.flow, serve: w.serve, action: w.action, stamina: w.stamina, score: w.score, menus: w.menusVisible };
    row.events = await p.evaluate(() => window.__dev.events().map(e => e.type)); row.shot = `double-${input}-${gap}-${path}.png`; await p.screenshot({ path: out(row.shot) }); row.errors = p.errors;
    doubles.push(row); await p.context().close();
  }
  await writeFile(out(`guard-${part}.json`), JSON.stringify({ browser, ...(part === 'locked' ? { locked } : { doubles }) }, null, 1) + '\n');
  if (locked.length) console.log(JSON.stringify(locked)); for (const d of doubles) console.log(JSON.stringify(d));
});
