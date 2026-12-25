import { describe, expect, it, vi } from 'vitest';
import type { Side } from '../../src/game/types';
import { LOBBY_VERSION, type LobbyMessage, type LobbyRequest, type RoomState } from '../../src/net/LobbyProtocol';
import { PROTOCOL_VERSION, encodePlayer, type MatchEvent, type Snapshot } from '../../src/net/Protocol';
import { OnlineSession, onlineConfig, type SocketLike } from '../../src/online/OnlineSession';
import type { Service } from '../../src/online/service';
import { PlayerController } from '../../src/player/PlayerController';

const COURT = 'jerry-outdoor' as const;
class FakeSocket implements SocketLike {
  bufferedAmount = 0; readyState = 0; closedWith: number | null = null;
  readonly sent: LobbyRequest[] = [];
  onopen: (() => void) | null = null; onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null; onerror: (() => void) | null = null;
  send(text: string) { this.sent.push(JSON.parse(text)); }
  close(code = 1000) { this.closedWith = code; this.readyState = 3; }
  open() { this.readyState = 1; this.onopen?.(); }
  say(m: LobbyMessage) { this.onmessage?.({ data: JSON.stringify(m) }); }
  /** The connection ends without this end having asked for it. */
  end(code: number) { this.readyState = 3; this.onclose?.({ code }); }
  get requests() { return this.sent.filter(m => m.type !== 'input'); }
  get packets() { return this.sent.filter(m => m.type === 'input'); }
}
const me = { id: 1, name: 'Lan', avatar: null };
const room = (state: RoomState['state'], own: Side = 'near', extra: Partial<RoomState> = {}, away?: { side: Side; graceMs: number }): RoomState => ({
  format: 'singles', code: 'ABC234', points: 11, court: COURT, state,
  players: ([['near', own === 'near' ? 1 : 2], ['far', own === 'near' ? 2 : 1]] as const).slice(0, state === 'waiting' ? 1 : 2).map(([side, id]) => ({
    seat: side === 'near' ? 's1' : 's2', id, name: 'P' + id, avatar: null, character: id === 1 ? 'mai' : 'bona', side, connected: away?.side !== side, rematch: false,
    ...(away?.side === side && { graceMs: away.graceMs }),
  })), ...extra });
const snapshot = (match: string, tick: number, events: MatchEvent[] = [], winner: Side | null = null): Snapshot => ({
  v: PROTOCOL_VERSION, match, tick, ack: 0, phase: 'serving', rally: 0, score: { near: 0, far: 0 }, server: 'near', winner, placement: 1,
  own: encodePlayer(new PlayerController('kai', 'near')), foe: [0, 0, -3, 3.142], shuttle: { pos: [0, 1, 3], vel: [0, 0, 0], hitter: null, live: false, held: true },
  events, echoes: [[1, tick]],
});

/** A session on a clock and timers the test moves. */
function setup(token: (refused: string | null) => Promise<string | null> = async () => 'tok', prepare?: () => Promise<void>, service?: () => Promise<Service>) {
  let now = 1000, timers: { at: number; run: () => void }[] = [];
  const sockets: FakeSocket[] = [], seen = new Map<string, string>(), events = new EventTarget();
  const supply = vi.fn(token);
  const session = new OnlineSession({
    url: 'wss://jbam.test/badminton/ws', token: supply, events, now: () => now, prepare, service,
    open: () => { const s = new FakeSocket(); sockets.push(s); return s; },
    later: (ms, run) => { const t = { at: now + ms, run }; timers.push(t); return () => { timers = timers.filter(o => o !== t); }; },
    memory: { getItem: k => seen.get(k) ?? null, setItem: (k, v) => void seen.set(k, v), removeItem: k => void seen.delete(k) },
  });
  const flush = async () => { for (let n = 0; n < 5; n++) await Promise.resolve(); };
  const h = {
    session, sockets, supply, seen, events, flush,
    get now() { return now; }, get socket() { return sockets.at(-1)!; },
    /** Let time pass, running timers in order. */
    async pass(ms: number) {
      for (const end = now + ms; ;) {
        const next = timers.filter(t => t.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!next) { now = end; break; }
        timers = timers.filter(t => t !== next); now = Math.max(now, next.at); next.run(); await flush();
      }
      await flush();
    },
    /** Time passes with every timer asleep, as in a frozen tab. */
    sleep(ms: number) { now += ms; },
    async welcome(seated = false) { await flush(); h.socket.open(); h.socket.say({ type: 'welcome', user: me, seated }); await flush(); },
    async lobby() { session.connect(); await h.welcome(); },
    async playing(own: Side = 'near', match = 'm.1') {
      session.create({ points: 11, court: COURT, character: 'mai' }); await h.welcome();
      h.socket.say({ type: 'room', room: room('playing', own) }); h.socket.say({ type: 'start', match, side: own });
    },
  };
  return h;
}

describe('getting into a room', () => {
  it('connects on the first request, says hello first and then asks', async () => {
    const h = setup();
    expect(h.session.state.status).toBe('idle');
    h.session.create({ points: 21, court: COURT, character: 'mai' });
    expect(h.session.state).toMatchObject({ status: 'connecting', busy: true });
    await h.flush(); h.socket.open();
    expect(h.socket.sent).toEqual([{ type: 'hello', v: LOBBY_VERSION, token: 'tok', fresh: true }]);
    h.socket.say({ type: 'welcome', user: me, seated: false });
    expect(h.socket.sent.at(-1)).toEqual({ type: 'create', points: 21, court: COURT, character: 'mai' });
    h.socket.say({ type: 'room', room: room('waiting') });
    expect(h.session.state).toMatchObject({ status: 'room', busy: false, side: 'near', user: me, room: { code: 'ABC234' } });
    expect(h.sockets).toHaveLength(1);
  });

  it('quick match queues, counts the wait and can be cancelled', async () => {
    const h = setup();
    h.session.quick({ court: COURT, character: 'mai' }); await h.welcome();
    h.socket.say({ type: 'queued' });
    expect(h.session.state.status).toBe('queued');
    await h.pass(3000);
    expect(h.session.queuedMs).toBe(3000);
    h.session.leave();
    expect(h.session.state.status).toBe('lobby');
    expect(h.socket.sent.at(-1)).toEqual({ type: 'leave' });
    // A match found just before the server read "leave" must not appear any more.
    h.socket.say({ type: 'room', room: room('playing') }); h.socket.say({ type: 'start', match: 'x', side: 'near' });
    expect(h.session.state).toMatchObject({ status: 'lobby', room: null });
    h.socket.say({ type: 'closed', reason: 'forfeit', side: 'near' });
    expect(h.session.state).toMatchObject({ status: 'lobby', ended: null });
    h.session.quick({ court: COURT, character: 'mai' });
    h.socket.say({ type: 'queued' });
    expect(h.session.state.status).toBe('queued');
  });

  it.each(['no-room', 'room-full', 'server-full', 'rate-limited', 'bad-request'] as const)('a refusal (%s) is shown and leaves the lobby usable', async code => {
    const h = setup();
    h.session.join('ABC234', 'mai'); await h.welcome();
    h.socket.say({ type: 'error', code, message: 'x' });
    expect(h.session.state).toMatchObject({ status: 'lobby', busy: false, problem: code });
    h.session.join('ABC235', 'mai');
    expect(h.session.state.problem).toBeNull();
    expect(h.socket.sent.at(-1)).toEqual({ type: 'join', code: 'ABC235', character: 'mai' });
  });

  it('a running match wins over a new request', async () => {
    const h = setup();
    h.session.create({ points: 11, court: COURT, character: 'mai' }); await h.welcome(true);
    h.socket.say({ type: 'room', room: room('playing', 'near', { code: 'ZZZ222' }) });
    expect(h.session.state).toMatchObject({ busy: false, room: { code: 'ZZZ222' } });
    expect(h.socket.requests).toHaveLength(1);
  });

  it.each(['waiting', 'over'] as const)('a forgotten %s room is left for the new request', async state => {
    const h = setup();
    h.session.join('ABC234', 'mai'); await h.welcome(true);
    h.socket.say({ type: 'room', room: room(state, 'near', { code: 'ZZZ222' }) });
    expect(h.session.state).toMatchObject({ busy: true, room: null });
    expect(h.socket.requests.slice(1)).toEqual([{ type: 'leave' }, { type: 'join', code: 'ABC234', character: 'mai' }]);
    h.socket.say({ type: 'closed', reason: 'left', side: 'near' }); h.socket.say({ type: 'room', room: room('playing', 'far') });
    expect(h.session.state).toMatchObject({ busy: false, ended: null, room: { code: 'ABC234' } });
  });

  it('a link to the room it already sits in just shows that room', async () => {
    const h = setup();
    h.session.join('ABC234', 'mai'); await h.welcome(true);
    h.socket.say({ type: 'room', room: room('waiting') });
    expect(h.session.state).toMatchObject({ busy: false, room: { code: 'ABC234' } });
    expect(h.socket.requests).toHaveLength(1);
  });

  it('remembers its seat, so a reloaded page finds the match again', async () => {
    const h = setup();
    expect(h.session.resume()).toBe(false);
    await h.playing();
    expect(h.seen.size).toBe(1);
    h.session.dispose();
    expect(h.socket.requests.some(m => m.type === 'leave')).toBe(false);
    expect(h.seen.size).toBe(1);
    const again = setup(); again.seen.set([...h.seen.keys()][0], '1');
    expect(again.session.resume()).toBe(true);
    await again.welcome(false);
    expect(again.session.state).toMatchObject({ status: 'lobby', ended: { reason: 'gone' } });
    expect(again.seen.size).toBe(0);
  });
});

describe('the NetClient of a match', () => {
  it('is new on every start, with the own character, and speaks at once', async () => {
    const h = setup(); await h.playing('far');
    const first = h.session.client!;
    expect(first.player.side).toBe('far');
    expect(first.player.motion.hand).toBe(-1);
    expect(h.socket.packets).toHaveLength(1);
    expect(h.session.state).toMatchObject({ side: 'far', matchNo: 1, startNo: 1 });
    h.socket.say({ type: 'start', match: 'm.2', side: 'far' });
    expect(h.session.client).not.toBe(first);
    expect(h.session.state).toMatchObject({ matchNo: 1, startNo: 2 });
    expect(h.socket.packets.at(-1)).toMatchObject({ packet: { match: 'm.2', id: 1 } });
  });

  it('drops the effects of the first snapshot only', async () => {
    const h = setup(); await h.playing();
    const event = (id: number, tick: number): MatchEvent => ({ id, tick, type: 'rally', rally: id, winner: 'near', call: 'in', score: { near: id, far: 0 }, server: 'near' });
    h.socket.say({ type: 'snapshot', snapshot: snapshot('m.1', 500, [event(1, 100)]) });
    expect(h.session.client!.effects).toEqual([]);
    expect(h.session.client!.rallies).toHaveLength(1);
    h.socket.say({ type: 'snapshot', snapshot: snapshot('m.1', 506, [event(2, 505)]) });
    expect(h.session.client!.effects).toHaveLength(1);
  });

  it('runs at 120 ticks a second whatever the timer does', async () => {
    const h = setup(); await h.playing();
    const advance = vi.spyOn(h.session.client!, 'advance');
    await h.pass(1000);
    expect(advance.mock.calls.length).toBeGreaterThanOrEqual(118); expect(advance.mock.calls.length).toBeLessThanOrEqual(121);
    advance.mockClear();
    // A background tab wakes once a second: the ticks are caught up, in a single packet.
    const packets = h.socket.packets.length;
    h.sleep(1000); h.session.pump();
    expect(advance.mock.calls.length).toBeGreaterThanOrEqual(119); expect(advance.mock.calls.length).toBeLessThanOrEqual(121);
    expect(h.socket.packets.length).toBe(packets + 1);
    // Received messages move it too: they are not throttled.
    advance.mockClear(); h.sleep(50);
    h.socket.say({ type: 'snapshot', snapshot: snapshot('m.1', 700) });
    expect(advance.mock.calls.length).toBeGreaterThanOrEqual(5);
    // Longer gaps are skipped, never replayed in full.
    advance.mockClear(); h.sleep(60_000); h.session.pump();
    expect(advance.mock.calls.length).toBe(onlineConfig.maxCatchUpTicks);
  });

  it('stands still while a player is away and goes on with a new client', async () => {
    const h = setup(); await h.playing();
    const first = h.session.client!, advance = vi.spyOn(first, 'advance');
    h.socket.say({ type: 'room', room: room('playing', 'near', {}, { side: 'far', graceMs: 30_000 }) });
    advance.mockClear();
    await h.pass(4000);
    expect(advance).not.toHaveBeenCalled();
    expect(h.session.state.away).toBe('far');
    expect(h.session.graceMs).toBe(26_000);
    h.socket.say({ type: 'room', room: room('playing') });
    await h.pass(100);
    expect(advance).not.toHaveBeenCalled();
    h.socket.say({ type: 'start', match: 'm.2', side: 'near' });
    expect(h.session.state).toMatchObject({ away: null, matchNo: 1, startNo: 2 });
    expect(h.session.graceMs).toBeNull();
    expect(h.session.client).not.toBe(first);
  });

  it('keeps the last picture until the new client has one', async () => {
    const h = setup(); await h.playing();
    expect(h.session.picture()).toBeNull();
    h.socket.say({ type: 'snapshot', snapshot: snapshot('m.1', 500) });
    expect(h.session.picture()!.phase).toBe('serving');
    h.socket.say({ type: 'start', match: 'm.2', side: 'near' });
    expect(h.session.picture()!.phase).toBe('serving');
  });

  it('carries an open menu over to the next client', async () => {
    const h = setup(); await h.playing();
    h.session.setMenuOpen(true);
    expect(h.session.client!.menuOpen).toBe(true);
    h.socket.say({ type: 'start', match: 'm.2', side: 'near' });
    expect(h.session.client!.menuOpen).toBe(true);
    h.session.setMenuOpen(false);
    expect(h.session.client!.menuOpen).toBe(false);
  });

  it('shows the result, asks for a rematch and follows the swapped sides', async () => {
    const h = setup(); await h.playing();
    h.socket.say({ type: 'room', room: room('over', 'near', { result: { winner: 'near', score: { near: 11, far: 4 } } }) });
    expect(h.session.state.room!.result!.winner).toBe('near');
    const sent = h.socket.packets.length; await h.pass(500);
    expect(h.socket.packets).toHaveLength(sent);
    h.session.rematch();
    expect(h.socket.sent.at(-1)).toEqual({ type: 'rematch' });
    h.socket.say({ type: 'room', room: room('playing', 'far') });
    expect(h.session.state).toMatchObject({ side: 'far', matchNo: 2 });
    expect(h.session.picture()).toBeNull();
    h.socket.say({ type: 'start', match: 'n.1', side: 'far' });
    expect(h.session.client!.player.side).toBe('far');
  });

  it('tells who ended the match', async () => {
    const h = setup(); await h.playing();
    h.socket.say({ type: 'closed', reason: 'forfeit', side: 'far' });
    expect(h.session.state).toMatchObject({ status: 'lobby', room: null, ended: { reason: 'forfeit', mine: false } });
    expect(h.session.client).toBeNull();
    expect(h.seen.size).toBe(0);
  });
});

describe('losing the connection', () => {
  it.each([1006, 1001, 4004])('reconnects by itself after %i and continues the match', async code => {
    const h = setup(); await h.playing();
    const old = h.socket;
    old.end(code);
    expect(h.session.state).toMatchObject({ status: 'reconnecting', room: { state: 'playing' } });
    expect(h.session.graceMs).toBe(onlineConfig.graceMs.playing);
    await h.pass(onlineConfig.retryMs);
    expect(h.sockets).toHaveLength(2);
    await h.welcome(true);
    h.socket.say({ type: 'room', room: room('playing') }); h.socket.say({ type: 'start', match: 'm.9', side: 'near' });
    expect(h.session.state).toMatchObject({ status: 'room', matchNo: 1, startNo: 2 });
    // Late words of the old socket change nothing.
    const client = h.session.client;
    old.say({ type: 'closed', reason: 'error' }); old.say({ type: 'start', match: 'm.1', side: 'far' }); old.end(1006);
    expect(h.session.client).toBe(client);
    expect(h.session.state.status).toBe('room');
  });

  it('waits longer after each failure and gives up when the grace time is over', async () => {
    const h = setup(); await h.playing();
    h.socket.end(1006);
    const at: number[] = [], from = h.now;
    for (let n = 0; n < 40 && h.session.state.status === 'reconnecting'; n++) {
      const count = h.sockets.length;
      while (h.sockets.length === count && h.session.state.status === 'reconnecting') await h.pass(50);
      if (h.sockets.length > count) { at.push(h.now - from); h.socket.end(1006); }
    }
    expect(at[0]).toBeLessThanOrEqual(1000);
    expect(at[2] - at[1]).toBeGreaterThan(at[1] - at[0]);
    expect(at.at(-1)).toBeLessThanOrEqual(onlineConfig.graceMs.playing + 100);
    expect(h.session.state).toMatchObject({ status: 'failed', problem: 'lost', room: null });
    const count = h.sockets.length; await h.pass(60_000);
    expect(h.sockets).toHaveLength(count);
    h.session.retry(); await h.flush();
    expect(h.sockets).toHaveLength(count + 1);
  });

  it('says so when the seat is gone on return', async () => {
    const h = setup(); await h.playing();
    h.socket.end(1006); await h.pass(1000); await h.welcome(false);
    expect(h.session.state).toMatchObject({ status: 'lobby', room: null, ended: { reason: 'gone' } });
    expect(h.session.client).toBeNull();
  });

  it('asks again for a quick match, since the queue place is lost', async () => {
    const h = setup();
    h.session.quick({ court: COURT, character: 'mai' }); await h.welcome(); h.socket.say({ type: 'queued' });
    h.socket.end(1006); await h.pass(1000); await h.welcome();
    expect(h.socket.sent.at(-1)).toEqual({ type: 'quick', court: COURT, character: 'mai' });
  });

  it('does not reconnect a lobby nobody uses', async () => {
    const h = setup(); await h.lobby();
    h.socket.end(1006); await h.pass(10_000);
    expect(h.session.state.status).toBe('idle');
    expect(h.sockets).toHaveLength(1);
  });

  it('treats a silent server as a lost connection, but not a blocked page', async () => {
    const h = setup(); await h.playing();
    h.socket.say({ type: 'snapshot', snapshot: snapshot('m.1', 500) });
    h.sleep(8000); h.session.pump();
    expect(h.session.state.status).toBe('room');
    await h.pass(onlineConfig.silentMs + 500);
    expect(h.session.state.status).toBe('reconnecting');
  });

  it('tries at once when the network or the page comes back', async () => {
    const h = setup(); await h.playing();
    h.socket.end(1006); await h.pass(600); h.socket.end(1006); await h.pass(1100); h.socket.end(1006);
    const count = h.sockets.length;
    h.events.dispatchEvent(new Event('online')); await h.flush();
    expect(h.sockets).toHaveLength(count + 1);
  });

  it('gives up on a socket that never answers', async () => {
    const h = setup(); h.session.connect(); await h.flush();
    const first = h.socket; await h.pass(onlineConfig.answerMs + 1000);
    expect(first.closedWith).not.toBeNull();
    expect(h.sockets.length).toBeGreaterThan(1);
  });
});

describe('sign-in and final refusals', () => {
  it('renews a refused token once and goes on', async () => {
    const h = setup(async refused => refused === 'old' ? 'new' : 'old');
    h.session.join('ABC234', 'mai'); await h.flush(); h.socket.open();
    h.socket.say({ type: 'error', code: 'auth', message: '' }); h.socket.end(4001); await h.flush();
    expect(h.supply.mock.calls).toEqual([[null], ['old']]);
    h.socket.open();
    expect(h.socket.sent[0]).toMatchObject({ type: 'hello', token: 'new' });
    h.socket.end(4001); await h.flush();
    expect(h.session.state).toMatchObject({ status: 'failed', problem: 'auth' });
    expect(h.sockets).toHaveLength(2);
  });

  it('coming back to the page does not disturb a renewal', async () => {
    let give = (_: string) => {};
    const h = setup(refused => refused ? new Promise(resolve => { give = resolve; }) : Promise.resolve('old'));
    h.session.connect(); await h.flush(); h.socket.open(); h.socket.end(4001);
    for (const name of ['focus', 'visibilitychange', 'online']) h.events.dispatchEvent(new Event(name));
    give('new'); await h.flush(); h.socket.open();
    expect(h.sockets).toHaveLength(2);
    expect(h.socket.sent[0]).toMatchObject({ token: 'new' });
  });

  it('reports being signed out', async () => {
    const h = setup(async () => null);
    h.session.connect(); await h.flush();
    expect(h.session.state).toMatchObject({ status: 'failed', problem: 'signed-out' });
    expect(h.sockets).toHaveLength(0);
  });

  it('keeps trying when the token cannot be renewed because the network is down', async () => {
    let down = true;
    const h = setup(async () => { if (down) throw new Error('offline'); return 'tok'; });
    h.session.connect(); await h.flush();
    expect(h.session.state.status).toBe('connecting');
    down = false; await h.pass(1000);
    expect(h.sockets).toHaveLength(1);
  });

  it.each([[4003, 'replaced'], [4000, 'version'], [1008, 'policy'], [1009, 'policy']] as const)('never reconnects by itself after %i', async (code, problem) => {
    const h = setup(); await h.playing();
    h.socket.end(code); await h.pass(60_000);
    h.events.dispatchEvent(new Event('online')); await h.flush();
    expect(h.sockets).toHaveLength(1);
    expect(h.session.state).toMatchObject({ status: 'failed', problem, room: null });
    expect(h.session.client).toBeNull();
  });

  it('4002 ends a new request but not a running match', async () => {
    const h = setup(); h.session.connect(); await h.flush(); h.socket.open();
    h.socket.say({ type: 'error', code: 'server-full', message: '' }); h.socket.end(4002);
    expect(h.session.state).toMatchObject({ status: 'failed', problem: 'server-full' });
    const other = setup(); await other.playing(); other.socket.end(1006); await other.pass(1000);
    other.socket.open(); other.socket.end(4002);
    expect(other.session.state.status).toBe('reconnecting');
  });

  it('a token that arrives after closing opens nothing', async () => {
    let give = (_: string) => {};
    const h = setup(() => new Promise(resolve => { give = resolve; }));
    h.session.connect(); h.session.close(); give('tok'); await h.flush();
    expect(h.sockets).toHaveLength(0);
    expect(h.session.state.status).toBe('idle');
  });

  it('closing gives up the seat, so nobody waits for a player who signed out', async () => {
    const h = setup(); await h.playing();
    const { socket } = h; h.session.close();
    expect(socket.sent.at(-1)).toEqual({ type: 'leave' });
    expect(socket.closedWith).toBe(1000);
    expect(h.session.state).toMatchObject({ status: 'idle', room: null });
  });

  it('ignores a broken message', async () => {
    const h = setup(); await h.lobby();
    h.socket.onmessage!({ data: '{' }); h.socket.onmessage!({ data: 'null' }); h.socket.onmessage!({ data: new ArrayBuffer(2) });
    expect(h.session.state.status).toBe('lobby');
  });
});

describe('D08-04 · what the operator has switched off', () => {
  it('is asked for without a socket or a token, and only when somebody asks', async () => {
    const answers: Service[] = ['down', ['matchmaking']], service = vi.fn(async () => answers.shift()!), h = setup(undefined, undefined, service);
    await h.pass(60_000);
    expect(service).not.toHaveBeenCalled();
    await h.session.check();
    expect(h.session.state).toMatchObject({ status: 'idle', service: 'down' });
    await h.session.check();
    expect(h.session.state.service).toEqual(['matchmaking']);
    expect(h.sockets).toHaveLength(0); expect(h.supply).not.toHaveBeenCalled();
  });
  it('keeps the newest answer when an older one arrives late', async () => {
    const answers: ((service: Service) => void)[] = [];
    const h = setup(undefined, undefined, vi.fn(() => new Promise<Service>(resolve => { answers.push(resolve); })));
    const first = h.session.check(), second = h.session.check();
    answers[1]!(['matchmaking']); await second;
    answers[0]!('down'); await first;
    expect(h.session.state.service).toEqual(['matchmaking']);
  });
  it('comes with the welcome, which wins over a slower answer; an older server names nothing', async () => {
    let answer!: (service: Service) => void;
    const service = vi.fn(() => new Promise<Service>(resolve => { answer = resolve; })), h = setup(undefined, undefined, service);
    const asked = h.session.check();
    h.session.connect(); await h.flush(); h.socket.open(); h.socket.say({ type: 'welcome', user: me, off: ['chat'] });
    answer('down'); await asked;
    expect(h.session.state.service).toEqual(['chat']);
    await h.session.check();
    expect(service).toHaveBeenCalledTimes(1);
    // The server restarts: what it had switched off says nothing about the next one.
    h.socket.end(1001);
    expect(h.session.state).toMatchObject({ status: 'idle', service: [] });
    await h.lobby();
    expect(h.session.state.service).toEqual([]);
  });
});

describe('getting the court ready', () => {
  it('starts the clock of a match only when its characters are loaded', async () => {
    let ready!: () => void;
    const h = setup(undefined, () => new Promise(resolve => { ready = resolve; }));
    await h.playing();
    await h.pass(500);
    expect(h.socket.packets).toHaveLength(0);
    ready(); await h.flush();
    await h.pass(500);
    expect(h.socket.packets.length).toBeGreaterThan(0);
  });
  it('forgets a court that got ready after the player had left', async () => {
    let ready!: () => void;
    const h = setup(undefined, () => new Promise(resolve => { ready = resolve; }));
    await h.playing();
    h.session.leave();
    ready(); await h.pass(500);
    expect(h.socket.packets).toHaveLength(0);
  });
});
