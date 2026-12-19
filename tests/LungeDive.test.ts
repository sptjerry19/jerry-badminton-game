import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { LungeDive } from '../src/player/LungeDive';

const DT = 1 / 120;
const X = new THREE.Vector3(1, 0, 0);

function run(kind: 'lunge' | 'dive', seconds: number) {
  const ld = new LungeDive();
  ld.start(kind, X);
  let dist = 0, moveEnd = -1, t = 0;
  const states: string[] = [];
  for (let i = 0; i < Math.ceil(seconds / DT - 1e-6); i++) {
    const r = ld.update(DT);
    if (r.vel) { dist += r.vel.x * DT; moveEnd = t + DT; }
    t += DT;
    states.push(ld.state);
  }
  return { ld, dist, moveEnd, states };
}

describe('LungeDive', () => {
  it('lunge covers 1.6 m in 0.22 s then locks 0.35 s', () => {
    const { dist, moveEnd, ld } = run('lunge', 0.22);
    expect(dist).toBeCloseTo(1.6, 1);
    expect(Math.abs(dist - 1.6)).toBeLessThan(0.05);
    expect(moveEnd).toBeCloseTo(0.22, 2);
    expect(ld.state).toBe('lungeRecover');
    const r = run('lunge', 0.22 + 0.30);
    expect(r.ld.state).toBe('lungeRecover');
    expect(r.ld.update(DT).locked).toBe(true);
    expect(run('lunge', 0.22 + 0.34).ld.state).toBe('lungeRecover');
    expect(run('lunge', 0.22 + 0.35 + 0.02).ld.state).toBe('none');
  });
  it('velocity decays over the lunge', () => {
    const ld = new LungeDive(); ld.start('lunge', X);
    const first = ld.update(DT).vel!.x;
    for (let i = 0; i < 20; i++) ld.update(DT);
    expect(ld.update(DT).vel!.x).toBeLessThan(first * 0.6);
  });
  it('dive covers 2.6 m in 0.35 s and stays locked 0.8 s more', () => {
    const { dist, ld } = run('dive', 0.35);
    expect(Math.abs(dist - 2.6)).toBeLessThan(0.05);
    expect(ld.state).toBe('down');
    expect(run('dive', 0.35 + 0.78).ld.state).not.toBe('none');
    expect(run('dive', 0.35 + 0.8 + 0.02).ld.state).toBe('none');
    const states = run('dive', 1.2).states;
    expect(states).toContain('down');
    expect(states).toContain('getUp');
  });
  it('reachBonus: 0.35 for 0.3 s of a lunge, 0.5 during a dive, else 0', () => {
    const ld = new LungeDive();
    expect(ld.reachBonus()).toBe(0);
    ld.start('lunge', X);
    for (let i = 0; i < 30; i++) ld.update(DT); // 0.25 s
    expect(ld.reachBonus()).toBe(0.35);
    for (let i = 0; i < 10; i++) ld.update(DT); // 0.333 s
    expect(ld.reachBonus()).toBe(0);
    const d = new LungeDive();
    d.start('dive', X);
    for (let i = 0; i < 20; i++) d.update(DT);
    expect(d.reachBonus()).toBe(0.5);
  });
  it('moves along the given direction', () => {
    const ld = new LungeDive(); ld.start('lunge', new THREE.Vector3(0, 0, -2));
    const v = ld.update(DT).vel!;
    expect(v.z).toBeLessThan(0);
    expect(v.x).toBeCloseTo(0, 9);
  });
});
