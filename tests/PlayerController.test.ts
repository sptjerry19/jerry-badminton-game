import { describe, it, expect } from 'vitest';
import { PlayerController } from '../src/player/PlayerController';
import { emptyIntent } from '../src/game/types';
import { computeWishDir, stepFacing } from '../src/player/Movement';
import * as THREE from 'three';

const DT = 1 / 120;
function run(p: PlayerController, secs: number, mk: (i: number) => Partial<ReturnType<typeof emptyIntent>>) {
  const n = Math.round(secs / DT);
  for (let i = 0; i < n; i++) p.step(DT, Object.assign(emptyIntent(), mk(i)));
}

describe('Movement helpers', () => {
  it('wish dir follows yaw frame and is normalised', () => {
    const o = new THREE.Vector3();
    computeWishDir(0, 1, 0, o); expect(o.z).toBeCloseTo(-1, 6);
    computeWishDir(1, 0, Math.PI / 2, o); expect(o.z).toBeCloseTo(-Math.sin(Math.PI / 2), 6);
    computeWishDir(1, 1, 0, o); expect(o.length()).toBeCloseTo(1, 6);
  });
  it('stepFacing caps turn rate at 720 deg/s', () => {
    expect(stepFacing(0, 3, 0.1, 720)).toBeCloseTo(Math.PI * 0.4, 6);
  });
});

describe('PlayerController', () => {
  it('walk reaches 4.0, sprint 5.8', () => {
    const p = new PlayerController('kai', 'near'); p.pos.set(0, 0, 6.5);
    run(p, 0.5, () => ({ moveY: 1 }));
    expect(p.vel.length()).toBeCloseTo(4.0, 2);
    run(p, 0.6, () => ({ moveY: 1, sprint: true }));
    expect(p.vel.length()).toBeCloseTo(5.8, 2);
  });
  it('strafe moves along the right vector of facingYaw', () => {
    const p = new PlayerController('kai', 'near'); p.pos.set(0, 0, 3);
    run(p, 0.3, () => ({ moveX: 1, facingYaw: Math.PI / 2 }));
    // yaw π/2: right = (cos, 0, −sin) = (0,0,−1)
    expect(p.vel.z).toBeLessThan(-3.9);
    expect(Math.abs(p.vel.x)).toBeLessThan(1e-6);
  });
  it('faces the intent yaw at ≤ 720°/s', () => {
    const p = new PlayerController('kai', 'near');
    run(p, 0.1, () => ({ facingYaw: 3 }));
    expect(p.facingYaw).toBeCloseTo(Math.PI * 0.4, 2);
    run(p, 0.5, () => ({ facingYaw: 3 }));
    expect(p.facingYaw).toBeCloseTo(3, 6);
  });
  it('near stays z ≥ 0.25, far stays z ≤ −0.25', () => {
    const n = new PlayerController('kai', 'near'); n.pos.set(0, 0, 2);
    run(n, 2, () => ({ moveY: 1, facingYaw: 0 }));
    expect(n.pos.z).toBeCloseTo(0.25, 6);
    const f = new PlayerController('mai', 'far'); f.pos.set(0, 0, -2);
    run(f, 2, () => ({ moveY: 1, facingYaw: Math.PI }));
    expect(f.pos.z).toBeCloseTo(-0.25, 6);
  });
  it('is clamped behind and beside the court', () => {
    const n = new PlayerController('kai', 'near'); n.pos.set(0, 0, 3);
    run(n, 3, () => ({ moveY: -1, sprint: true }));
    expect(n.pos.z).toBeCloseTo(6.7 + 2.5, 6);
    const m = new PlayerController('kai', 'near'); m.pos.set(0, 0, 3);
    run(m, 3, () => ({ moveX: 1 }));
    expect(m.pos.x).toBeCloseTo(2.59 + 1.5, 6);
  });
  it('sprint drains stamina and falls back to walking when empty', () => {
    const p = new PlayerController('kai', 'near'); p.pos.set(-4, 0, 3);
    run(p, 1, () => ({ moveX: 0, moveY: 1, sprint: true, facingYaw: -Math.PI / 2 }));
    expect(p.stamina.value).toBeCloseTo(100 - 18, 0);
    p.stamina.value = 0;
    run(p, 0.5, () => ({ moveY: 1, sprint: true, facingYaw: -Math.PI / 2 }));
    expect(p.vel.length()).toBeLessThanOrEqual(4.0 + 1e-6);
  });
  it('Q while sprinting with stamina dives', () => {
    const p = new PlayerController('kai', 'near'); p.pos.set(0, 0, 4);
    run(p, 0.3, () => ({ moveY: 1, sprint: true }));
    const before = p.stamina.value;
    p.step(DT, Object.assign(emptyIntent(), { moveY: 1, sprint: true, lungePressed: true }));
    expect(p.lungeDive.state).toBe('dive');
    expect(p.stamina.value).toBeLessThanOrEqual(before - 35 + 1);
  });
  it('Q dives from rest without sprint and requires stamina', () => {
    const p = new PlayerController('kai', 'near'); p.pos.set(0, 0, 4);
    p.step(DT, Object.assign(emptyIntent(), { lungePressed: true }));
    expect(p.lungeDive.state).toBe('dive');
    expect(p.airborne).toBe(true);
    expect(p.vel.y).toBeGreaterThan(0);
    expect(p.vel.z).toBeLessThan(0);
    const q = new PlayerController('kai', 'near'); q.pos.set(0, 0, 4); q.stamina.value = 10;
    q.step(DT, Object.assign(emptyIntent(), { lungePressed: true }));
    expect(q.lungeDive.state).toBe('none');
    expect(q.stamina.flashT).toBeGreaterThan(0);
  });
  it('Q uses a ballistic arc and stops on landing despite opposite movement input', () => {
    const p = new PlayerController('kai', 'near'); p.pos.set(0, 0, 4);
    const target = { pos: new THREE.Vector3(-2.5, 0, 4), t: .55 };
    const input = Object.assign(emptyIntent(), { lungePressed: true, moveX: 1 });
    p.step(DT, input, target);
    expect(p.vel.x).toBeLessThan(0);
    run(p, 20 * DT, () => ({ moveX: 1 }));
    expect(p.pos.y).toBeGreaterThan(.3);
    expect(p.vel.y).toBeCloseTo(0);
    run(p, 21 * DT, () => ({ moveX: 1 }));
    expect(p.pos.y).toBe(0);
    expect(p.lungeDive.state).toBe('down');
    expect(p.landedThisStep).toBe(true);
    const landed = p.pos.clone();
    run(p, .5, () => ({ moveX: 1, jumpPressed: true, lungePressed: true }));
    expect(p.pos).toEqual(landed);
    run(p, .4, () => ({}));
    expect(p.lungeDive.state).toBe('none');
    expect(p.grounded).toBe(true);
  });
  it('keeps the non-sprinting bot lunge separate from Q', () => {
    const p = new PlayerController('mai', 'far'); p.pos.set(0, 0, -4);
    p.step(DT, Object.assign(emptyIntent(), { lungePressed: true, moveY: 1 }), null, true);
    expect(p.lungeDive.state).toBe('lunge');
    expect(p.grounded).toBe(true);
  });
  it('jump reaches 1.1 m and lands', () => {
    const p = new PlayerController('kai', 'near'); p.pos.set(0, 0, 3);
    let apex = 0;
    for (let i = 0; i < 300; i++) {
      p.step(DT, Object.assign(emptyIntent(), { jumpPressed: i === 0 }));
      apex = Math.max(apex, p.pos.y);
    }
    expect(Math.abs(apex - 1.1)).toBeLessThan(0.01);
    expect(p.grounded).toBe(true);
    expect(p.pos.y).toBe(0);
  });
  it('restrictTo confines to a box', () => {
    const p = new PlayerController('kai', 'near'); p.pos.set(0, 0, 3);
    p.restrictTo({ minX: -1, maxX: 1, minZ: 5, maxZ: 6 });
    run(p, 0.1, () => ({}));
    expect(p.pos.z).toBeGreaterThanOrEqual(5);
    p.restrictTo(null);
    expect(p.bounds.minZ).toBeCloseTo(0.25, 6);
  });
  it('localVelocity: moving forward → negative z in body frame', () => {
    const p = new PlayerController('kai', 'near'); p.pos.set(0, 0, 4);
    run(p, 0.3, () => ({ moveY: 1 }));
    const o = new THREE.Vector3(); p.localVelocity(o);
    expect(o.z).toBeLessThan(-3.9); expect(Math.abs(o.x)).toBeLessThan(1e-6);
  });

  it('a dive survives an intent with cancel = true (pause/resume)', () => {
    const p = new PlayerController('kai', 'near'); p.pos.set(0, 0, 4);
    p.step(DT, Object.assign(emptyIntent(), { moveY: 1, sprint: true, lungePressed: true }));
    expect(p.lungeDive.state).toBe('dive');
    p.step(DT, Object.assign(emptyIntent(), { cancel: true }));
    expect(p.lungeDive.state).toBe('dive');
  });
  it('Shift+Q with 20 stamina does nothing and flashes (no downgrade to lunge)', () => {
    const p = new PlayerController('kai', 'near'); p.pos.set(0, 0, 4); p.stamina.value = 20;
    p.step(DT, Object.assign(emptyIntent(), { moveY: 1, sprint: true, lungePressed: true }));
    expect(p.lungeDive.state).toBe('none');
    expect(p.stamina.flashT).toBeGreaterThan(0);
    expect(p.stamina.value).toBeGreaterThan(19.5); // only one step of sprinting, no dive cost
  });
  it('holding Shift at 0 stamina stays at walk speed until stamina recovers to 10', () => {
    const p = new PlayerController('kai', 'near'); p.pos.set(-4, 0, 3); p.stamina.value = 0;
    let sprintedEarly = false, sprintedLater = false;
    for (let i = 0; i < 360; i++) {
      p.step(DT, Object.assign(emptyIntent(), { moveY: 1, sprint: true, facingYaw: -Math.PI / 2 }));
      if (p.sprinting && i >= 5 && i < 140) sprintedEarly = true; // regen from 0 takes ~1.25 s to reach 10
      if (p.sprinting && i >= 140) sprintedLater = true;
    }
    expect(sprintedEarly).toBe(false);
    expect(sprintedLater).toBe(true); // resumes once ≥ 10 stamina is back
  });
  it('keeps sprint speed while airborne after a sprint jump, and reports landing', () => {
    const p = new PlayerController('kai', 'near'); p.pos.set(-4, 0, 3);
    const mk = (j: boolean) => Object.assign(emptyIntent(), { moveY: 1, sprint: true, facingYaw: -Math.PI / 2, jumpPressed: j });
    for (let i = 0; i < 120; i++) p.step(DT, mk(false));
    p.step(DT, mk(true));
    let airSpeed = 0, landed = 0, impact = 0;
    for (let i = 0; i < 200; i++) {
      p.step(DT, mk(false));
      if (!p.grounded) airSpeed = Math.max(airSpeed, p.vel.length());
      if (p.landedThisStep) { landed++; impact = p.landingImpact; }
    }
    expect(airSpeed).toBeGreaterThan(5.7);
    expect(landed).toBe(1);
    expect(impact).toBeGreaterThan(5);
    expect(p.timeSinceLanding).toBeGreaterThan(0);
  });
});
