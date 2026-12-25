import modelUrl from '../../public/models/athlete.glb?url&inline';
import { Vector3, type Group } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { AutoPlayer } from '../../prototypes/match-server/AutoPlayer';
import { MatchRoom } from '../../server/MatchRoom';
import { GameEvents } from '../../src/game/GameEvents';
import type { Side } from '../../src/game/types';
import { NetClient } from '../../src/net/NetClient';
import { netConfig } from '../../src/net/NetConfig';
import { NetworkSim, type NetworkProfile } from '../../src/net/NetworkSim';
import type { MatchEvent, Snapshot } from '../../src/net/Protocol';
import { OnlineMatch } from '../../src/online/OnlineMatch';
import type { OnlineSession } from '../../src/online/OnlineSession';
import { motionStyles } from '../../src/player/MotionStyle';
import { PlayerController } from '../../src/player/PlayerController';
import { ShuttleController } from '../../src/shuttle/ShuttleController';
import { createSimulationFigure, parseSimulationTemplate, type SimulationFigure } from '../../src/simulation/SimulationFigure';

const TICK_MS = 1000 / netConfig.tickRate, SIDES = ['near', 'far'] as const, SEED = 42;
let template: Group;
beforeAll(async () => {
  template = await parseSimulationTemplate(Uint8Array.from(atob(modelUrl.split(',')[1]), c => c.charCodeAt(0)).buffer);
});

/** One player's screen: Game's figures and shuttle without a renderer. */
class Screen {
  readonly players = { near: new PlayerController('kai', 'near'), far: new PlayerController('mai', 'far') };
  readonly events = new GameEvents();
  readonly shuttle = new ShuttleController(this.events);
  readonly figures = {} as Record<Side, SimulationFigure>;
  readonly struck: { own: boolean; gap: number; swing: string }[] = [];
  readonly calls: string[] = [];
  readonly jumps: number[] = [];
  sounds = 0; missed = 0; match!: OnlineMatch;
  private last: Vector3 | null = null;
  constructor(readonly side: Side, readonly client: NetClient) {}
  async open(): Promise<void> {
    this.players.near.motion = motionStyles.kai; this.players.far.motion = motionStyles.mai;
    for (const side of SIDES) this.figures[side] = await createSimulationFigure(template, this.players[side], this.shuttle, this.events, () => .5);
    const session = { pump() {}, client: this.client, alpha: 1 } as unknown as OnlineSession;
    this.match = new OnlineMatch(session, this.side, {
      player: s => this.players[s as Side], figure: s => this.figures[s as Side], shuttle: this.shuttle,
      effects: { audio: { racketHit: () => { this.sounds++; }, softTap: () => { this.sounds++; } } },
      placed: () => { this.last = null; }, missed: () => { this.missed++; }, landed() {},
      called: call => { this.calls.push(call); },
      struck: ({ own }) => {
        const f = this.figures[own ? this.side : this.side === 'near' ? 'far' : 'near'];
        this.struck.push({ own, swing: f.swing.state + f.action, gap: f.rig.racketFaceWorld(new Vector3()).distanceTo(this.shuttle.state.pos) });
      },
    });
  }
  frame(seconds: number): void {
    this.match.frame(seconds);
    if (this.last && this.shuttle.inPlay) this.jumps.push(this.last.distanceTo(this.shuttle.state.pos) / seconds);
    this.last = this.shuttle.state.pos.clone();
  }
}

async function play(profile: NetworkProfile, ticks: number) {
  const room = await MatchRoom.create(template, { id: 'm', seed: SEED, characters: { near: 'kai', far: 'mai' } });
  let now = 0, bytes = 0, foreign = 0;
  const up = { near: new NetworkSim<string>(profile, 1), far: new NetworkSim<string>(profile, 2) };
  const down = { near: new NetworkSim<string>(profile, 3), far: new NetworkSim<string>(profile, 4) };
  const clients = {} as Record<Side, NetClient>, screens = {} as Record<Side, Screen>;
  for (const side of SIDES) {
    clients[side] = new NetClient({ match: 'm', side, send: p => up[side].send(now, JSON.stringify(p)) });
    screens[side] = new Screen(side, clients[side]); await screens[side].open();
  }
  const bots = SIDES.map((side, n) => new AutoPlayer(clients[side], side, SEED + n));
  for (let n = 0; n < ticks; n++) {
    now += TICK_MS;
    for (const side of SIDES) for (const wire of down[side].poll(now)) {
      const s = JSON.parse(wire) as Snapshot;
      if ('aim' in s || JSON.stringify(s).includes('aim')) foreign++;
      clients[side].receive(s);
    }
    bots.forEach(b => b.think());
    for (const side of SIDES) clients[side].advance();
    if (n % 2) for (const side of SIDES) screens[side].frame(2 * TICK_MS / 1000);
    for (const side of SIDES) for (const wire of up[side].poll(now)) room.receive(side, JSON.parse(wire));
    for (const { side, snapshot } of room.step()) { const wire = JSON.stringify(snapshot); bytes += wire.length; down[side].send(now, wire); }
  }
  const of = <T extends MatchEvent['type']>(type: T) => room.log.filter(e => e.type === type) as Extract<MatchEvent, { type: T }>[];
  return { room, screens, clients, of, foreign, bytesPerSecond: bytes / 2 / (ticks * TICK_MS / 1000) };
}

describe('one online match on both screens', () => {
  for (const [name, profile] of [['a good line', { rttMs: 40, jitterMs: 6, lossPercent: 0 }], ['120 ms, 30 ms jitter, 2 % loss', { rttMs: 120, jitterMs: 30, lossPercent: 2 }]] as const) {
    it(`plays every hit and call once and shows real strokes: ${name}`, async () => {
      const { screens, of, foreign, bytesPerSecond, clients } = await play(profile, 120 * 90);
      const hits = of('hit'), rallies = of('rally');
      expect(hits.length).toBeGreaterThan(20); expect(rallies.length).toBeGreaterThan(4);
      expect(foreign).toBe(0);
      const report: Record<string, unknown> = { hits: hits.length, rallies: rallies.length, bytesPerSecond: Math.round(bytesPerSecond) };
      for (const side of SIDES) {
        const s = screens[side], theirs = s.struck.filter(h => !h.own), own = s.struck.filter(h => h.own);
        // The very last ones may still be on their way.
        expect(Math.abs(s.struck.length - hits.length)).toBeLessThanOrEqual(1);
        expect(s.sounds).toBe(s.struck.length);
        expect(Math.abs(s.calls.length - rallies.length)).toBeLessThanOrEqual(1);
        const gaps = theirs.map(h => h.gap).sort((a, b) => a - b);
        const speeds = [...s.jumps].sort((a, b) => a - b);
        report[side] = { foeSwinging: theirs.filter(h => !h.swing.startsWith('ready')).length + '/' + theirs.length, own: own.length, medianGap: gaps[gaps.length >> 1].toFixed(2), p90Gap: gaps[Math.floor(gaps.length * .9)].toFixed(2),
          missed: s.missed, p99Speed: speeds[Math.floor(speeds.length * .99)].toFixed(0), maxSpeed: speeds.at(-1)!.toFixed(0), corr: clients[side].stats().correctionP95Metres.toFixed(3) };
        expect(theirs.filter(h => !h.swing.startsWith('ready')).length / theirs.length).toBeGreaterThan(.9);
        expect(gaps[gaps.length >> 1]).toBeLessThan(.5);
        expect(s.events.lastSeq).toBe(0);
      }
      console.log(name, JSON.stringify(report));
    }, 60_000);
  }

  it('gives the figures back', async () => {
    const { screens } = await play({ rttMs: 20, jitterMs: 0, lossPercent: 0 }, 240), { match, figures, players, client } = screens.near;
    const lent = figures.near.swing;
    match.dispose();
    expect(figures.near.swing).not.toBe(lent);
    expect(client.observer).toBeNull();
    expect(players.near.grounded && players.far.grounded).toBe(true);
  });
});
