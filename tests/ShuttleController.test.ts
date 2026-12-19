import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { GameEvents, type GameEventMap } from '../src/game/GameEvents';
import { ShuttleController, type BodyCapsule } from '../src/shuttle/ShuttleController';
import { config } from '../src/game/GameConfig';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
function setup() {
  const events = new GameEvents(); const log: Array<{ t: string; d: any }> = [];
  for (const k of ['shuttleLanded', 'shuttleNet', 'shuttleBody', 'shuttleOutOfHall'] as Array<keyof GameEventMap>)
    events.on(k, ((d: unknown) => log.push({ t: k, d })) as never);
  const c = new ShuttleController(events);
  const run = (sec: number, bodies: BodyCapsule[] = []) => { for (let i = 0; i < Math.round(sec * 120); i++) { c.step(1 / 120, bodies); events.flush(); } };
  return { c, log, run, events };
}

describe('ShuttleController', () => {
  it('mesh hit drops the shuttle on the side it came from', () => {
    const { c, log, run } = setup();
    c.launch(V(0, 1.2, 1.0), V(0, 0, -30), 'near');
    run(3);
    expect(log.find((e) => e.t === 'shuttleNet')!.d.part).toBe('mesh');
    const l = log.find((e) => e.t === 'shuttleLanded')!;
    expect(l.d.pos.z).toBeGreaterThan(0);
    expect(c.inPlay).toBe(false);
    expect(c.state.pos.z).toBeGreaterThan(0);
  });
  it('tape reverses vy upward at ×0.25 speed', () => {
    const { c, log, events } = setup();
    c.launch(V(0, 1.9, 0), V(0, -10, 0), 'near');
    const speedIn = 10;
    for (let i = 0; i < 60 && !log.some((e) => e.t === 'shuttleNet'); i++) { c.step(1 / 120, []); events.flush(); }
    expect(c.state.vel.y).toBeGreaterThan(0);
    expect(c.state.vel.length()).toBeLessThan(speedIn * 0.3);
    expect(c.state.vel.length()).toBeGreaterThan(speedIn * 0.2);
  });
  it('shuttle resting on the tape is pushed to the last hitter side after 1 s', () => {
    for (const side of ['near', 'far'] as const) {
      const { c, log, run } = setup();
      c.launch(V(0, 1.5615, 0), V(0, 0, 0), side);
      run(0.9);
      expect(log.some((e) => e.t === 'shuttleLanded')).toBe(false);
      run(2.5);
      const l = log.find((e) => e.t === 'shuttleLanded')!;
      expect(l).toBeDefined();
      expect(Math.sign(l.d.pos.z)).toBe(side === 'near' ? 1 : -1);
    }
  });
  it('smash and drive into the mesh drop at the foot of the net on the hitter side', () => {
    for (const speed of [52, 30]) {
      const { c, log, run } = setup();
      c.launch(V(0, 1.2, 1.0), V(0, 0, -speed), 'near');
      run(3);
      expect(log.some((e) => e.t === 'shuttleNet' && e.d.part === 'mesh')).toBe(true);
      const l = log.find((e) => e.t === 'shuttleLanded')!;
      expect(l.d.pos.z).toBeGreaterThan(0); expect(Math.abs(l.d.pos.z)).toBeLessThanOrEqual(0.3);
    }
  });
  it('a slow forward trickle over the tape is not frozen and can carry over to the far side', () => {
    for (const vz of [-1.5, -2, -3]) {
      const { c, log, run } = setup();
      c.launch(V(0, 1.57, 0.12), V(0, 0, vz), 'near');
      run(0.9);
      const l = log.find((e) => e.t === 'shuttleLanded');
      expect(l, `vz=${vz}`).toBeDefined();
      if (vz <= -2) expect(l!.d.pos.z, `vz=${vz}`).toBeLessThan(0);   // faster cords carry over; slower may fall either way
    }
  });
  it('rest on the tape emits shuttleNet when pushed off', () => {
    const { c, log, run } = setup();
    c.launch(V(0, 1.5615, 0), V(0, 0, 0), 'far');
    run(3);
    expect(log.some((e) => e.t === 'shuttleNet' && e.d.part === 'tape')).toBe(true);
  });
  it('hold() clears the previous hitter', () => {
    const { c } = setup();
    c.launch(V(0, 2, 3), V(0, 0, -5), 'near'); c.hold(V(0, 1, 5));
    expect(c.lastHitter).toBeNull();
  });
  it('body capsule contact emits shuttleBody with the owner and ends play', () => {
    const { c, log, run } = setup();
    const body: BodyCapsule = { owner: 'far', a0: V(0, 0.3, -3), a1: V(0, 0.3, -3), b0: V(0, 2.4, -3), b1: V(0, 2.4, -3), r: 0.25 };
    c.launch(V(0, 2.0, 0.5), V(0, 0, -20), 'near');
    run(1, [body]);
    expect(log.find((e) => e.t === 'shuttleBody')!.d.owner).toBe('far');
    expect(c.inPlay).toBe(false);
  });
  it('y > ceiling emits shuttleOutOfHall', () => {
    const { c, log, run } = setup();
    c.launch(V(0, 11.9, 3), V(0, 30, 0), 'near');
    run(1);
    expect(log.some((e) => e.t === 'shuttleOutOfHall')).toBe(true);
    expect(c.inPlay).toBe(false);
  });
  it('lands once on the floor with lastHitter', () => {
    const { c, log, run } = setup();
    c.launch(V(1, 2, 4), V(0, 0, 0), 'near');
    run(2);
    const l = log.filter((e) => e.t === 'shuttleLanded');
    expect(l.length).toBe(1); expect(l[0].d.lastHitter).toBe('near');
    expect(l[0].d.pos.y).toBeLessThanOrEqual(config.shuttle.corkRadius + 1e-6);
  });
  it('hold keeps the shuttle in hand without integrating; release frees it', () => {
    const { c, run } = setup();
    c.hold(V(1, 1, 5)); run(0.5);
    expect(c.held).toBe(true); expect(c.state.pos.y).toBe(1);
    c.release(V(0, 0, 0)); expect(c.held).toBe(false);
  });
  it('orientation aligns the cork end (−y) with velocity after the flip', () => {
    const { c, run } = setup();
    c.launch(V(0, 3, 2), V(0, 0, -20), 'near');
    run(0.2);
    const down = new THREE.Vector3(0, -1, 0).applyQuaternion(c.orientation);
    const dir = c.state.vel.clone().normalize();
    expect(down.dot(dir)).toBeGreaterThan(0.95);
  });
});
