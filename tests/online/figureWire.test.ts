import { describe, expect, it } from 'vitest';
import type { ShotType } from '../../src/game/types';
import { actionOf, applyMotion, decodeStroke, encodeMotion, encodeStroke, strokeAt } from '../../src/net/FigureWire';
import { netConfig } from '../../src/net/NetConfig';
import { PlayerController } from '../../src/player/PlayerController';
import type { StrokeView } from '../../src/shots/SwingSystem';

const TICK = 1 / netConfig.tickRate;
const stroke = (over: Partial<StrokeView> = {}): StrokeView => ({ state: 'swinging', button: 'power', elapsed: 5 * TICK, charge: .5, family: 'overhead', hand: 'fore',
  shot: 'clear', duration: .24, contact: [.4, 2.3, -.5], human: true, finish: 1, ...over });

describe('strokes on the wire', () => {
  it('round-trips a stroke, placed by its start tick', () => {
    const back = strokeAt(decodeStroke(encodeStroke(stroke(), 100, false)!), 103)!;
    expect(back).toMatchObject({ state: 'swinging', button: 'power', family: 'overhead', hand: 'fore', shot: 'clear', contact: [.4, 2.3, -.5], human: true, finish: 1 });
    expect(back.elapsed).toBeCloseTo(8 * TICK);
    expect(strokeAt(decodeStroke(encodeStroke(stroke(), 100, false)!), 95)).toBeNull();
    expect(strokeAt(decodeStroke(encodeStroke(stroke(), 100, false)!), 140)).toBeNull();
  });
  it('makes a drop, a clear and a smash of the opponent look the same until the contact', () => {
    const shots: ShotType[] = ['drop', 'fastDrop', 'clear', 'halfSmash', 'attackClear'];
    const seen = shots.map(shot => JSON.stringify(encodeStroke(stroke({ shot }), 100, true)));
    expect(new Set(seen).size).toBe(1);
    const struck = shots.map(shot => decodeStroke(encodeStroke(stroke({ shot, finish: .7 }), 100, true)!).shot);
    expect(struck).toEqual(shots);
  });
  it('sends the kind of service only once it is struck', () => {
    const serve = stroke({ family: 'serve', shot: 'serveShort' });
    expect(encodeStroke(serve, 100, true)).toBeUndefined();
    expect(encodeStroke({ ...serve, finish: .7 }, 100, true)).toBeDefined();
  });
  it('sends nothing but start and button of a charge', () => {
    expect(encodeStroke(stroke({ state: 'charging', button: 'soft' }), 100, true)).toEqual([95, 1]);
    expect(encodeStroke(null, 100, true)).toBeUndefined();
  });
});

describe('motion on the wire', () => {
  it('stays short while running and carries a dive', () => {
    const p = new PlayerController('kai', 'near'), shown = new PlayerController('kai', 'near');
    p.vel.set(1.234, 0, -2);
    expect(encodeMotion(p)).toHaveLength(4);
    p.lungeDive.state = 'dive'; p.lungeDive.duration = .35;
    const wire = JSON.parse(JSON.stringify(encodeMotion(p)));
    expect(actionOf(wire)).toBe('dive');
    applyMotion(shown, wire, .1);
    expect(shown.vel.x).toBeCloseTo(1.23);
    expect(shown.lungeDive.state).toBe('dive');
    expect(shown.lungeDive.elapsed).toBeCloseTo(.1);
    expect(shown.grounded).toBe(false);
  });
});
