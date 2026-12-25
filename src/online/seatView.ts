import { wrapAngle } from '../core/math';
import { mainAndPartner, type CourtPicks } from '../game/DoublesLineup';
import { MatchRoster, type MatchRosterConfig } from '../game/MatchRoster';
import { other, type PlayerIntent, type SeatId, type Side } from '../game/types';
import type { RoomState } from '../net/LobbyProtocol';
import type { NetClient } from '../net/NetClient';
import { BUTTON, type ButtonName } from '../net/Protocol';

/*
 * Online play turns the camera, not the match. The server, NetClient, figures and shuttle all keep
 * court coordinates; the far player is simply filmed from behind, as Game already does for a viewer
 * on that side (viewSide, courtAim, cam.yaw). Movement is relative to the yaw sent with it, so the
 * same keys work from both ends. Only what lists "me first" needs the turning helpers.
 */

/** 1 for the near seat, -1 for the far one: the own half is where z * sign is positive. */
export const seatSign = (side: Side): 1 | -1 => side === 'near' ? 1 : -1;
/** Yaw of a player, or of the camera behind them, looking straight at the net. */
export const homeYaw = (side: Side): number => side === 'near' ? 0 : Math.PI;

/** Turn a court point or velocity, in place, to how a seat sees it (own half at +z). Its own inverse. */
export function turnPoint<T extends { x: number; z: number }>(side: Side, p: T): T {
  if (side === 'far') { p.x = -p.x || 0; p.z = -p.z || 0; }
  return p;
}
/** Court yaw as seen from a seat, and back. */
export const turnYaw = (side: Side, yaw: number): number => wrapAngle(side === 'near' ? yaw : yaw + Math.PI);
/** A court side as seen from a seat, and back: the own side is always `near`. */
export const turnSide = (side: Side, value: Side): Side => side === 'near' ? value : other(value);
/** Score, names or similar with the own side under `near`, and back. */
export const turnPair = <T>(side: Side, pair: Readonly<Record<Side, T>>): Record<Side, T> =>
  ({ near: pair[side], far: pair[other(side)] });

/** Buttons that are down; the other flags of an intent act on one tick. */
const HELD = ['sprint', 'powerHeld', 'softHeld', 'backHeld'] as const satisfies readonly ButtonName[];
const EDGES = ['cancel', 'jumpPressed', 'lungePressed', 'powerPressed', 'powerReleased', 'softPressed', 'softReleased',
  'smashPressed', 'autoStroke'] as const satisfies readonly ButtonName[];

/**
 * Give one sampled intent from the keyboard, mouse or touch to the network client. A press stays
 * latched until the next tick, so once per frame is enough. Aim and yaw are in court coordinates.
 */
export function feedIntent(client: Pick<NetClient, 'set' | 'press'>, i: PlayerIntent): void {
  let buttons = 0;
  for (const name of HELD) if (i[name]) buttons |= BUTTON[name];
  client.set({ moveX: i.moveX, moveY: i.moveY, aimX: i.aim.x, aimZ: i.aim.z, yaw: i.facingYaw, buttons });
  for (const name of EDGES) if (i[name]) client.press(name);
}

/** The lineup for Game: the own seat is local controller and viewer, so camera, aim and touch follow it. */
export function onlineRoster(room: RoomState, id: SeatId): MatchRosterConfig {
  return { localControllerSeatId: id, viewerSeatId: id, seats: room.players.map(p => ({
    id: p.seat, teamId: p.side === 'near' ? 'A' : 'B', side: p.side, characterId: p.character,
    displayName: p.name, inputSource: p.seat === id ? 'keyboard' : p.bot ? 'bot' : 'remote', ...(!p.bot && { accountId: String(p.id) }),
  })) };
}
/** Who stands where on this screen: the own seat is the main figure of its side. */
export function onlinePicks(room: RoomState, id: SeatId): CourtPicks {
  const roster = new MatchRoster(onlineRoster(room, id));
  if (room.format === 'singles') return { near: roster.seatsOnSide('near')[0].characterId, far: roster.seatsOnSide('far')[0].characterId };
  const [near, mate] = mainAndPartner(roster, 'near'), [far, rival] = mainAndPartner(roster, 'far');
  return { near: near.characterId, far: far.characterId, partners: { near: mate.characterId, far: rival.characterId } };
}
