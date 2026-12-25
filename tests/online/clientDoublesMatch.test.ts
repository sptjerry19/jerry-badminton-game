import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { AutoPlayer } from '../../prototypes/match-server/AutoPlayer';
import { MatchRoom } from '../../server/MatchRoom';
import { GameEvents } from '../../src/game/GameEvents';
import type { CharacterId, SeatId } from '../../src/game/types';
import { seatSide } from '../../src/net/LobbyProtocol';
import { NetClient } from '../../src/net/NetClient';
import { NetworkSim, type NetworkProfile } from '../../src/net/NetworkSim';
import type { MatchEvent, PlayerKey, Snapshot } from '../../src/net/Protocol';
import { OnlineMatch } from '../../src/online/OnlineMatch';
import type { OnlineSession } from '../../src/online/OnlineSession';
import { motionStyles } from '../../src/player/MotionStyle';
import { PlayerController } from '../../src/player/PlayerController';
import { ShuttleController } from '../../src/shuttle/ShuttleController';
import { createSimulationFigure, type SimulationFigure } from '../../src/simulation/SimulationFigure';
import { athlete, SEED, TICK_MS } from './onlineTable';

const ALL: SeatId[] = ['s1', 's2', 's3', 's4'], CHARACTERS: Record<SeatId, CharacterId> = { s1: 'kai', s2: 'mai', s3: 'jerry', s4: 'bona' };

/** One of the four screens: Game's figures and shuttle without a renderer. */
class Screen {
  readonly players = Object.fromEntries(ALL.map(id => { const p = new PlayerController(id < 's3' ? 'kai' : 'mai', seatSide('doubles', id), id); p.motion = motionStyles[CHARACTERS[id]]; return [id, p]; })) as Record<SeatId, PlayerController>;
  readonly events = new GameEvents();
  readonly shuttle = new ShuttleController(this.events);
  readonly figures = {} as Record<SeatId, SimulationFigure>;
  readonly struck: { own: boolean; by: PlayerKey; gap: number; swinging: boolean }[] = [];
  readonly jumps: number[] = [];
  calls = 0; cheers = 0; placed: PlayerKey[] = []; match!: OnlineMatch;
  private last: Vector3 | null = null;
  constructor(readonly seat: SeatId, readonly client: NetClient) {}
  async open(): Promise<void> {
    for (const id of ALL) this.figures[id] = await createSimulationFigure(await athlete(), this.players[id], this.shuttle, this.events, () => .5);
    const session = { pump() {}, client: this.client, alpha: 1 } as unknown as OnlineSession;
    this.match = new OnlineMatch(session, seatSide('doubles', this.seat), {
      player: key => this.players[key as SeatId], figure: key => this.figures[key as SeatId], shuttle: this.shuttle, effects: { confetti: () => { this.cheers++; } },
      placed: () => { this.last = null; this.placed.push(this.client.latest!.serverSeat!); }, missed() {}, landed() {}, called: () => { this.calls++; },
      struck: ({ own, by }) => {
        const f = this.figures[by as SeatId];
        this.struck.push({ own, by, swinging: f.swing.state !== 'ready' || f.action !== 'none', gap: f.rig.racketFaceWorld(new Vector3()).distanceTo(this.shuttle.state.pos) });
      },
    }, this.seat);
  }
  frame(seconds: number): void {
    this.match.frame(seconds);
    if (this.last && this.shuttle.inPlay) this.jumps.push(this.last.distanceTo(this.shuttle.state.pos) / seconds);
    this.last = this.shuttle.state.pos.clone();
  }
}

async function play(people: number, profile: NetworkProfile, ticks: number) {
  const room = await MatchRoom.create(await athlete(), { id: 'm', seed: SEED, doubles: ALL.map((id, n) => ({ id, character: CHARACTERS[id], name: id, ...(n >= people && { bot: 'normal' as const }) })) });
  const seats = ALL.slice(0, people), screens = {} as Record<SeatId, Screen>, clients = {} as Record<SeatId, NetClient>;
  const links = Object.fromEntries(seats.map((id, n) => [id, { up: new NetworkSim<string>(profile, n + 1), down: new NetworkSim<string>(profile, n + 11) }]));
  let now = 0;
  for (const id of seats) {
    clients[id] = new NetClient({ match: 'm', side: seatSide('doubles', id), seat: id, character: CHARACTERS[id], send: p => links[id].up.send(now, JSON.stringify(p)) });
    screens[id] = new Screen(id, clients[id]); await screens[id].open();
  }
  const bots = seats.map((id, n) => new AutoPlayer(clients[id], seatSide('doubles', id), SEED + n, id));
  for (let n = 0; n < ticks; n++) {
    now += TICK_MS;
    for (const id of seats) for (const wire of links[id].down.poll(now)) clients[id].receive(JSON.parse(wire) as Snapshot);
    bots.forEach(b => b.think());
    for (const id of seats) clients[id].advance();
    if (n % 2) for (const id of seats) screens[id].frame(2 * TICK_MS / 1000);
    for (const id of seats) for (const wire of links[id].up.poll(now)) room.receive(id, JSON.parse(wire));
    for (const { seat, snapshot } of room.step()) links[seat!].down.send(now, JSON.stringify(snapshot));
  }
  const of = <T extends MatchEvent['type']>(type: T) => room.log.filter(e => e.type === type) as Extract<MatchEvent, { type: T }>[];
  return { room, seats, screens, clients, of };
}

describe('E04 · một trận đôi trên màn hình của từng người', () => {
  for (const [name, people, profile] of [['4 người, mạng tốt', 4, { rttMs: 40, jitterMs: 6, lossPercent: 0 }], ['4 người, 120 ms, dao động 30 ms, mất 2 %', 4, { rttMs: 120, jitterMs: 30, lossPercent: 2 }], ['1 người 3 bot', 1, { rttMs: 40, jitterMs: 6, lossPercent: 0 }]] as const) {
    it(`mỗi cú đánh hiện một lần, ở đúng người, cầu ở gần vợt: ${name}`, async () => {
      const { screens, seats, of, clients, room } = await play(people, profile, 120 * 75), hits = of('hit'), rallies = of('rally');
      expect(hits.length).toBeGreaterThan(20); expect(rallies.length).toBeGreaterThan(2);
      const report: Record<string, unknown> = { hits: hits.length, rallies: rallies.length };
      for (const id of seats) {
        const s = screens[id], theirs = s.struck.filter(h => !h.own), own = s.struck.filter(h => h.own);
        expect(Math.abs(s.struck.length - hits.length)).toBeLessThanOrEqual(1);
        expect(s.struck.map(h => h.by)).toEqual(hits.slice(0, s.struck.length).map(h => h.seat));
        for (const h of s.struck) expect(h.own).toBe(h.by === id);
        expect(Math.abs(s.calls - rallies.length)).toBeLessThanOrEqual(1);
        // Over both winners.
        expect(s.cheers).toBe(2 * s.calls);
        const median = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0, p99 = [...s.jumps].sort((a, b) => a - b)[Math.floor(s.jumps.length * .99)];
        report[id] = { own: own.length, swinging: `${theirs.filter(h => h.swinging).length}/${theirs.length}`, gap: median(theirs.map(h => h.gap)).toFixed(2), ownGap: median(own.map(h => h.gap)).toFixed(2), p99: p99.toFixed(0), corr: clients[id].stats().correctionP95Metres.toFixed(3) };
        expect(theirs.filter(h => h.swinging).length / theirs.length).toBeGreaterThan(.9);
        expect(median(theirs.map(h => h.gap))).toBeLessThan(.6);
        expect(s.events.lastSeq).toBe(0);
        // Everybody is drawn on their own side, and at a place the server knows.
        for (const other of ALL) expect(Math.sign(s.players[other].pos.z)).toBe(seatSide('doubles', other) === 'near' ? 1 : -1);
        expect(s.match.scene).toMatchObject({ score: room.score });
      }
      console.log(name, JSON.stringify(report));
    }, 60_000);
  }

  it('trả lại cả bốn nhân vật khi xong', async () => {
    const { screens } = await play(2, { rttMs: 20, jitterMs: 0, lossPercent: 0 }, 240), { match, figures, client } = screens.s2, lent = ALL.map(id => figures[id].swing);
    match.dispose();
    ALL.forEach((id, n) => expect(figures[id].swing).not.toBe(lent[n])); expect(client.observer).toBeNull();
  });
});
