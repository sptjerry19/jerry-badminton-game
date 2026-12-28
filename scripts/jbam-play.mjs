// Players for end-to-end checks on a stack of `jbam-stack.mjs`: a front door per device with its own network, and pages that play by themselves.
// The script plays through `NetClient`, as the keyboard does; the match server decides everything, as for a person.
import { writeFile } from 'node:fs/promises';
import { createServer, connect } from 'node:net';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';

/** `rttMs` and `jitterMs` are split over both directions; `lossPercent` counts chunks of data. */
export const PERFECT = { rttMs: 0, jitterMs: 0, lossPercent: 0 };
/** TCP notices a loss after three later packets, sent about every 33 ms, and then needs one more round trip. */
const RESEND_MS = 100;
/** Windows timers are this coarse, so the last bit of a delay is waited out without them. */
const COARSE_MS = 16;
const random = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const wait = ms => new Promise(done => setTimeout(done, ms));
export async function until(what, test, ms = 15_000) {
  for (const end = performance.now() + ms; ;) { const value = await test(); if (value) return value; if (performance.now() > end) throw new Error(`not within ${ms} ms: ${what}`); await wait(50); }
}

/** Everything a match server says on one socket, read from its unmasked frames. */
function reader(heard) {
  let rest = Buffer.alloc(0), open = false;
  return chunk => {
    rest = Buffer.concat([rest, chunk]);
    if (!open) { const end = rest.indexOf('\r\n\r\n'); if (end < 0) return; open = true; rest = rest.subarray(end + 4); }
    while (rest.length > 1) {
      let size = rest[1] & 127, at = 2;
      if (size === 126) { if (rest.length < 4) return; size = rest.readUInt16BE(2); at = 4; } else if (size === 127) { if (rest.length < 10) return; size = Number(rest.readBigUInt64BE(2)); at = 10; }
      if (rest.length < at + size) return;
      if ((rest[0] & 15) === 1) heard(JSON.parse(rest.subarray(at, at + size)));
      rest = rest.subarray(at + size);
    }
  };
}

/**
 * The address one device uses. Pages and API calls pass straight through; the match socket gets the network of `door.net`, which may change at any time.
 * A lost piece only holds back what follows it, as TCP does. `cut()` breaks every connection at once, `freeze()` swallows everything without telling
 * either end, as when a phone leaves its Wi-Fi; `restore()` ends both. `door.said` keeps what the server sent, apart from snapshots; `door.rallies` its calls.
 */
export async function frontDoor(url, { net = PERFECT, seed = 42 } = {}) {
  const target = new URL(url), pairs = new Set(), rng = random(seed);
  const door = { net, said: [], rallies: new Map(), nets: new Set(), sockets: 0, lost: 0, pieces: 0, down: null };
  const heard = m => {
    if (m.type !== 'snapshot') { door.said.push({ at: Date.now(), ...m }); return; }
    const match = m.snapshot.match.replace(/\.\d+$/, '');
    for (const e of m.snapshot.events) if (e.type === 'rally' || e.type === 'net') {
      if (!door.rallies.has(match)) door.rallies.set(match, new Map());
      if (e.type === 'net') door.nets.add(match + e.tick);
      else door.rallies.get(match).set(e.rally, { rally: e.rally, winner: e.winner, score: e.score, server: e.server, tick: e.tick, call: e.call, ...(e.at && { at: e.at }) });
    }
  };
  /** One direction of the match socket. */
  const link = out => {
    const queue = []; let last = 0, going = false;
    const pump = () => {
      while (queue.length && queue[0].at <= performance.now()) { const { chunk } = queue.shift(); if (!out.destroyed) out.write(chunk); }
      going = queue.length > 0;
      if (going) { const left = queue[0].at - performance.now(); if (left > COARSE_MS) setTimeout(pump, left - COARSE_MS); else setImmediate(pump); }
    };
    return chunk => {
      if (door.down === 'frozen') return;
      const { rttMs, jitterMs, lossPercent } = door.net, lost = rng() * 100 < lossPercent;
      door.pieces++; if (lost) door.lost++;
      last = Math.max(last, performance.now() + Math.max(0, rttMs + (rng() * 2 - 1) * jitterMs) / 2 + (lost ? rttMs + RESEND_MS : 0));
      queue.push({ at: last, chunk }); if (!going) { going = true; pump(); }
    };
  };
  const server = createServer(browser => {
    browser.on('error', () => {}); browser.setNoDelay(true);
    if (door.down === 'cut') return browser.destroy();
    if (door.down === 'frozen') { pairs.add([browser]); return; }
    browser.once('data', first => {
      const socket = /\r\nupgrade: websocket/i.test(first.toString('latin1')), play = socket && first.subarray(0, 24).toString().startsWith('GET /badminton/ws');
      // Vite's own socket: once it had been open, its page would reload itself when the network comes back.
      if (socket && !play) return browser.destroy();
      const inner = connect(Number(target.port), target.hostname), pair = [browser, inner]; pairs.add(pair);
      inner.on('error', () => {}); inner.setNoDelay(true);
      const gone = () => { if (door.down === 'frozen') return; pairs.delete(pair); browser.destroy(); inner.destroy(); };
      browser.on('close', gone); inner.on('close', gone);
      if (!play) { inner.write(first); browser.pipe(inner); inner.pipe(browser); return; }
      door.sockets++;
      const up = link(inner), down = link(browser), read = reader(heard);
      up(first); browser.on('data', up); inner.on('data', chunk => { read(chunk); down(chunk); });
    });
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const drop = () => { for (const pair of pairs) for (const socket of pair) socket.destroy(); pairs.clear(); };
  return Object.assign(door, {
    url: `http://127.0.0.1:${server.address().port}${target.pathname}`,
    cut() { door.down = 'cut'; drop(); }, freeze() { door.down = 'frozen'; }, restore() { door.down = null; drop(); },
    /** Messages of one kind the server sent to this device. */
    of: type => door.said.filter(m => m.type === type),
    close() { door.down = 'cut'; drop(); return new Promise(done => server.close(done)); },
  });
}

/**
 * Let the page play by itself: `mode` is `idle`, `serve` (serves and stands still) or `auto` (plays every shuttle). Vite's development server only, and again after a reload.
 * `window.__qa` then holds the session, its clients, every score the HUD's match showed, and all hits.
 */
export async function drive(page, { mode = 'idle', seed = 42 } = {}) {
  await page.evaluate(async ({ mode, seed }) => {
    const load = path => import('/badminton/' + path);
    const [{ NetClient }, { AutoPlayer }, { OnlineSession }] = await Promise.all([load('src/net/NetClient.ts'), load('prototypes/match-server/AutoPlayer.ts'), load('src/online/OnlineSession.ts')]);
    const qa = window.__qa = { mode, clients: [], shown: [], states: [], hits: [], frames: 0, session: null }, bots = new WeakMap(), { advance, receive } = NetClient.prototype, { patch } = OnlineSession.prototype;
    NetClient.prototype.advance = function () {
      if (!bots.has(this)) { bots.set(this, new AutoPlayer(this, this.player.side, seed, qa.session?.state.room?.format === 'doubles' ? qa.session.state.seat : undefined)); qa.clients.push(this); }
      const s = this.latest, me = this.player.side;
      if (qa.mode === 'auto' || (qa.mode === 'serve' && s?.phase === 'serving' && s.server === me)) bots.get(this).think();
      else if (qa.mode === 'serve') this.set({ moveX: 0, moveY: 0, buttons: 0 });
      // Aims at the tape in a rally, for a match that has to contain a net touch.
      if (qa.tape && s?.phase === 'rally') this.set({ aimX: 0, aimZ: me === 'near' ? -.05 : .05 });
      return advance.call(this);
    };
    let last = 0;
    NetClient.prototype.receive = function (s) { for (const e of s.events) if (e.type === 'hit' && e.tick > last) { last = e.tick; qa.hits.push({ match: s.match.replace(/\.\d+$/, ''), tick: e.tick, owner: e.owner, shot: e.shot, speed: e.speed, x: e.pos[0] }); } return receive.call(this, s); };
    OnlineSession.prototype.patch = function (change) { qa.session = this; patch.call(this, change); const { status, room, problem, ended, away } = this.state; qa.states.push({ at: Date.now(), status, room: room?.state, match: room?.match, problem, ended: ended?.reason, away }); };
    const watch = () => {
      qa.frames++;
      const { score, server, view } = window.__dev.state(), now = [score.near, score.far, server].join();
      if (view === 'play' && qa.session?.state.room?.state === 'playing' && qa.shown.at(-1) !== now) qa.shown.push(now);
      requestAnimationFrame(watch);
    };
    watch();
  }, { mode, seed });
}
export const play = (page, mode) => page.evaluate(mode => { window.__qa.mode = mode; }, mode);
/** What the page knows of the online match, as plain data. */
export const look = page => page.evaluate(() => {
  const qa = window.__qa, state = qa?.session?.state; if (!state) return null;
  const c = qa.session.client, s = c?.latest;
  return { status: state.status, room: state.room, side: state.side, away: state.away, problem: state.problem, ended: state.ended, offer: state.offer, matchNo: state.matchNo,
    latest: s && { tick: s.tick, phase: s.phase, score: s.score, server: s.server, winner: s.winner, rally: s.rally, held: s.shuttle.held }, pending: c?.pending.length, stats: c?.stats(), rttMs: c?.rttMs, clients: qa.clients.length, frames: qa.frames,
    rallies: c?.rallies.map(({ rally, winner, score, server, tick }) => ({ rally, winner, score, server, tick })) };
});

/** Open the game on a device and wait for its lobby. */
export async function openGame(context, door, options) {
  const page = await context.newPage(); page.problems = [];
  page.on('pageerror', error => page.problems.push(error.message));
  await page.goto(door.url); await page.locator('.jb-play-entry').waitFor({ timeout: 30_000 });
  await drive(page, options);
  return page;
}
const press = (page, name) => page.getByRole('button', { name, exact: true }).and(page.locator(':visible')).first().click();
export { press };
const MODES = { bot: 'Đấu máy', room: 'Phòng bạn bè', quick: 'Đấu thường', ranked: 'Xếp hạng' };
/** From the lobby to the online part: `room`, `quick` or `ranked`. */
export async function goOnline(page, mode, doubles = false) {
  const dialog = page.locator('dialog:has(.jb-match)');
  await page.locator('.jb-play-entry').click();
  await dialog.getByRole('button', { name: doubles ? 'Đánh đôi' : 'Đánh đơn' }).click();
  await dialog.getByRole('group', { name: 'Chế độ' }).getByRole('button', { name: MODES[mode], exact: true }).click();
  await dialog.locator('.jb-match .jb-primary').click();
}
/** Two signed-in pages in the lobby become a private match: `a` makes the room, `b` types its code, both press "Sẵn sàng". */
export async function privateMatch(a, b) {
  await goOnline(a, 'room'); await press(a, 'Tạo phòng');
  const code = await until('room code', async () => (await a.locator('.jb-online-code').innerText().catch(() => '')).trim());
  await goOnline(b, 'room'); await b.locator('#jb-online-code').fill(code); await press(b, 'Vào phòng');
  await bothReady(a, b);
  return code;
}
export async function bothReady(a, b) { for (const page of [a, b]) await page.getByRole('button', { name: 'Sẵn sàng', exact: true }).click(); await Promise.all([a, b].map(onCourt)); }
/** The match is on this screen and the server's clock runs. */
export const onCourt = page => until('match on court', async () => { const v = await look(page); return v?.room?.state === 'playing' && v.latest?.tick > 12 && await page.evaluate(() => window.__dev.state().view === 'play') && v; }, 40_000);

/**
 * Run one evidence script on its own stack, then stop everything. Settings come from the environment: `JBAM_BACKEND` (Laravel checkout), `PLAYWRIGHT_CORE`
 * (its index.mjs) and `OUT` (folder for screenshots and `<name>.json`; without it nothing is written). `run` gets
 * - `stack`: see `jbamStack`;
 * - `device(user, { channel, net, seed, mode, viewport })`: a browser of its own profile behind its own front door, `user` null for a guest;
 * - `check(id, what, ok, detail)`: one line of the result; the process ends with an error when any was false;
 * - `shot(page, name)`: a JPEG in `OUT`.
 */
export async function evidence(name, options, run) {
  const { jbamStack, signIn } = await import('./jbam-stack.mjs'), { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE)), { OUT } = process.env;
  const root = path.join(import.meta.dirname, '..'), results = [], doors = [], browsers = new Map(), started = Date.now();
  const check = (id, what, ok, detail) => { results.push({ id, what, ok: Boolean(ok), ...(detail !== undefined && { detail }) }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${id} · ${what}${detail === undefined ? '' : ' · ' + JSON.stringify(detail).slice(0, 700)}`); return ok; };
  const stack = await jbamStack({ backend: process.env.JBAM_BACKEND, root, ...options });
  const browser = channel => { if (!browsers.has(channel)) browsers.set(channel, chromium.launch({ channel, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] })); return browsers.get(channel); };
  const device = async (user, { channel = 'chrome', net, seed, mode, viewport = { width: 960, height: 540 } } = {}) => {
    const door = await frontDoor(stack.url, { net, seed }), context = await (await browser(channel)).newContext({ viewport, locale: 'vi-VN' }); doors.push(door);
    // Jbam gives new accounts a portrait from this site; the game shows a letter instead.
    await context.route('**://i.pravatar.cc/**', route => route.abort());
    if (user) await signIn(context, stack.users[user]);
    return { door, context, user: stack.users[user], page: await openGame(context, door, { mode, seed }) };
  };
  const shot = (page, file) => OUT && page.screenshot({ path: path.join(OUT, file + '.jpg'), type: 'jpeg', quality: 72 });
  try { await run({ stack, device, check, shot }); }
  catch (error) {
    check('-', 'script ran to its end', false, error.stack.slice(0, 900)); console.log(stack.logs.match?.slice(-1500));
    const pages = (await Promise.all([...browsers.values()])).flatMap(b => b.contexts()).flatMap(c => c.pages());
    await Promise.all(pages.map((page, n) => shot(page, `${name}-fail-${n}`)?.catch(() => {})));
  }
  finally {
    await Promise.all([...browsers.values()].map(async b => (await b).close())); await Promise.all(doors.map(d => d.close())); await stack.stop();
    if (OUT) await writeFile(path.join(OUT, name + '.json'), JSON.stringify({ name, seconds: Math.round((Date.now() - started) / 1000), results }, null, 1) + '\n');
    const failed = results.filter(r => !r.ok).length; console.log(`${name}: ${results.length - failed}/${results.length} ok, ${Math.round((Date.now() - started) / 1000)} s`); process.exitCode = failed ? 1 : 0;
  }
}
