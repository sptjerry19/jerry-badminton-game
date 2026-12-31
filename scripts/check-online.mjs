// Opens the drawers, the online hub and every online room screen at six screen sizes: node scripts/check-online.mjs <game url> [folder for screenshots]
// Run `npm run build:server` first. The game's server must pass the match server on, as `vite preview` does; MATCH_PORT is where it looks for it.
// The match server is the real one. Jbam is played by this script, and so is the opponent. The settings of check-common.mjs apply.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { browser, checkAll, inspect, problems, ready, settled, shotOf, signIn, tap, tokenOf, url } from './check-common.mjs';

const PORT = process.env.MATCH_PORT ?? '5195', NAMES = { 1: 'Người thử', 2: 'Trần Thị Bích Phượng', 3: 'Minh' };
const version = Number(/LOBBY_VERSION = (\d+)/.exec(readFileSync(new URL('../src/net/LobbyProtocol.ts', import.meta.url), 'utf8'))[1]);
const jbam = http.createServer((request, response) => {
  const id = JSON.parse(Buffer.from(request.headers.authorization.split('.')[1], 'base64url')).sub;
  response.setHeader('content-type', 'application/json'); response.end(JSON.stringify({ data: request.url.endsWith('/me') ? { id, name: NAMES[id], member: null } : { data: [], has_more: false } }));
});
await new Promise(done => jbam.listen(0, '127.0.0.1', done));
const server = spawn(process.execPath, [new URL('../dist-server/main.js', import.meta.url).pathname], { stdio: ['ignore', 'ignore', 'inherit'],
  env: { PATH: process.env.PATH, PORT, HOST: '127.0.0.1', JBAM_API_URL: `http://127.0.0.1:${jbam.address().port}/api`, OPERATOR_IDS: '1', RANKED: 'on' } });
const wait = ms => new Promise(done => setTimeout(done, ms));
async function until(what, test, ms = 8000) { for (const end = Date.now() + ms; ;) { const value = await test(); if (value) return value; if (Date.now() > end) throw new Error('not in time: ' + what); await wait(50); } }
await until('match server', () => fetch(`http://127.0.0.1:${PORT}/healthz`).then(r => r.ok, () => server.exitCode !== null && Promise.reject(new Error('the match server ended'))));

/** What the clubs, tournaments and reports of the hub show. */
const api = async (id, method, path, body = {}) => {
  const answer = await fetch(`http://127.0.0.1:${PORT}/badminton/api${path}`, { method, headers: { authorization: `Bearer ${tokenOf(id)}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!answer.ok) throw new Error(`${path}: ${answer.status} ${await answer.text()}`);
  return answer.json().catch(() => null);
};
await api(1, 'POST', '/clubs', { name: 'Cầu lông Đống Đa' });
await api(2, 'PUT', '/clubs/1/request');
await api(1, 'POST', '/tournaments', { ticket: crypto.randomUUID(), name: 'Giải mùa đông', format: 'singles', points: 11, places: 8, entrants: 'people', closes: Date.now() + 864e5, checkInMinutes: 15, prize: 0 });

/** The opponent: agrees to everything unless told otherwise. */
function rival(id) {
  const socket = new WebSocket(`ws://127.0.0.1:${PORT}/badminton/ws`), send = message => socket.send(JSON.stringify(message)), it = { room: null, ready: true, send, close: () => socket.close() };
  it.open = new Promise(done => { socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.type === 'welcome') done();
    if (message.type === 'offer' && !message.offer.accepted) send({ type: 'accept', offer: message.offer.id });
    if (message.type !== 'room') return;
    const { room } = message, me = room.players.find(p => p.id === id); it.room = room;
    if (room.state === 'waiting' && me && !me.ready && it.ready) send({ type: 'ready', ready: true, rev: room.rev });
    if (room.state === 'loading' && me && !me.load) send({ type: 'loaded', ok: true, rev: room.rev });
  }; });
  socket.onopen = () => send({ type: 'hello', v: version, token: tokenOf(id) });
  return it;
}

const ago = minutes => new Date(Date.now() - minutes * 6e4).toISOString();
const peer = (id, more = {}) => ({ id, name: NAMES[id], avatar: null, level: 4, relation: 'friends', online: id === 2, ...more });
const talk = { id: 5, status: 'accepted', requested_by: 2, peer: peer(2), my_read_id: 2, peer_read_id: 3, unread: 3 };
const said = [[2, 'Tối nay đánh không?'], [1, 'Có, 8 giờ nhé'], [1, 'Mình tạo phòng rồi gửi bạn'], [2, 'Ok, nhớ chọn sân Đấu trường đêm để tập trước cho giải mùa đông đấy']]
  .map(([user_id, body], n) => ({ id: n + 1, user_id, body, client_message_id: 'm' + n, created_at: ago(40 - n), media: [] }));
/** Jbam's side of friends and messages. */
const social = path => path === '/badminton/people/friends' ? { data: [peer(2), peer(3)], has_more: false } : path === '/badminton/people/received' ? { data: [peer(4, { name: 'Hoàng', relation: 'received', online: null })], has_more: false }
  : path === '/badminton/players/1' ? { ...peer(1, { relation: 'none' }), friend_code: 'JB-7K2M9Q', xp: 1240 } : path === '/conversations' ? { data: [talk, { ...talk, id: 6, peer: peer(3), unread: 0 }], has_more: false }
  : path === '/conversations/5/messages' ? { data: said, has_more: false, conversation: talk } : undefined;

const played = (n, outcome, score, more) => ({ match: 'm' + n, outcome, end: 'score', opponent: { id: 2, name: NAMES[2] }, score, longestRally: 14 + n, smashKmh: 212 - n, seconds: 340, endedAt: ago(90 * n), ...more });
const history = { summary: { played: 3, won: 2, streak: 1, smashKmh: 212 }, more: false, matches: [played(1, 'won', [11, 7], { replay: new Date(Date.now() + 864e5).toISOString() }), played(2, 'lost', [9, 11]),
  played(3, 'won', [21, 15], { opponent: undefined, partner: { id: 3, name: NAMES[3] }, opponents: [{ id: 2, name: NAMES[2] }, { id: 4, name: 'Hoàng' }] })] };

async function check([size, least]) {
  const [width, height] = size.split('x').map(Number), touch = width < 1000, say = text => problems.push(`${size} ${text}`);
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch }), page = await context.newPage(), shot = shotOf(page, size);
  page.setDefaultTimeout(6000);
  page.on('pageerror', error => say(`error: ${error.message}`));
  // Eleven points take minutes, so the end of the match is told to the page by this script, as the server would.
  let room, tell;
  await page.routeWebSocket('**/badminton/ws', socket => {
    const real = socket.connectToServer(); tell = message => socket.send(JSON.stringify(message));
    real.onMessage(data => { const message = JSON.parse(data); if (message.type === 'room') room = message.room; socket.send(data); });
  });
  await page.route('**/badminton/matches*', route => route.fulfill({ json: history }));
  await page.goto(url, { waitUntil: 'commit' }); await ready(page);
  /** Look at what is open, and take its picture. */
  const fits = async (name, scope) => { await settled(page); await shot(name); for (const text of await inspect(page, least, scope)) say(`${name}: ${text}`); };
  const drawer = page.locator('.jb-social-drawer:visible'), DRAWER = '.jb-social-drawer:not([hidden])', named = (root, name) => root.getByRole('button', { name, exact: true });
  const online = page.locator('.jb-online:not(.jb-hub)'), screen = async (name, scope = '.jb-online:not(.jb-hub)') => {
    await page.locator(`.jb-online-card[data-screen=${name}]:visible`).waitFor(); await fits('online-' + name, scope);
  };
  // As a guest: the sign-in form, and what the online part says.
  await tap(page, 'go/social'); await tap(page, 'login'); await drawer.locator('form').waitFor(); await fits('account-login', DRAWER);
  await named(drawer, 'Đăng ký').click(); await fits('account-register', DRAWER); await named(drawer, 'Đóng').click();
  await tap(page, 'go/home'); await tap(page, 'online'); await tap(page, 'find'); await drawer.locator('form').waitFor(); await named(drawer, 'Đóng').click();

  await signIn(page, social);
  await tap(page, 'go/profile'); await tap(page, 'account'); await drawer.locator('.jb-account-who').waitFor(); await fits('account', DRAWER); await named(drawer, 'Đóng').click();
  /** Open one of the community's topics by its place in the list. */
  const community = async index => { await tap(page, 'go/social'); await page.locator('.jb-night:not([hidden]) .layout aside button').nth(index).click(); await tap(page, 'topic'); };
  await community(0); await drawer.locator('.jb-person').nth(1).waitFor(); await fits('friends', DRAWER);
  for (const [tab, name] of [[1, 'friends-requests'], [2, 'friends-find']]) { await drawer.locator('.jb-community-tabs button').nth(tab).click(); await page.waitForTimeout(250); await fits(name, DRAWER); }
  await named(drawer, 'Đóng').click();
  await community(1); await drawer.locator('.jb-conversation').first().waitFor(); await fits('messages', DRAWER);
  await drawer.locator('.jb-conversation').first().click(); await drawer.locator('.jb-bubble').nth(3).waitFor(); await fits('chat', DRAWER);
  if (!await drawer.locator('.jb-bubble').last().evaluate(b => b.getBoundingClientRect().bottom <= b.closest('.jb-chat-scroll').getBoundingClientRect().bottom + 1)) say('the newest message is not in view');
  await named(drawer, 'Đóng').click();

  // The hub: each section fits next to the list of them.
  await community(5); const hub = page.locator('.jb-hub');
  await hub.locator('.jb-hub-columns>nav button:visible').nth(5).waitFor();
  for (const [index, name] of ['me', 'ranking', 'clubs', 'tournaments', 'operator', 'reports'].entries()) {
    await hub.locator('.jb-hub-columns>nav button').nth(index).click(); await hub.locator('.jb-hub-body>.jb-hub-section').waitFor(); await page.waitForTimeout(250); await fits('hub-' + name, '.jb-hub');
  }
  await hub.locator('.jb-hub-columns>nav button').first().focus(); await page.keyboard.press('ArrowDown');
  if (await page.evaluate(() => !document.activeElement.matches('.jb-hub-columns>nav button:not(:first-child)'))) say('arrow keys do not move in the hub');
  await hub.locator('.jb-return').click();

  // A private room with an opponent, the match, its pause and its result.
  const start = async (kind, team = 0) => {
    await tap(page, 'go/home'); await tap(page, 'online'); await tap(page, team ? 'Thể thức/Đánh đôi' : 'Thể thức/Đánh đơn'); await tap(page, 'Chế độ/' + kind); await fits('online-lobby'); await tap(page, 'find');
  };
  await start('Phòng bạn bè'); await screen('home');
  await online.locator('#jb-online-code').fill('ab'); await named(online, 'Vào phòng').click(); await fits('online-home-error', '.jb-online:not(.jb-hub)');
  await named(online, 'Lịch sử đấu').click(); await online.locator('.jb-online-history li').nth(2).waitFor(); await screen('history'); await online.locator('.jb-return').click();
  await named(online, 'Tạo phòng').click(); await screen('waiting');
  const code = (await online.locator('.jb-online-code').textContent()).trim(), guest = rival(2);
  try {
    await guest.open; guest.send({ type: 'join', code, character: 'mai' });
    await online.locator('.jb-online-talk:visible').waitFor(); await online.locator('.jb-chat-phrases button').first().click(); await page.waitForTimeout(300); await fits('online-waiting-two', '.jb-online:not(.jb-hub)');
    await named(online, 'Sẵn sàng').click(); await page.locator('.jb-online-card[data-screen=loading]:visible').waitFor({ timeout: 4000 }).then(() => shot('online-loading'), () => {});
    await page.waitForFunction(() => document.querySelector('[data-view]').dataset.view === 'play', null, { timeout: 25000 }); await page.waitForTimeout(600); await shot('online-match');
    guest.close();
    await screen('pause');
    const back = rival(2); await back.open; await page.locator('.jb-online-card[data-screen=pause]').waitFor({ state: 'hidden' });
    const own = room.players.find(p => p.id === 1).side;
    tell({ type: 'room', room: { ...room, state: 'over', result: { winner: own, score: { near: 11, far: 11, [own === 'near' ? 'far' : 'near']: 7, [own]: 11 } } } }); await screen('over');
    await named(online, 'Rời phòng').click(); back.close();
    // Doubles: four seats, bots and a second person.
    await online.locator('.jb-online-card[data-screen=home]').waitFor(); await online.getByRole('group', { name: 'Kiểu trận' }).getByRole('button').nth(1).click(); await named(online, 'Tạo phòng').click(); await page.locator('.is-doubles[data-screen=waiting]').waitFor();
    const friend = rival(3); friend.ready = false; await friend.open; friend.send({ type: 'join', code: (await online.locator('.jb-online-code').textContent()).trim(), character: 'mai' });
    await until('the friend in the room', () => friend.room); await online.getByRole('button', { name: /máy/i }).first().click(); await page.waitForTimeout(400);
    await fits('online-doubles', '.jb-online:not(.jb-hub)');
    await named(online, 'Rời phòng').click(); await online.getByRole('button', { name: /rời/i }).last().click({ timeout: 1000 }).catch(() => {}); friend.send({ type: 'leave' }); await wait(100); friend.close();
    // Strangers: the search, then the offer.
    await online.locator('.jb-online-card[data-screen=home]').waitFor(); await named(online, 'Tìm trận').click(); await screen('queued');
    const other = rival(3); await other.open; other.send({ type: 'quick', court: 'night-stadium', character: 'kai' }); await screen('offer'); other.close();
  } finally { guest.close(); }
  await context.close();
}
await checkAll(check, 'Online').finally(() => { server.kill(); jbam.close(); jbam.closeAllConnections(); });
