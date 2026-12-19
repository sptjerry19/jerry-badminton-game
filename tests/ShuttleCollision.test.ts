import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { sweptShuttleNet } from '../src/shuttle/ShuttleCollision';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const r = 0.034;

describe('sweptShuttleNet', () => {
  it('52 m/s crossing the net in one step at y=1.2 hits the mesh', () => {
    const h = sweptShuttleNet(V(0, 1.2, 0.3), V(0, 1.2, -0.13), r)!;
    expect(h.part).toBe('mesh'); expect(h.normal.z).toBeGreaterThan(0.9);
  });
  it('hits the tape at y=1.50', () => {
    expect(sweptShuttleNet(V(0, 1.5, 0.3), V(0, 1.5, -0.13), r)?.part).toBe('tape');
  });
  it('passes over the net at y=1.60', () => {
    expect(sweptShuttleNet(V(0, 1.6, 0.3), V(0, 1.6, -0.13), r)).toBeNull();
  });
  it('passes under the net at y=0.5', () => {
    expect(sweptShuttleNet(V(0, 0.5, 0.3), V(0, 0.5, -0.13), r)).toBeNull();
  });
  it('misses outside the posts', () => {
    expect(sweptShuttleNet(V(3.5, 1.2, 0.3), V(3.5, 1.2, -0.3), r)).toBeNull();
  });
  it('hits a post', () => {
    expect(sweptShuttleNet(V(3.05, 1.0, 0.3), V(3.05, 1.0, -0.3), r)?.part).toBe('post');
  });
  it('reports the hit from the far side with a -z normal', () => {
    const h = sweptShuttleNet(V(0, 1.2, -0.3), V(0, 1.2, 0.13), r)!;
    expect(h.part).toBe('mesh'); expect(h.normal.z).toBeLessThan(-0.9);
  });
  it('starting inside the r band and moving toward the plane still hits (no tunnelling)', () => {
    const h = sweptShuttleNet(V(0, 1.2, 0.02), V(0, 1.2, -0.4), r)!;
    expect(h.part).toBe('mesh'); expect(h.t).toBe(0); expect(h.normal.z).toBeGreaterThan(0.9);
  });
  it('a fast diagonal smash cannot tunnel: 0.43 m per step still hits', () => {
    expect(sweptShuttleNet(V(0.5, 1.3, 0.2), V(0.6, 1.1, -0.22), r)).not.toBeNull();
  });
});
