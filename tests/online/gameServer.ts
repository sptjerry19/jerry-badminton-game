import { GameApi } from '../../server/game/GameApi';
import { GameStore } from '../../server/game/GameStore';
import { startMatchServer, type MatchServer, type MatchServerOptions } from '../../server/MatchServer';
import type { MatchResult } from '../../src/net/MatchResult';

/** Accounts of the stand-in Jbam; the token is the key. */
export const USERS = { a: { id: 1, name: 'Ánh', avatar: null }, b: { id: 2, name: 'Bình', avatar: null }, c: { id: 3, name: 'Chi', avatar: null }, d: { id: 4, name: 'Dũng', avatar: null } };
export const START = Date.UTC(2026, 11, 24, 12);

/** A singles record, 1 beats 2 by 11–7. */
export const singles = (change: Partial<MatchResult> = {}): MatchResult => ({
  v: 2, match: 'm1', kind: 'quick', points: 11, court: 'jerry-outdoor', end: 'score', won: 'near', winner: 1, gone: null,
  players: [{ id: 1, seat: 's1', side: 'near', character: 'kai', score: 11, smashKmh: 155 }, { id: 2, seat: 's2', side: 'far', character: 'mai', score: 7, smashKmh: 141 }],
  longestRally: 9, seconds: 180, startedAt: new Date(START + 60_000).toISOString(), endedAt: new Date(START + 240_000).toISOString(), ...change,
});
/** A doubles record, accounts 1 and 2 beat account 3 and a bot by 11–8. */
export const doubles = (change: Partial<MatchResult> = {}): MatchResult => {
  const seat = (id: number, seat: 's1' | 's2' | 's3' | 's4', smashKmh: number) => ({ id, seat, side: seat < 's3' ? 'near' as const : 'far' as const, character: 'kai' as const, score: seat < 's3' ? 11 : 8, smashKmh, ...(!id && { bot: true as const }) });
  return singles({ match: 'd1', kind: 'private', winner: null, players: [seat(1, 's1', 150), seat(2, 's2', 120), seat(3, 's3', 170), seat(0, 's4', 260)], ...change });
};

/** The real match server on a free port with a game store in memory, or in `file`, and a clock set by the test. */
export class GameServer {
  /** The wall clock. The monotonic one runs along with it, `drift` apart. */
  now = START;
  drift = 0;
  /** How often Jbam was asked. */
  asked = 0;
  readonly logged: [string, Record<string, unknown>][] = [];
  private readonly log = (event: string, detail: Record<string, unknown> = {}) => { this.logged.push([event, detail]); };
  private readonly clock = () => this.now + this.drift;
  readonly store: GameStore;
  readonly api: GameApi;
  server!: MatchServer;
  constructor(operators: number[] = [], file: string | null = null) { this.store = new GameStore(file, { log: this.log, now: () => this.now }); this.api = new GameApi({ store: this.store, log: this.log, now: () => this.now, clock: this.clock, operators }); }
  /** Listen; register routes on `api` before or after. */
  async start(options: Partial<MatchServerOptions> = {}): Promise<this> {
    this.server = await startMatchServer({ port: 0, host: '127.0.0.1', api: this.api, clock: this.clock, createMatch: () => new Promise(() => {}),
      authenticate: async token => { this.asked++; return token === 'down' ? { error: 'auth-unavailable' } : token in USERS ? { user: USERS[token as keyof typeof USERS] } : { error: 'auth' }; }, ...options });
    return this;
  }
  /** Raw request to `/badminton/api` + path. */
  fetch(token: string | null, path: string, init: RequestInit = {}): Promise<Response> {
    return fetch(`http://127.0.0.1:${this.server.port}/badminton/api${path}`, { ...init, headers: { ...(token !== null && { authorization: 'Bearer ' + token }), ...init.headers } });
  }
  /** Call a route as its client does; mutating ones with a JSON body. */
  async call(token: string | null, method: string, path: string, body: object = {}): Promise<{ status: number; body: any }> {
    const response = await this.fetch(token, path, method === 'GET' ? {} : { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }
  async close(): Promise<void> { await this.server?.close(); this.store.close(); }
}
