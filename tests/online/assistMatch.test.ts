import modelUrl from '../../public/models/athlete.glb?url&inline';
import type { Group } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { AutoPlayer } from '../../prototypes/match-server/AutoPlayer';
import { MatchRoom } from '../../server/MatchRoom';
import { AssistControl } from '../../src/assist/AssistControl';
import { mulberry32 } from '../../src/core/rng';
import { emptyIntent, type Side } from '../../src/game/types';
import { NetClient } from '../../src/net/NetClient';
import { netConfig } from '../../src/net/NetConfig';
import { NetworkSim } from '../../src/net/NetworkSim';
import type { MatchEvent, Snapshot } from '../../src/net/Protocol';
import { feedIntent } from '../../src/online/seatView';
import { parseSimulationTemplate } from '../../src/simulation/SimulationFigure';
import { Screen, SIDES } from './screen';

const DT = 1 / netConfig.tickRate, TICK_MS = 1000 * DT, SEED = 42, LINE = { rttMs: 80, jitterMs: 10, lossPercent: 0 };
let template: Group;
beforeAll(async () => {
  template = await parseSimulationTemplate(Uint8Array.from(atob(modelUrl.split(',')[1]), c => c.charCodeAt(0)).buffer);
});

/** What Game does online for a player with move assist who orders a random stroke .35 s after the opponent has struck. */
class AssistedSeat {
  readonly control = new AssistControl();
  private readonly rnd: () => number;
  private since = 0;
  private incoming = false;
  private due = false;
  private wasSwinging = false;
  orders = 0; swings = 0;
  constructor(readonly screen: Screen) { this.rnd = mulberry32(SEED + (screen.side === 'near' ? 1 : 2)); }
  tick(): void {
    const { screen, control } = this, { side, match } = screen, { phase, server } = match.scene, shuttle = match.ownShuttle, { swing, serve } = screen.figures[side];
    this.since += DT;
    const incoming = phase === 'rally' && shuttle.inPlay && shuttle.lastHitter !== null && shuttle.lastHitter !== side;
    if (incoming !== this.incoming) { this.since = 0; this.due = this.incoming = incoming; }
    const serving = phase === 'serving' && server === side;
    if (serving ? this.since > 1 && serve.state === 'holding' : this.due && this.since > .35) {
      control.order({ stroke: this.rnd() < .5 ? 'drop' : 'clear', side: this.rnd() < .5 ? 'left' : 'right' });
      this.orders++; this.due = false; if (serving) this.since = 0;
    }
    const i = emptyIntent();
    control.apply(DT, { phase: serving ? 'serve' : phase === 'rally' ? 'rally' : 'waiting', player: screen.players[side], shuttle, racketReady: swing.state === 'ready' }, i);
    feedIntent(screen.client, i);
    const swinging = swing.state === 'swinging';
    if (swinging && !this.wasSwinging) this.swings++;
    this.wasSwinging = swinging;
  }
}

/** One match; `assisted` sides use the assist and the others the keyboard-like AutoPlayer. The line is dead between `cut` seconds. */
async function play(assisted: readonly Side[], seconds: number, cut: readonly [number, number] = [0, 0]) {
  const room = await MatchRoom.create(template, { id: 'm', seed: SEED, characters: { near: 'kai', far: 'mai' } });
  let now = 0;
  const up = { near: new NetworkSim<string>(LINE, 1), far: new NetworkSim<string>(LINE, 2) }, down = { near: new NetworkSim<string>(LINE, 3), far: new NetworkSim<string>(LINE, 4) };
  const clients = {} as Record<Side, NetClient>, screens = {} as Record<Side, Screen>, seats: Partial<Record<Side, AssistedSeat>> = {}, others: AutoPlayer[] = [];
  for (const side of SIDES) {
    clients[side] = new NetClient({ match: 'm', side, send: p => up[side].send(now, JSON.stringify(p)) });
    screens[side] = new Screen(side, clients[side]); await screens[side].open(template);
    if (assisted.includes(side)) seats[side] = new AssistedSeat(screens[side]); else others.push(new AutoPlayer(clients[side], side, SEED));
  }
  for (let n = 0; n < seconds / DT; n++) {
    now += TICK_MS;
    const dead = n * DT >= cut[0] && n * DT < cut[1];
    for (const side of SIDES) for (const wire of down[side].poll(now)) if (!dead) clients[side].receive(JSON.parse(wire) as Snapshot);
    others.forEach(o => o.think());
    for (const side of SIDES) { if (clients[side].latest) seats[side]?.tick(); clients[side].advance(); }
    if (n % 2) for (const side of SIDES) screens[side].frame(2 * DT);
    for (const side of SIDES) for (const wire of up[side].poll(now)) if (!dead) room.receive(side, JSON.parse(wire));
    for (const { side, snapshot } of room.step()) down[side].send(now, JSON.stringify(snapshot));
  }
  const hits = room.log.filter(e => e.type === 'hit') as Extract<MatchEvent, { type: 'hit' }>[];
  return { room, clients, seats, hits };
}

it.each(SIDES)('C09-07 · %s có hỗ trợ qua mạng 80 ms: không giật, ít bị kéo lại hơn người chơi bàn phím, mỗi lệnh vung một lần', async side => {
  const [helped, plain] = await Promise.all([play([side], 90), play([], 90)]), seat = helped.seats[side]!;
  const own = helped.hits.filter(h => h.owner === side);
  expect(own.length).toBeGreaterThan(8);
  expect(own.map(h => h.shot)).not.toContain('drive');
  // The server times the swing, so its slow-down reaches every player late. Below the snap distance it is smoothed away.
  const [mine, theirs] = [helped, plain].map(m => m.clients[side].stats());
  expect(mine!.correctionMaxMetres).toBeLessThan(netConfig.client.playerSnapMetres / 2);
  expect(mine!.corrections).toBeLessThanOrEqual(theirs!.corrections);
  // An order for a shuttle that never came into reach gives no swing; none gives two.
  expect(seat.swings).toBeLessThanOrEqual(seat.orders); expect(own.length).toBeLessThanOrEqual(seat.swings);
}, 60_000);

it('C09-07 · mất mạng 1 giây giữa pha: vị trí khớp lại với máy chủ và trận đi tiếp', async () => {
  const { room, clients, seats, hits } = await play(SIDES, 40, [12, 13]);
  for (const side of SIDES) {
    const mine = clients[side].player.pos, theirs = room.match.players[side].pos;
    expect(Math.hypot(mine.x - theirs.x, mine.z - theirs.z)).toBeLessThan(.6);
    expect(seats[side]!.swings).toBeLessThanOrEqual(seats[side]!.orders);
  }
  expect(hits.filter(h => h.tick > 15 / DT).length).toBeGreaterThan(8);
}, 60_000);
