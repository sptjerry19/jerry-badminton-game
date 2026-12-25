import { beforeEach, describe, expect, it } from 'vitest';
import { Lobby, type AuthResult, type Connection, type LobbyMatch, type MatchSetup } from '../../server/Lobby';
import { lobbyConfig } from '../../server/LobbyConfig';
import { COURT_VISUALS } from '../../src/court/CourtRegistry';
import { LOBBY_VERSION, ROOM_CODE, type LobbyMessage, type RoomState } from '../../src/net/LobbyProtocol';
import { netConfig } from '../../src/net/NetConfig';
import type { Side } from '../../src/game/types';

const STEP_MS = 1000 / netConfig.tickRate;
let clock = 0;
let lobby: Lobby;
let matches: FakeMatch[] = [];
let logged: string[] = [];
let failCreate = false;

/** Stands in for the simulation: counts ticks and records what reaches it. */
class FakeMatch implements LobbyMatch {
  ticks = 0; joins = 0; winner: Side | null = null; settled = false; broken = false;
  score = { near: 0, far: 0 };
  readonly got: [Side | undefined, unknown][] = [];
  constructor(readonly setup: MatchSetup) {}
  get decided() { return this.winner; }
  rejoin(side: Side) { return `${matches.indexOf(this)}-${side}-${++this.joins}`; }
  receive(side: Side | undefined, raw: unknown) { this.got.push([side, raw]); }
  step() {
    if (this.broken) throw new Error('boom');
    this.ticks++;
    return (['near', 'far'] as const).map(side => ({ side, snapshot: { tick: this.ticks } as never }));
  }
  end(winner: Side) { this.winner = winner; this.score[winner] = 11; this.settled = true; }
}

/** One browser tab as the server sees it. */
class Tab implements Connection {
  buffered = 0;
  readonly got: LobbyMessage[] = [];
  closed: number | null = null;
  readonly client = lobby.open(this);
  send(text: string) {
    const m = JSON.parse(text) as LobbyMessage;
    this.got.push(m);
    // The court is ready as soon as the server asks for it.
    if (m.type === 'room' && m.room.state === 'loading') queueMicrotask(() => this.say({ type: 'loaded', ok: true, rev: m.room.rev }));
  }
  close(code: number) { this.closed = code; }
  say(message: unknown) { lobby.receive(this.client, JSON.stringify(message)); }
  drop() { lobby.drop(this.client); }
  of<T extends LobbyMessage['type']>(type: T) { return this.got.filter(m => m.type === type) as Extract<LobbyMessage, { type: T }>[]; }
  get room(): RoomState | undefined { return this.of('room').at(-1)?.room; }
  get errors() { return this.of('error').map(e => e.code); }
  ready() { this.say({ type: 'ready', ready: true, rev: this.room?.rev }); }
  accept() { this.say({ type: 'accept', offer: this.of('offer').at(-1)?.offer.id }); }
  /** Answer the latest `start`, as NetClient does before its first snapshot. */
  input() { this.say({ type: 'input', packet: { match: this.of('start').at(-1)?.match, id: 1 } }); }
}
const settle = async () => { for (let n = 0; n < 12; n++) await Promise.resolve(); };
const hello = (token: string) => ({ type: 'hello', v: LOBBY_VERSION, token });
async function enter(id: number) { const tab = new Tab(); tab.say(hello(`user-${id}`)); await settle(); return tab; }
/** Let time pass the way the server's timer does. */
function pass(ms: number, step = 50) { for (const end = clock + ms; clock < end;) { clock = Math.min(end, clock + step); lobby.tick(); } }
/** Pass time while the given tabs keep talking. */
function play(ms: number, ...tabs: Tab[]) { for (let t = 0; t < ms; t += 50) { tabs.forEach(tab => tab.input()); pass(50); } }

const create = { type: 'create', points: 21, court: 'jerry-outdoor', character: 'bona' };
const quick = { type: 'quick', court: 'training-center', character: 'jerry' };
async function pair(points: 11 | 21 = 21) {
  const a = await enter(1), b = await enter(2);
  a.say({ ...create, points });
  b.say({ type: 'join', code: a.room!.code, character: 'mai' });
  a.ready(); b.ready();
  await settle();
  return { a, b, match: matches.at(-1)! };
}
async function playing() {
  const table = await pair();
  table.a.input(); table.b.input(); pass(50);
  expect(table.match.ticks).toBeGreaterThan(0);
  return table;
}

function open(limits = {}) {
  lobby = new Lobby({
    now: () => clock,
    authenticate: async (token): Promise<AuthResult> => token === 'down' ? { error: 'auth-unavailable' }
      : token.startsWith('user-') ? { user: { id: Number(token.slice(5)), name: `Tên ${token.slice(5)}`, avatar: null } } : { error: 'auth' },
    createMatch: async setup => { if (failCreate) throw new Error('no model'); const m = new FakeMatch(setup); matches.push(m); return m; },
    limits, log: (event, detail) => logged.push(JSON.stringify([event, detail])),
  });
}
beforeEach(() => { clock = 1000; matches = []; logged = []; failCreate = false; open(); });

describe('hello', () => {
  it('welcomes with the identity Jbam gave, never the one claimed', async () => {
    const tab = new Tab();
    tab.say({ ...hello('user-7'), user: { id: 1 }, id: 1 });
    await settle();
    expect(tab.got).toEqual([{ type: 'welcome', user: { id: 7, name: 'Tên 7', avatar: null }, seated: false }]);
  });

  it.each([
    ['version', { ...hello('user-1'), v: 99 }],
    // Builds from before the eight courts fail on a court they do not know, so they are sent to reload instead.
    ['version', { ...hello('user-1'), v: 2 }], ['auth', hello('forged')], ['auth-unavailable', hello('down')],
    ['bad-request', hello('')], ['bad-request', hello('user-1\r\nX: 1')], ['bad-request', hello('x'.repeat(5000))],
    ['bad-request', { type: 'hello', v: LOBBY_VERSION, token: 5 }], ['bad-request', create],
  ])('refuses with %s and closes', async (code, message) => {
    const tab = new Tab();
    tab.say(message); await settle();
    expect(tab.errors).toEqual([code]);
    expect(tab.closed).not.toBeNull();
  });

  it('closes a socket that has not signed in after 10 s, and only that one', async () => {
    const silent = new Tab(), known = await enter(1);
    pass(9_900);
    expect(silent.closed).toBeNull();
    pass(200);
    expect(silent.closed).not.toBeNull();
    expect(known.closed).toBeNull();
  });

  it('ignores an answer that arrives after the socket closed', async () => {
    const tab = new Tab(), next = new Tab();
    tab.say(hello('user-1')); tab.drop(); await settle();
    expect(tab.got).toEqual([]);
    next.say(hello('user-1')); await settle();
    expect(next.of('welcome')).toHaveLength(1);
  });

  it('never logs a token', async () => {
    await enter(1); const bad = new Tab(); bad.say(hello('secret-token')); await settle(); await playing();
    expect(logged.join()).not.toMatch(/secret-token|user-\d/);
  });
});

describe('courts', () => {
  const courts = ['jerry-outdoor', 'training-center', 'professional-arena', 'school-court', 'sunset-park', 'rooftop-court', 'night-stadium', 'championship-arena'];
  it('are the ones the client lists', () => { expect(Object.keys(COURT_VISUALS).sort()).toEqual([...courts].sort()); });

  it.each(courts)('%s can be created, configured and searched with', async court => {
    const host = await enter(1), a = await enter(2), b = await enter(3), other = courts.find(c => c !== court)!;
    host.say({ ...create, court }); expect(host.room).toMatchObject({ court });
    host.say({ type: 'configure', points: 21, court: other }); expect(host.room).toMatchObject({ court: other });
    host.say({ type: 'configure', points: 21, court }); expect(host.room).toMatchObject({ court });
    a.say({ ...quick, court }); b.say(quick);
    for (const tab of [a, b]) expect(tab.of('offer').at(-1)!.offer.court).toBe(court);
    expect([...host.errors, ...a.errors, ...b.errors]).toEqual([]);
  });

  it.each(['moon-base', 'toString', '', null])('refuses %j', async court => {
    const tab = await enter(1);
    tab.say({ ...create, court }); tab.say({ ...quick, court });
    expect(tab.errors).toEqual(['bad-request', 'bad-request']); expect(lobby.stats).toMatchObject({ rooms: 0, queue: 0 });
    tab.say(create); tab.say({ type: 'configure', points: 21, court });
    expect(tab.errors).toHaveLength(3); expect(tab.room!.court).toBe('jerry-outdoor');
  });
});

describe('private room', () => {
  it('gives a readable code, then starts with both characters when a friend joins', async () => {
    const { a, b, match } = await pair();
    expect(a.of('room')[0].room).toMatchObject({ state: 'waiting', points: 21, court: 'jerry-outdoor', players: [{ id: 1, side: 'near', character: 'bona' }] });
    expect(a.room!.code).toMatch(ROOM_CODE);
    expect(b.room).toEqual(a.room);
    expect(b.room).toMatchObject({ state: 'playing', players: [{ id: 1, side: 'near' }, { id: 2, side: 'far', character: 'mai', connected: true }] });
    expect(match.setup).toMatchObject({ points: 21, characters: { near: 'bona', far: 'mai' } });
    expect(a.of('start')).toEqual([{ type: 'start', match: expect.any(String), side: 'near' }]);
    expect(b.of('start')[0].side).toBe('far');
  });

  it('refuses a wrong code, a full room and a second seat', async () => {
    const { a, b } = await pair(), c = await enter(3);
    c.say({ type: 'join', code: 'AAAAAA', character: 'kai' });
    c.say({ type: 'join', code: a.room!.code, character: 'kai' });
    expect(c.errors).toEqual(['no-room', 'room-full']);
    b.say(create); b.say(quick);
    expect(b.errors).toEqual(['bad-request', 'bad-request']);
  });

  it('answers a join to the room one already sits in with its state', async () => {
    const a = await enter(1);
    a.say(create); a.say({ type: 'join', code: a.room!.code, character: 'kai' });
    expect(a.of('room')).toHaveLength(2);
    expect(a.errors).toEqual([]);
  });

  it('limits guessed codes per account, also across reconnects, and recovers', async () => {
    const host = await enter(1); host.say(create);
    let guesser = await enter(2);
    const guess = (code: string) => guesser.say({ type: 'join', code, character: 'kai' });
    for (let n = 0; n < lobbyConfig.joinBurst; n++) guess('AAAAAA');
    guesser.drop(); guesser = await enter(2);
    guess(host.room!.code);
    expect(guesser.errors).toEqual(['rate-limited']);
    expect(matches).toHaveLength(0);
    pass(lobbyConfig.joinRefillMs + 100);
    guess(host.room!.code);
    expect(host.room!.players).toHaveLength(2);
  });

  it('expires after 10 minutes, and survives the host being away until then', async () => {
    const a = await enter(1); a.say(create); const { code } = a.room!;
    a.drop(); pass(60_000);
    const again = await enter(1);
    expect(again.of('welcome')[0].seated).toBe(true);
    expect(again.room).toMatchObject({ code, state: 'waiting' });
    pass(9 * 60_000);
    expect(again.of('closed')).toEqual([{ type: 'closed', reason: 'expired' }]);
    again.say(create);
    expect(again.room!.code).not.toBe(code);
  });

  it('stops at the room cap', async () => {
    open({ roomCap: 1 });
    const a = await enter(1), b = await enter(2);
    a.say(create); b.say(create);
    expect(b.errors).toEqual(['server-full']);
    a.say({ type: 'leave' }); b.say(create);
    expect(b.room!.state).toBe('waiting');
  });
});

describe('messages from the wire', () => {
  it.each([
    'x', 'null', '[]', '7', '{}', '{"type":"__proto__"}', '{"type":"input"}',
    ...[{ ...create, points: 5 }, { ...create, points: '11' }, { ...create, court: 'moon' }, { ...create, court: 'toString' },
      { ...create, character: 'constructor' }, { ...create, character: ['kai'] }, { type: 'join', code: 'aaaa', character: 'kai' },
      { type: 'join', code: ['AAAAAA'], character: 'kai' }, { type: 'join', code: 'AAAAAA' }, { ...quick, court: null }, hello('user-2'),
    ].map(m => JSON.stringify(m)),
  ])('answers %s with bad-request and lives on', async text => {
    const tab = await enter(1);
    lobby.receive(tab.client, text);
    expect(tab.errors).toEqual(['bad-request']);
    tab.say(create);
    expect(tab.room!.state).toBe('waiting');
  });

  it('drops what is over the budget and closes a flooding socket', async () => {
    const tab = await enter(1);
    for (let n = 0; n < 200; n++) tab.say({ type: 'nonsense' });
    expect(tab.errors.length).toBeLessThan(50);
    expect(tab.closed).toBeNull();
    for (let n = 0; n < lobbyConfig.maxOverBudget; n++) tab.say({ type: 'nonsense' });
    expect(tab.closed).not.toBeNull();
  });
});

describe('quick match', () => {
  it('pairs two strangers on the first one\'s court at 11 points', async () => {
    const a = await enter(1), b = await enter(2);
    a.say(quick); expect(a.of('queued')).toHaveLength(1);
    b.say({ ...quick, court: 'professional-arena', character: 'kai' }); a.accept(); b.accept(); await settle();
    expect(b.room).toMatchObject({ court: 'training-center', points: 11, players: [{ id: 1 }, { id: 2 }] });
    expect(matches).toHaveLength(1);
  });

  it('forgets a player who cancels, drops or opens a room', async () => {
    const [a, b, c, d] = [await enter(1), await enter(2), await enter(3), await enter(4)];
    a.say(quick); a.say({ type: 'leave' });
    expect(a.of('closed')).toEqual([{ type: 'closed', reason: 'left' }]);
    b.say(quick); b.drop();
    c.say(quick); c.say(create);
    d.say(quick); await settle();
    expect(d.room).toBeUndefined();
    expect(matches).toHaveLength(0);
  });

  it('never pairs an account with itself', async () => {
    const a = await enter(1); a.say(quick);
    const again = await enter(1); again.say(quick); again.say(quick); await settle();
    expect(matches).toHaveLength(0);
  });

  it('keeps the queue while rooms are full and pairs when one closes', async () => {
    open({ roomCap: 1, queueCap: 2 });
    const [a, b, c, d] = [await enter(1), await enter(2), await enter(3), await enter(4)];
    a.say(create); b.say(quick); c.say(quick); d.say(quick);
    expect(d.errors).toEqual(['server-full']);
    expect(b.room).toBeUndefined();
    a.say({ type: 'leave' }); b.accept(); c.accept(); await settle();
    expect(b.room).toMatchObject({ state: 'playing', players: [{ id: 2 }, { id: 3 }] });
  });
});

describe('play', () => {
  it('waits for both clients, then runs 120 ticks a second and sends each side its own snapshots', async () => {
    const { a, b, match } = await pair();
    pass(1000); a.input(); pass(1000);
    expect(match.ticks).toBe(0);
    b.input(); pass(50); const from = match.ticks;
    play(1000, a, b);
    expect(match.ticks - from).toBeCloseTo(1000 / STEP_MS, -1);
    expect(a.of('snapshot').length).toBe(match.ticks);
    expect(match.got.every(([side]) => side === 'near' || side === 'far')).toBe(true);
  });

  it('starts anyway when one client never speaks', async () => {
    const { match } = await pair();
    pass(lobbyConfig.readyMs + 100);
    expect(match.ticks).toBeGreaterThan(0);
  });

  it('takes the seat from the connection, whatever the packet says', async () => {
    const { b, match } = await playing();
    match.got.length = 0;
    b.say({ type: 'input', side: 'near', packet: { side: 'near', match: b.of('start')[0].match } });
    expect(match.got.map(([side]) => side)).toEqual(['far']);
  });

  it('skips a long stall instead of replaying it', async () => {
    const { a, b, match } = await playing(), before = match.ticks;
    a.input(); b.input(); clock += 4000; lobby.tick();
    expect(match.ticks - before).toBeLessThan(5);
  });

  it('skips snapshots for a slow socket only', async () => {
    const { a, b } = await playing(), before = b.of('snapshot').length, slow = a.of('snapshot').length;
    a.buffered = lobbyConfig.snapshotBufferBytes + 1;
    play(500, a, b);
    expect(a.of('snapshot')).toHaveLength(slow);
    expect(b.of('snapshot').length - before).toBeGreaterThan(50);
  });

  it('closes a failing room and leaves the others running', async () => {
    const { a, b, match } = await playing();
    const c = await enter(3), d = await enter(4);
    c.say(quick); d.say(quick); c.accept(); d.accept(); await settle(); c.input(); d.input(); pass(50);
    match.broken = true; play(100, a, b, c, d);
    expect(a.of('closed')).toEqual([{ type: 'closed', reason: 'error' }]);
    expect(b.of('closed')).toHaveLength(1);
    const before = matches[1].ticks; play(100, c, d);
    expect(matches[1].ticks).toBeGreaterThan(before);
  });

  it('closes the room when the match cannot be built', async () => {
    failCreate = true;
    const { a } = await pair().catch(() => ({ a: null as never }));
    expect(a.of('closed')).toEqual([{ type: 'closed', reason: 'error' }]);
  });

  it('leaving concedes', async () => {
    const { a, b } = await playing();
    a.say({ type: 'leave' });
    for (const tab of [a, b]) expect(tab.of('closed')).toEqual([{ type: 'closed', reason: 'forfeit', side: 'near' }]);
    b.say(create); expect(b.room!.state).toBe('waiting');
  });

  it('a leave while the match is being built does not start it', async () => {
    const a = await enter(1), b = await enter(2);
    a.say(quick); b.say(quick); a.accept(); b.accept(); b.say({ type: 'leave' }); await settle();
    expect(a.of('closed')).toHaveLength(1);
    expect(a.of('start')).toHaveLength(0);
  });
});

describe('lost connection', () => {
  it('pauses, then resumes with a fresh start for both once the player is back', async () => {
    const { a, b, match } = await playing(), old = a.of('start')[0].match;
    b.drop(); const ticks = match.ticks;
    expect(a.room!.players[1]).toMatchObject({ connected: false, graceMs: lobbyConfig.graceMs });
    pass(20_000);
    expect(match.ticks).toBe(ticks);
    const back = await enter(2);
    expect(back.got.map(m => m.type)).toEqual(['welcome', 'room', 'start']);
    expect(back.of('welcome')[0].seated).toBe(true);
    expect(a.room!.players[1]).toMatchObject({ connected: true });
    expect(a.room!.players[1].graceMs).toBeUndefined();
    expect(a.of('start')).toHaveLength(2);
    expect(a.of('start')[1].match).not.toBe(old);
    // A packet the replaced NetClient had under way neither counts as ready nor reaches the match.
    const got = match.got.length;
    a.say({ type: 'input', packet: { match: old, id: 9 } }); back.input(); pass(50);
    expect(match.ticks).toBe(ticks);
    expect(match.got).toHaveLength(got);
    a.input(); pass(50);
    expect(match.ticks).toBeGreaterThan(ticks);
    expect(match.ticks - ticks).toBeLessThan(10);
  });

  it('forfeits after 30 s', async () => {
    const { a, b } = await playing();
    b.drop(); pass(29_900);
    expect(a.of('closed')).toHaveLength(0);
    pass(200);
    expect(a.of('closed')).toEqual([{ type: 'closed', reason: 'forfeit', side: 'far' }]);
    expect((await enter(2)).of('welcome')[0].seated).toBe(false);
  });

  it('shortens the wait for a player who keeps dropping', async () => {
    const { a, b, match } = await playing();
    let tab = b;
    for (let n = 0; n < 4; n++) {
      tab.drop(); pass(25_000);
      if (n === 3) break;
      tab = await enter(2); a.input(); tab.input(); play(100, a, tab);
    }
    expect(match.ticks).toBeGreaterThan(0);
    expect(a.of('closed')).toEqual([{ type: 'closed', reason: 'forfeit', side: 'far' }]);
  });

  it('when both are gone, the first to run out loses', async () => {
    const { a, b } = await playing();
    a.drop(); pass(10_000); b.drop(); pass(15_000);
    const back = await enter(2);
    expect(back.of('start')).toHaveLength(0);
    pass(6_000);
    expect(back.of('closed')).toEqual([{ type: 'closed', reason: 'forfeit', side: 'near' }]);
  });

  it('treats a playing client that falls silent as lost', async () => {
    const { a, b, match } = await playing();
    play(lobbyConfig.silentMs + 200, a);
    expect(b.closed).not.toBeNull();
    expect(a.room!.players[1].connected).toBe(false);
    const { ticks } = match; play(500, a);
    expect(match.ticks).toBe(ticks);
  });

  it('a newer tab replaces the older and takes its seat; the old close event changes nothing', async () => {
    const { a, b, match } = await playing();
    const newer = await enter(2);
    expect(b.errors).toEqual(['replaced']); expect(b.closed).not.toBeNull();
    b.drop(); b.say({ type: 'leave' });
    expect(newer.of('start')).toHaveLength(1);
    expect(a.room!.players[1].connected).toBe(true);
    const { ticks } = match; a.input(); newer.input(); play(100, a, newer);
    expect(match.ticks).toBeGreaterThan(ticks);
  });
});

describe('after the match', () => {
  async function over() {
    const table = await playing();
    table.match.end('far'); play(50, table.a, table.b);
    expect(table.a.room).toMatchObject({ state: 'over', result: { winner: 'far', score: { near: 0, far: 11 } } });
    return table;
  }

  it('needs both players for a rematch, then swaps sides', async () => {
    const { a, b } = await over();
    a.say({ type: 'rematch' }); a.say({ type: 'rematch' }); await settle();
    expect(matches).toHaveLength(1);
    expect(b.room!.players[0].rematch).toBe(true);
    b.say({ type: 'rematch' }); await settle();
    expect(matches).toHaveLength(2);
    expect(matches[1].setup.characters).toEqual({ near: 'mai', far: 'bona' });
    expect(b.room).toMatchObject({ state: 'playing', players: [{ id: 2, side: 'near', rematch: false }, { id: 1, side: 'far' }] });
    expect(b.room!.result).toBeUndefined();
    expect(b.of('start').at(-1)!.side).toBe('near');
  });

  it('a player who left the page has not agreed', async () => {
    const { a, b } = await over();
    b.say({ type: 'rematch' }); b.drop(); a.say({ type: 'rematch' }); await settle();
    expect(matches).toHaveLength(1);
    const back = await enter(2);
    expect(back.room).toMatchObject({ state: 'over', players: [{ rematch: true }, { rematch: false }] });
    back.say({ type: 'rematch' }); await settle();
    expect(matches).toHaveLength(2);
  });

  it('refuses a rematch while playing, and closes after 2 minutes', async () => {
    const early = await playing();
    early.a.say({ type: 'rematch' });
    expect(early.a.errors).toEqual(['bad-request']);
    early.match.end('near'); play(50, early.a, early.b); pass(lobbyConfig.finishedRoomMs + 100);
    expect(early.b.of('closed')).toEqual([{ type: 'closed', reason: 'expired' }]);
  });

  it('leaving or dropping after the last point is no forfeit', async () => {
    const { a, b, match } = await playing();
    match.end('far'); match.settled = false; play(50, a, b);
    a.drop();
    expect(b.room).toMatchObject({ state: 'over', result: { winner: 'far' } });
    b.say({ type: 'leave' });
    expect(b.of('closed')).toEqual([{ type: 'closed', reason: 'left', side: 'far' }]);
  });
});

it('shutdown tells everyone and stops', async () => {
  const { a } = await playing(), waiting = await enter(3);
  waiting.say(quick);
  lobby.shutdown();
  for (const tab of [a, waiting]) { expect(tab.of('closed').at(-1)).toEqual({ type: 'closed', reason: 'shutdown' }); expect(tab.closed).toBe(1001); }
  const late = new Tab();
  expect(late.closed).toBe(1001);
});
