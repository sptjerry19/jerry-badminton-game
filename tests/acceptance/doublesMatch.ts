import modelUrl from '../../public/models/athlete.glb?url&inline';
import { Vector3 } from 'three';
import { config } from '../../src/game/GameConfig';
import { MatchRoster } from '../../src/game/MatchRoster';
import type { InputSource, SeatId, ShotType, Side } from '../../src/game/types';
import { HeadlessDoubles, type HeadlessDoublesOptions } from '../../src/simulation/HeadlessDoubles';
import { parseSimulationTemplate } from '../../src/simulation/SimulationFigure';
import { solveByApex } from '../../src/shots/ShotSolver';

export const A1 = 's1', A2 = 's2', B1 = 's3', B2 = 's4';
export const SEATS: readonly SeatId[] = [A1, A2, B1, B2];
const template = parseSimulationTemplate(Uint8Array.from(atob(modelUrl.split(',')[1]!), c => c.charCodeAt(0)).buffer);

/** A1 and A2 near, B1 and B2 far; `people` go through the human input path. */
export async function doubles(people: readonly SeatId[] = [], options: Partial<HeadlessDoublesOptions> = {}): Promise<HeadlessDoubles> {
  const inputSource = (id: SeatId): InputSource => people.includes(id) ? 'remote' : 'bot';
  const roster = new MatchRoster({ localControllerSeatId: null, viewerSeatId: null, seats: SEATS.map((id, n) => ({
    id, teamId: n < 2 ? 'A' : 'B', side: n < 2 ? 'near' : 'far', characterId: 'kai', displayName: id, inputSource: inputSource(id) })) });
  const match = await HeadlessDoubles.create(await template, { seed: 314159, points: 11, difficulty: 'normal', roster,
    firstServer: A1, firstReceiver: B1, ...options });
  match.start();
  return match;
}

/** Deliver a scripted hit through the real event handlers: an arc peaking at `apex` that lands at (x, z). */
export function hit(match: HeadlessDoubles, id: SeatId, shot: ShotType, from: Vector3, x: number, z: number, apex: number): void {
  const { side } = match.seat(id), vel = solveByApex(from, new Vector3(x, 0, z), apex, config.shuttle, new Vector3());
  match.shuttle.launch(from, vel, side, id);
  match.events.emit('shuttleHit', { owner: side, seatId: id, pos: from.clone(), speed: vel.length(), shot, grade: 'good', errorMs: 0 });
  match.events.flush();
  if (match.flow.state !== 'rally') throw new Error(`The scripted ${shot} by ${id} is not legal here`);
}

/** Start a fresh rally, freeing all four players, with a high shuttle on its way to `to`. */
export function openRally(match: HeadlessDoubles, to: Side = 'near'): void {
  match.flow.beginServe(); match.events.flush();
  const send = (id: SeatId, shot: ShotType): void => {
    const sign = match.seat(id).side === 'near' ? 1 : -1;
    hit(match, id, shot, new Vector3(0, 1.4, sign * 4), 0, sign * -5, 6);
  };
  const { rules } = match, receiver = rules.receiverSeat();
  send(rules.serverSeat(), 'serveLong');
  if (rules.server === to) send(receiver, 'clear');
  else { send(receiver, 'clear'); send(rules.serverSeat(), 'clear'); }
}

export function place(match: HeadlessDoubles, id: SeatId, x: number, z: number): void {
  const { player, figure } = match.seat(id);
  player.pos.set(x, 0, z); player.vel.set(0, 0, 0); figure.swing.reset(); figure.body.reset();
}
