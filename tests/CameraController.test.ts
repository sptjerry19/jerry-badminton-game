import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { CameraController } from '../src/camera/CameraController';
import { config } from '../src/game/GameConfig';
import { HALL } from '../src/court/CourtGeometry';

describe('CameraController.poseNow', () => {
  it('uses the current yaw immediately and keeps the camera above minHeight and inside the hall', () => {
    const cam = new CameraController(new THREE.PerspectiveCamera());
    const pos = new THREE.Vector3(), fwd = new THREE.Vector3();
    cam.update(0.016, new THREE.Vector3(0, 1.15, 3), { sprinting: false });
    cam.yaw = Math.PI / 2; cam.pitch = -1.1; // yaw changed after the last update
    cam.poseNow(pos, fwd);
    expect(fwd.x).toBeCloseTo(-Math.cos(-1.1), 6);
    expect(pos.y).toBeGreaterThanOrEqual(config.camera.minHeight);
    cam.pitch = 0; cam.distance = 50;
    cam.poseNow(pos, fwd);
    expect(pos.x).toBeLessThanOrEqual(HALL.maxX);
    expect(pos.x).toBeGreaterThanOrEqual(HALL.minX);
  });
});

it('adjusts view elevation independently of the tracked court pitch', () => {
  const cam = new CameraController(new THREE.PerspectiveCamera());
  const pos = new THREE.Vector3(), fwd = new THREE.Vector3();
  cam.pitch = -0.08;
  cam.adjustAimHeight(1);
  cam.adjustAimHeight(1);
  expect(cam.aimHeight).toBe(1);
  cam.poseNow(pos, fwd);
  expect(fwd.y).toBeGreaterThan(Math.sin(cam.pitch));

  cam.pitch = -0.14;
  expect(cam.aimHeight).toBe(1);
  cam.adjustAimHeight(-1);
  cam.poseNow(pos, fwd);
  expect(fwd.y).toBeCloseTo(Math.sin(cam.pitch), 6);

  cam.adjustAimHeight(-1);
  cam.adjustAimHeight(-1);
  cam.poseNow(pos, fwd);
  expect(cam.aimHeight).toBe(-1);
  expect(fwd.y).toBeLessThan(Math.sin(cam.pitch));
  cam.resetAimHeight();
  expect(cam.aimHeight).toBe(0);
});
