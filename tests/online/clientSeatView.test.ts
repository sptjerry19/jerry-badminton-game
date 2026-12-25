import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { TouchInput } from '../../src/core/TouchInput';
import { MatchRoster } from '../../src/game/MatchRoster';
import { emptyIntent } from '../../src/game/types';
import type { RoomState } from '../../src/net/LobbyProtocol';
import { BUTTON } from '../../src/net/Protocol';
import { feedIntent, homeYaw, onlinePicks, onlineRoster, seatSign, turnPair, turnPoint, turnSide, turnYaw } from '../../src/online/seatView';
import { computeWishDir } from '../../src/player/Movement';

const SIDES = ['near', 'far'] as const;
const room: RoomState = { format: 'singles', code: 'ABC234', points: 11, court: 'jerry-outdoor', state: 'playing', players: [
  { seat: 's1', id: 1, name: 'Lan', avatar: null, character: 'mai', side: 'near', connected: true, rematch: false },
  { seat: 's2', id: 2, name: 'Minh', avatar: null, character: 'bona', side: 'far', connected: true, rematch: false },
] };

describe.each(SIDES)('seen from the %s seat', side => {
  it('there and back is the identity', () => {
    const p = new Vector3(1.2, 0.4, -5.1);
    expect(turnPoint(side, turnPoint(side, p.clone()))).toEqual(p);
    for (const yaw of [0, 1, -2.5, 3.1]) expect(turnYaw(side, turnYaw(side, yaw))).toBeCloseTo(yaw, 10);
    for (const s of SIDES) expect(turnSide(side, turnSide(side, s))).toBe(s);
    expect(turnPair(side, turnPair(side, { near: 7, far: 3 }))).toEqual({ near: 7, far: 3 });
  });
  it('puts the own half near, looking at the net, own score first', () => {
    expect(turnPoint(side, { x: 0, z: seatSign(side) * 3 }).z).toBe(3);
    expect(turnYaw(side, homeYaw(side))).toBeCloseTo(0, 10);
    expect(turnSide(side, side)).toBe('near');
    expect(turnPair(side, { near: 7, far: 3 }).near).toBe(side === 'near' ? 7 : 3);
  });
  it('turns a wish direction the same way as the point it leads to', () => {
    const court = computeWishDir(-1, 1, homeYaw(side), new Vector3()), seat = turnPoint(side, court);
    expect(seat.x).toBeLessThan(0);
    expect(seat.z).toBeLessThan(0);
  });
  it('a touch stick pushed up and left does the same as W and A', () => {
    const touch = new TouchInput(), frame = { phase: 'rally' as const, session: 1, side, facingYaw: homeYaw(side) + 0.15, courtAim: { x: 0, z: -seatSign(side) * 3 } };
    touch.sync(frame);
    touch.pointerDown(1, 'move', 100, 100); touch.pointerMove(1, 40, 40);
    const i = touch.sampleIntent(), seat = turnPoint(side, computeWishDir(i.moveX, i.moveY, i.facingYaw, new Vector3()));
    expect(seat.x).toBeCloseTo(-Math.SQRT1_2, 2);
    expect(seat.z).toBeCloseTo(-Math.SQRT1_2, 2);
  });
  it('makes a roster that gives this player control and view', () => {
    const roster = new MatchRoster(onlineRoster(room, side === 'near' ? 's1' : 's2')), own = roster.seat(roster.localControllerSeatId!)!;
    expect(own.side).toBe(side);
    expect(roster.viewerSeatId).toBe(own.id);
    expect(own.characterId).toBe(side === 'near' ? 'mai' : 'bona');
    expect(roster.seats.map(s => s.inputSource).sort()).toEqual(['keyboard', 'remote']);
  });
  it('loads the two characters of a singles room and no partners', () => {
    expect(onlinePicks(room, side === 'near' ? 's1' : 's2')).toEqual({ near: 'mai', far: 'bona' });
  });
});

it.each(['s1', 's2', 's3', 's4'] as const)('E04: bốn chỗ nhìn từ %s, mình là nhân vật chính của phía mình, bot được đánh dấu', seat => {
  const characters = { s1: 'kai', s2: 'mai', s3: 'jerry', s4: 'bona' } as const, ids = Object.keys(characters) as (keyof typeof characters)[];
  const four: RoomState = { ...room, format: 'doubles', players: ids.map((id, n) => ({ ...room.players[0], seat: id, side: n < 2 ? 'near' : 'far', character: characters[id],
    id: n === 3 && seat !== 's4' ? 0 : n + 1, name: 'P' + n, ...(n === 3 && seat !== 's4' && { bot: 'normal' as const }) })) };
  const roster = new MatchRoster(onlineRoster(four, seat));
  expect([roster.localControllerSeatId, roster.viewerSeatId]).toEqual([seat, seat]);
  expect(roster.seats.map(s => [s.id, s.side, s.characterId])).toEqual(ids.map((id, n) => [id, n < 2 ? 'near' : 'far', characters[id]]));
  expect(roster.seat('s4')!.inputSource).toBe(seat === 's4' ? 'keyboard' : 'bot'); expect(roster.seats.filter(s => s.inputSource === 'keyboard')).toHaveLength(1);
  const picks = onlinePicks(four, seat), mine = seat < 's3' ? 'near' : 'far';
  expect(picks[mine]).toBe(characters[seat]);
  expect(new Set([picks.near, picks.far, picks.partners!.near, picks.partners!.far]).size).toBe(4);
});

it('feeds held buttons as state and presses as edges', () => {
  const client = { set: vi.fn(), press: vi.fn() };
  const i = { ...emptyIntent(), moveX: 1, sprint: true, powerHeld: true, powerPressed: true, autoStroke: true, facingYaw: 0.2 };
  i.aim.set(1, 0, -4);
  feedIntent(client, i);
  expect(client.set).toHaveBeenCalledWith({ moveX: 1, moveY: 0, aimX: 1, aimZ: -4, yaw: 0.2, buttons: BUTTON.sprint | BUTTON.powerHeld });
  expect(client.press.mock.calls.flat()).toEqual(['powerPressed', 'autoStroke']);
});
