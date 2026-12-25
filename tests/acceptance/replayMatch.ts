import { Vector3 } from 'three';
import { GameEvents } from '../../src/game/GameEvents';
import { MatchRoster, type MatchSeat } from '../../src/game/MatchRoster';
import type { SeatId, ShotType, Side } from '../../src/game/types';
import type { MatchFlow } from '../../src/match/MatchFlow';
import { PlayerController } from '../../src/player/PlayerController';
import type { Replay } from '../../src/replay/Replay';
import type { ReplayHead } from '../../src/replay/ReplayFormat';
import type { ReplayStage } from '../../src/replay/ReplayPlayer';
import { ReplayRecorder } from '../../src/replay/ReplayRecorder';
import { ShuttleController } from '../../src/shuttle/ShuttleController';
import { HeadlessDoubles } from '../../src/simulation/HeadlessDoubles';
import { HeadlessSingles } from '../../src/simulation/HeadlessSingles';
import { createSimulationFigure, type SimulationFigure } from '../../src/simulation/SimulationFigure';
import type { Outfit } from '../../src/wardrobe/WardrobeCatalog';
import { athlete } from '../online/onlineTable';

const DT = 1 / 120;
const seat = (id: SeatId, side: Side, characterId: MatchSeat['characterId'], displayName: string): MatchSeat =>
  ({ id, side, teamId: side === 'near' ? 'A' : 'B', characterId, displayName, inputSource: 'bot' });
const SINGLES = [seat('s1', 'near', 'kai', 'Ánh'), seat('s2', 'far', 'mai', 'Bình')];
const DOUBLES = [seat('s1', 'near', 'kai', 'A1'), seat('s2', 'near', 'jerry', 'A2'), seat('s3', 'far', 'mai', 'B1'), seat('s4', 'far', 'bona', 'B2')];
/** As recordings from before the accessories have it: the clothing only. */
export const OUTFIT = { racket: 'racket-x', shoes: 'shoes-x', pants: 'pants-x', shirt: 'shirt-x' } as Outfit;

/** What really happened, noted without the recorder. */
export interface Truth {
  points: { score: Record<Side, number>; server: SeatId }[];
  /** Places by tick: every player, then the shuttle. */
  places: Map<number, { seats: Vector3[]; shuttle: Vector3; phase: string }>;
  longestRally: number;
}
export interface Recorded { text: string; truth: Truth; head: ReplayHead }

/** A real match by bots, whose rallies are ended for the wanted side so that the score is known. */
class Table {
  tick = 0;
  readonly truth: Truth = { points: [], places: new Map(), longestRally: 0 };
  readonly recorder: ReplayRecorder;
  constructor(readonly match: HeadlessSingles | HeadlessDoubles, readonly head: ReplayHead,
    private readonly seats: { id: SeatId; player: PlayerController; figure: SimulationFigure }[], private readonly serverSeat: () => SeatId) {
    const { events, flow, shuttle } = match;
    events.on('serveReady', () => this.truth.points.push({ score: { ...flow.rules.score }, server: serverSeat() }));
    this.recorder = new ReplayRecorder(head, { events, flow: flow as MatchFlow, shuttle, seats, serverSeat });
    if (match instanceof HeadlessSingles) match.start();
    else { match.stage = 'play'; match.flow.beginServe(); match.events.flush(); }
  }
  step(ticks = 1): void {
    const { match } = this;
    for (; ticks > 0; ticks--) {
      match.step(DT); this.recorder.step(); this.tick++;
      this.truth.places.set(this.tick, { seats: this.seats.map(s => s.player.pos.clone()), shuttle: match.shuttle.state.pos.clone(), phase: match.flow.state });
    }
  }
  until(state: string): void { for (let n = 0; this.match.flow.state !== state; n++) { if (n > 6000) throw new Error('never ' + state); this.step(); } }
  /** Bring the shuttle down so that `winner` gets the point. */
  end(winner: Side): void {
    const { shuttle, events, flow: { rules } } = this.match, last = shuttle.lastHitter!, far = last === 'near' ? -1 : 1, box = rules.receiverBox();
    const inside = this.match.flow.stats && new Vector3((box.minX + box.maxX) / 2, 0, (box.minZ + box.maxZ) / 2);
    shuttle.inPlay = false;
    events.emit('shuttleLanded', { pos: winner === last ? (Math.sign(inside.z) === far ? inside : new Vector3(0, 0, far * 3)) : new Vector3(0, 0, far * 9), lastHitter: last });
    events.flush();
  }
  point(winner: Side): void { this.until('rally'); this.step(40); this.end(winner); }
  /** One legal hit through the real event handlers, by the clock of the match. */
  hit(id: SeatId, shot: ShotType, speed: number): void {
    const { match } = this, side = this.head.seats.find(s => s.id === id)!.side, sign = side === 'near' ? 1 : -1, from = new Vector3(0, 2, sign * 4);
    match.shuttle.launch(from, new Vector3(0, 9, -sign * 4), side, id);
    match.events.emit('shuttleHit', { owner: side, seatId: id, pos: from, speed, shot, grade: 'good', errorMs: 0 });
    match.events.flush();
    if (match.flow.state !== 'rally') throw new Error(`${shot} by ${id} is not legal here`);
    this.step(12);
  }
  done(): Recorded {
    if (this.match.flow.rules.winner()) { this.until('gameOver'); this.step(5); }
    this.truth.longestRally = this.match.flow.stats.longestRally;
    return { text: this.recorder.text(), truth: this.truth, head: this.head };
  }
}

async function table(kind: 'singles' | 'doubles', points: 11 | 21): Promise<Table> {
  const lineup = kind === 'singles' ? SINGLES : DOUBLES, roster = new MatchRoster({ localControllerSeatId: null, viewerSeatId: null, seats: lineup });
  const head: ReplayHead = { match: kind, points, court: 'sunset-park', tickRate: 120, seed: 7, seats: lineup.map((s, n) => ({
    id: s.id, team: s.teamId, side: s.side, character: s.characterId, name: s.displayName, ...(n === 0 && { outfit: OUTFIT }) })) };
  if (kind === 'singles') {
    const match = await HeadlessSingles.create(await athlete(), { seed: 7, points, difficulty: 'normal', roster, autopilot: true });
    const seats = (['near', 'far'] as const).map((side, n) => ({ id: (['s1', 's2'] as const)[n]!, player: match.players[side], figure: match.figures[side] }));
    return new Table(match, head, seats, () => match.flow.rules.server === 'near' ? 's1' : 's2');
  }
  const match = await HeadlessDoubles.create(await athlete(), { seed: 7, points, difficulty: 'normal', roster, firstServer: 's1', firstReceiver: 's3' });
  return new Table(match, head, lineup.map(s => match.seat(s.id)), () => match.rules.serverSeat());
}

/** A match with this course of points, `n` for near and `f` for far. */
export async function played(kind: 'singles' | 'doubles', points: 11 | 21, course: string): Promise<Recorded> {
  const t = await table(kind, points);
  for (const c of course) t.point(c === 'n' ? 'near' : 'far');
  return t.done();
}
/** S: singles to 21 that ends 21–19. */
export const matchS = () => played('singles', 21, 'nffn'.repeat(9) + 'nf' + 'nn');
/** D: doubles to 11 that ends 15–14 after setting. */
export const matchD = () => played('doubles', 11, 'fnnf'.repeat(7) + 'n');

/** A service that is repeated, and a stroke after the shuttle was dead. */
export async function matchR(): Promise<Recorded> {
  const t = await table('singles', 11), { match } = t;
  t.until('serving'); t.step(30); match.flow.beginServe(); match.events.flush(); t.step(10);
  t.point('near');
  match.events.emit('shuttleHit', { owner: 'far', seatId: 's2', pos: new Vector3(0, 2, -4), speed: 400 / 3.6, shot: 'jumpSmash', grade: 'good', errorMs: 0 });
  match.events.flush(); t.step(5);
  t.point('far'); t.until('serving'); t.step(5);
  return t.done();
}

/** Doubles whose third rally has 17 hits and whose seventh has B2's smash of 210 km/h. */
export async function matchH(): Promise<Recorded> {
  const t = await table('doubles', 11), { match } = t, { rules } = match as HeadlessDoubles;
  for (let rally = 1; rally <= 8; rally++) {
    t.until('serving'); t.step(20);
    const server = rules.serverSeat(), receiver = rules.receiverSeat(), servers = server === 's1' || server === 's2' ? ['s2', 's1'] as const : ['s3', 's4'] as const;
    const others = servers[0] === 's2' ? ['s4', 's3'] as const : ['s1', 's2'] as const;
    t.hit(server, 'serveLong', 30);
    for (let touch = 2; touch <= (rally === 3 ? 17 : 6); touch++) {
      const id = touch === 2 ? receiver : touch % 2 ? servers[(touch >> 1) % 2]! : others[(touch >> 1) % 2]!;
      // Partners smash too, only slower.
      if (rally === 7 && id === 's4' && touch > 2) t.hit('s4', 'jumpSmash', 210 / 3.6);
      else t.hit(id, touch === 5 || touch === 4 ? 'halfSmash' : 'clear', 40);
    }
    t.end(rally % 2 ? 'near' : 'far');
  }
  return t.done();
}

/** Figures of their own for watching a replay; `heard` counts what they tell the game. */
export async function screen(replay: Replay): Promise<ReplayStage & { heard(): number }> {
  const events = new GameEvents(), shuttle = new ShuttleController(events);
  const seats = await Promise.all(replay.head.seats.map(async s => {
    const player = new PlayerController(s.side === 'near' ? 'kai' : 'mai', s.side);
    return { id: s.id, player, figure: await createSimulationFigure(await athlete(), player, shuttle, events, () => .5) };
  }));
  return { seats, shuttle, effects: {}, heard: () => { events.flush(); return events.lastSeq; } };
}
