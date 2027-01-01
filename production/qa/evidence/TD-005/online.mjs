// TD-005: two signed-in browsers play a whole online match; both seats are photographed at the same moments, then the replay.
// JBAM_BACKEND=<Laravel checkout> PLAYWRIGHT_CORE=<its index.mjs> OUT=production/qa/evidence/TD-005 node production/qa/evidence/TD-005/online.mjs <court> <character of the host> <character of the guest>
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { evidence, goOnline, until, bothReady, look, play, press, wait } from '../../../../scripts/jbam-play.mjs';

const [court = 'professional-arena', host = 'jerry', guest = 'bona'] = process.argv.slice(2), viewport = { width: 1600, height: 900 };
await evidence(court, { users: ['Jerry', 'Linh'], workers: 2, matchEnv: { MATCH_REPLAY_DIR: mkdtempSync(path.join(tmpdir(), 'td-005-')) } }, async ({ stack, device, check, shot }) => {
  // A cold development server needs over 20 s for its first page; the players come after that.
  const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE)), first = await chromium.launch({ channel: 'chrome' });
  await (await first.newPage()).goto(stack.url, { timeout: 90_000 }); await first.close();
  const [a, b] = await Promise.all([device('Jerry', { mode: 'auto', seed: 7, viewport }), device('Linh', { mode: 'auto', seed: 11, viewport })]), pages = [a.page, b.page];
  await Promise.all(pages.map(p => goOnline(p, 'room')));
  await until('both signed in', async () => (await Promise.all(pages.map(p => p.evaluate(() => window.__qa.session?.state.status)))).every(s => s === 'online' || s === 'ready'), 15_000).catch(() => {});
  await a.page.evaluate(room => window.__qa.session.create(room), { format: 'singles', points: 11, court, character: host });
  const code = await until('room code', async () => (await look(a.page))?.room?.code);
  await b.page.evaluate(([code, who]) => window.__qa.session.join(code, who), [code, guest]);
  await until('both in the room', async () => (await look(a.page))?.room?.players?.length === 2); await bothReady(a.page, b.page);
  const sides = await Promise.all(pages.map(async p => (await look(p)).side));
  check(court, 'one player sits near, the other far', sides.join() === 'near,far', sides);
  await wait(2500);
  // The same moment on both screens: serve, then two points in rallies.
  const both = async n => { await Promise.all([shot(a.page, `${court}-near-${n}`), shot(b.page, `${court}-far-${n}`)]); };
  await both(1);
  for (const n of [2, 3]) { await until('a rally', async () => (await look(a.page)).latest?.phase === 'rally', 20_000); await wait(700); await both(n); await wait(2500); }
  const scores = async () => (await Promise.all(pages.map(look))).map(v => JSON.stringify(v.latest.score));
  const seen = await until('the same score on both screens', async () => { const [x, y] = await scores(); return x === y && x; }, 5_000).catch(async () => null);
  check(court, 'both screens show the same score', seen, seen ?? await scores());
  await play(b.page, 'idle');
  await until('the match ends', async () => (await look(a.page))?.ended || (await look(a.page))?.room?.state === 'over', 240_000); await wait(1500);
  const end = await Promise.all(pages.map(look)); check(court, 'both screens agree on the final score', JSON.stringify(end[0].latest?.score) === JSON.stringify(end[1].latest?.score), end.map(e => [e.latest?.score, e.ended]));
  await both('end');
  // Replay, opened by the far player from the match history.
  const p = b.page;
  for (const name of ['Rời phòng', 'Về sảnh', 'Thoát']) if (await p.getByRole('button', { name, exact: true }).and(p.locator(':visible')).count()) { await press(p, name); break; }
  await wait(1200); if (!await p.getByRole('button', { name: 'Lịch sử đấu', exact: true }).and(p.locator(':visible')).count()) await goOnline(p, 'room');
  await press(p, 'Lịch sử đấu'); await p.getByRole('button', { name: /^Xem lại/ }).and(p.locator(':visible')).first().click();
  await p.locator('.jb-replay:visible').waitFor({ timeout: 30_000 }); await wait(4000); await shot(p, `${court}-replay-1`);
  const view = p.locator('.jb-replay-row').first().locator('button').nth(2);
  for (const n of [2, 3]) { await view.click(); await wait(1500); await shot(p, `${court}-replay-${n}`); }
  check(court, 'the replay plays', await p.locator('.jb-replay-time').innerText(), await p.locator('.jb-replay-time').innerText());
  const problems = pages.flatMap(p => p.problems); check(court, 'no page errors', !problems.length, problems);
});
