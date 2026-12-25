import { AutoPlayer } from '../../../prototypes/match-server/AutoPlayer';
import type { Side } from '../../../src/game/types';
import type { HistoryPage } from '../../../src/online/history';
import type { OnlineSession } from '../../../src/online/OnlineSession';
import { limits, type Data } from '../judge';
import { note, type Kit } from './kit';

/** Strokes the PC plays before it lets the shuttle drop, by rally: ten matches fit in twenty minutes, and some points stay real rallies. */
const strokes = [0, 1, 0, 3], cutAfterPoints = 2, pollMs = 400, court = 'jerry-outdoor';
type Role = 'pc' | 'phone';
/** One phone's ten matches as the PC keeps them; `server` is read from the match server's own history file. */
export interface Duel { run: string; kind: 'private' | 'quick'; started: boolean; users: Record<Role, number>; matches: Data[]; dropped: number; history?: Data }

/** Sign in with this side's test account; the page loads again when it was not signed in yet. */
async function account(kit: Kit, role: Role, run: string): Promise<void> {
  const got = await kit.call('POST', '/account', { role, run }); if (!got) throw new Error('máy tính chưa mở phần D08 (thêm --online khi chạy lệnh)');
  let known: unknown; try { known = JSON.parse(localStorage.getItem('bm_user')!)?.id; } catch { /* Nobody. */ }
  if (localStorage.getItem('bm_token') && known === got.user.id) return;
  localStorage.setItem('bm_token', got.token); localStorage.setItem('bm_user', JSON.stringify(got.user)); if (role === 'phone') note.set('fresh', 'D08-01'); location.reload(); await new Promise(() => {});
}
const signOut = () => { for (const key of ['bm_token', 'bm_user']) localStorage.removeItem(key); };
const recent = (kit: Kit, id: string): Data[] => kit.game.profiles.current().profile.recent.filter((m: Data) => m.id === id);

/** Let the development autoplayer send this seat's commands. `short`: give up points early. */
function autoplay(kit: Kit, short: boolean): () => void {
  const g = kit.game, session = g.online.session as OnlineSession; let auto: AutoPlayer | null = null, of: unknown = null, tick = -1, rally = -1, hits = 0, seen = -1;
  g.stepOnline = () => {
    const { client } = session, { side } = session.state; if (!client?.latest || !side || g.online.covered) return;
    if (of !== client) { of = client; auto = new AutoPlayer(client, side, 5195); tick = seen = rally = -1; }
    if (client.tick === tick) return; tick = client.tick;
    const s = client.latest; if (s.rally !== rally) { rally = s.rally; hits = 0; }
    for (const e of s.events) if (e.id > seen) { seen = e.id; if (e.type === 'hit' && e.owner === side) hits++; }
    if (short && s.phase === 'rally' && hits >= strokes[rally % strokes.length]) client.set({ moveX: 0, moveY: 0 }); else auto!.think();
  };
  return () => { delete g.stepOnline; };
}

/** Play one match from both ends the way the menu would, whatever state the connection is in. Returns this side's record. */
async function one(kit: Kit, role: Role, duel: Duel, n: number, driver: string): Promise<Data> {
  const g = kit.game, session = g.online.session as OnlineSession, me = duel.users[role], path = `/duel?run=${duel.run}`, post = (body: Data) => kit.call('POST', path, { n, ...body });
  let row = duel.matches[n - 1], asked = 0, cutting = false, polled = 0;
  const record = (match: string, won: boolean, side: Side | undefined): Data => { const own = recent(kit, match); return { match, user: me, for: own[0]?.for, against: own[0]?.against, won, copies: own.length, side, driver }; };
  if (g.view === 'main') g.online.open();
  for (;;) {
    const { room, status, offer, busy, side, startNo, ended } = session.state, now = performance.now(), host = row.host === role;
    if (now - polled > pollMs) { polled = now; const fresh = await kit.call('GET', path) as Duel | null; if (fresh) { duel = fresh; row = fresh.matches[n - 1]; } }
    if (room?.state === 'over' && room.match && side) {
      const { match } = room; await kit.until(() => recent(kit, match).length, 3000); const mine = record(match, room.result?.winner === side, side); session.leave(); return mine;
    }
    if (ended?.result && ended.result.match === row.match && ended.result.end === 'score') return record(row.match, ended.result.winner === me, ended.result.players.find(p => p.id === me)?.side);
    // The page was loaded again after the match had ended: what this device kept is still the record to compare.
    if (!room && row.server?.end === 'score') return record(row.match, row.server.winner === me, row.server.players.find((p: Data) => p.id === me)?.side);
    if (room?.state === 'playing') {
      if (room.match && row.match !== room.match) { row.match = room.match; await post({ match: room.match }); }
      const score = g.online.match?.scene.score, total = score ? score.near + score.far : 0;
      kit.say(role === 'pc' || driver !== 'person' ? `Trận ${n}/${limits.duels} · ${room.points} điểm · máy đang tự đánh` : total ? '' : `Trận ${n}/${limits.duels} · ${room.points} điểm · đánh thật với máy tính`);
      if (role === 'phone' && duel.kind === 'quick' && n === limits.cutAt && !row.cut && !cutting && total >= cutAfterPoints) {
        cutting = true; await kit.call('POST', '/cut?run=' + duel.run); kit.say('Bộ kiểm thử vừa cắt mạng của máy này. Chờ tự nối lại…');
        if (await kit.until(() => session.state.startNo > startNo && session.state.status === 'room', 30_000)) await post({ returned: true });
      }
    } else if (status === 'failed') { session.retry(); await kit.pause(1000); }
    else if (offer) { if (!offer.accepted) session.accept(); }
    else if (room) {
      if (host && row.code !== room.code) { row.code = room.code; await post({ code: room.code }); }
      const seat = room.players.find(p => p.id === me); if (room.state === 'waiting' && room.players.length === 2 && !seat?.ready) session.setReady(true);
    } else if (status === 'queued') { if (host && !row.queued) { row.queued = true; await post({ queued: true }); } }
    else if (!busy && now - asked > 1500) {
      asked = now; const character = role === 'pc' ? 'mai' : 'kai'; kit.say(`Trận ${n}/${limits.duels} · đang vào ${duel.kind === 'quick' ? 'hàng chờ' : 'phòng'}…`);
      if (duel.kind === 'quick') { if (host || row.queued) session.quick({ court, character }); }
      else if (host) session.create({ points: row.points, court, character }); else if (row.code) session.join(row.code, character);
    }
    await kit.pause(60);
  }
}

/** All ten matches of one side, then the history as a freshly loaded page sees it. Can be left and taken up again at any point. */
async function play(kit: Kit, role: Role, run: string, driver: string, data?: Data): Promise<void> {
  const path = `/duel?run=${run}`, stop = role === 'pc' || driver !== 'person' ? autoplay(kit, role === 'pc') : () => {};
  try {
    for (;;) {
      const duel = await kit.call('GET', path) as Duel | null; if (!duel) { kit.say('Chờ máy tính…'); await kit.pause(1000); continue; }
      if (data) { Object.assign(data, duel); kit.touch('D08-01'); }
      const row = duel.matches.find(m => !m[role]); if (!row) break;
      // Both sides have to be done with the last match before the next one starts.
      if (duel.matches.some(m => m.n < row.n && !(m.pc && m.phone))) { kit.say('Chờ phía bên kia ghi xong trận trước…'); await kit.pause(pollMs); continue; }
      const mine = await one(kit, role, duel, row.n, driver); await kit.call('POST', path, { n: row.n, [role]: mine }); await kit.pause(300);
    }
  } finally { stop(); }
  note.set('duelHistory', run); location.reload(); await new Promise(() => {});
}
async function history(kit: Kit, role: Role, run: string): Promise<void> {
  const g = kit.game, ids: string[] = []; kit.say('Đọc lại lịch sử sau khi tải lại trang…');
  await kit.until(() => g.social.session.user, 15_000);
  for (let before: string | undefined, more = true; more;) { const page = await g.social.matches.get('/matches', { before }) as HistoryPage; ids.push(...page.matches.map(m => m.match)); before = ids.at(-1); more = page.more; }
  const duel = await kit.call('GET', `/duel?run=${run}`) as Duel;
  // The phone's own copy must have survived the reload as well, once and with the same score.
  const kept = (id: string) => { const row = duel.matches.find(m => m.match === id), own = recent(kit, id); return !row || own.length === 1 && own[0].for === row.phone?.for && own[0].against === row.phone?.against; };
  await kit.call('POST', `/duel?run=${run}`, { history: { [role]: role === 'phone' ? ids.filter(kept) : ids } }); note.set('duelHistory', null);
}

/** D08-01 on the phone. */
export async function phoneDuel(kit: Kit, data: Data): Promise<void> {
  const { id } = kit.run; await account(kit, 'phone', id);
  if (note.get('duelHistory') !== id) {
    const driver: string = note.get('driver') ?? await kit.card({ title: '10 trận với máy tính', text: ['Máy tính tự đánh và hay bỏ cầu sớm, nên mỗi điểm rất nhanh. Bạn chỉ cần chơi bên điện thoại.', 'Trang D08 phải đang mở trên máy tính, trong một cửa sổ nhìn thấy được.'],
      note: 'Nếu chọn "Để máy đánh thay", kết quả ghi rõ là không có người chơi.', buttons: { person: 'Tôi tự đánh', auto: 'Để máy đánh thay' } });
    note.set('driver', driver); await kit.call('POST', `/duel?run=${id}`, { started: true, fresh: !data.matches }); await play(kit, 'phone', id, driver, data);
  }
  await history(kit, 'phone', id); kit.say('Chờ máy tính đọc lại lịch sử…');
  let duel: Duel | null = null; for (let i = 0; i < 150 && !(duel?.history?.pc && duel.history.phone); i++) { duel = await kit.call('GET', `/duel?run=${id}`); await kit.pause(pollMs); }
  Object.assign(data, duel ?? {}); kit.touch('D08-01'); note.set('driver', null); signOut();
}
/** The PC side of D08-01: waits for a phone, plays its ten matches, then waits for the next one. */
export async function pcSide(kit: Kit): Promise<never> {
  for (;;) {
    const again = note.get('duelHistory') as string | null; if (again) { await account(kit, 'pc', again); await history(kit, 'pc', again); }
    const { duels } = await kit.call('GET', '/duels') as { duels: Duel[] } ?? { duels: [] }, next = duels.find(d => d.started && !d.history?.pc);
    if (next) { await account(kit, 'pc', next.run); await play(kit, 'pc', next.run, 'auto'); }
    const done = duels.filter(d => d.history?.pc).length;
    kit.say(`Phía máy tính của D08-01 · ${done ? `đã xong ${done} điện thoại · ` : ''}chờ điện thoại bấm "10 trận với máy tính". Giữ cửa sổ này hiện trên màn hình.`); await kit.pause(1000);
  }
}
