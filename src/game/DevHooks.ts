import * as THREE from 'three';
import type { GameEvents } from './GameEvents';
import type { ShuttleController } from '../shuttle/ShuttleController';
import type { PlayerController } from '../player/PlayerController';
import type { CameraController } from '../camera/CameraController';

/** Test/debug handle on window.__dev (DEV builds only). Later tasks add hooks; Task 17 finalises. */
export interface DevHooks {
  forceRun(on: boolean): void;
  dropShuttle(x: number, y: number, z: number, vx: number, vy: number, vz: number): void;
  state(): {
    shuttle: { pos: number[]; vel: number[]; inPlay: boolean; held: boolean; lastHitter: string | null }; forceRun: boolean;
    kai: { pos: number[]; vel: number[]; yaw: number; grounded: boolean; stamina: number; lungeDive: string; sprinting: boolean };
    camera: { yaw: number; pitch: number; pos: number[] };
    aim: { point: number[]; valid: boolean };
  };
  /** Set the camera yaw/pitch (radians) without a mouse. */
  look(yaw: number, pitch: number): void;
  teleportKai(x: number, z: number): void;
  /** Draw calls / triangles of the last rendered frame. */
  renderInfo(): { calls: number; triangles: number };
  holdShuttle(x: number, y: number, z: number): void;
  /** Move the camera (debug screenshots). */
  lookFrom(px: number, py: number, pz: number, tx: number, ty: number, tz: number): void;
  events(sinceSeq?: number): Array<{ seq: number; type: string; data: unknown }>;
}

export interface DevRuntime {
  /** Keep simulating without pointer lock. */
  forceRun: boolean;
  /** Stop the camera controller (debug screenshots via lookFrom). */
  freeCam: boolean;
}

export interface DevContext {
  shuttle: ShuttleController;
  events: GameEvents;
  runtime: DevRuntime;
  camera: THREE.Camera;
  kai: PlayerController;
  teleportKai: (x: number, z: number) => void;
  cam: CameraController;
  aim: () => { point: THREE.Vector3; valid: boolean };
  renderer: THREE.WebGLRenderer;
}

const r = (v: THREE.Vector3) => [v.x, v.y, v.z];

export function installDevHooks(ctx: DevContext): void {
  if (!import.meta.env.DEV) return;
  const hooks: DevHooks = {
    forceRun: (on) => { ctx.runtime.forceRun = on; },
    dropShuttle: (x, y, z, vx, vy, vz) => ctx.shuttle.launch(new THREE.Vector3(x, y, z), new THREE.Vector3(vx, vy, vz), z >= 0 ? 'near' : 'far'),
    state: () => ({
      shuttle: { pos: r(ctx.shuttle.state.pos), vel: r(ctx.shuttle.state.vel), inPlay: ctx.shuttle.inPlay, held: ctx.shuttle.held, lastHitter: ctx.shuttle.lastHitter },
      forceRun: ctx.runtime.forceRun,
      kai: { pos: r(ctx.kai.pos), vel: r(ctx.kai.vel), yaw: ctx.kai.facingYaw, grounded: ctx.kai.grounded, stamina: ctx.kai.stamina.value, lungeDive: ctx.kai.lungeDive.state, sprinting: ctx.kai.sprinting },
      camera: { yaw: ctx.cam.yaw, pitch: ctx.cam.pitch, pos: r(ctx.cam.position) },
      aim: { point: r(ctx.aim().point), valid: ctx.aim().valid },
    }),
    look: (yaw, pitch) => { ctx.cam.yaw = yaw; ctx.cam.pitch = pitch; },
    teleportKai: (x, z) => ctx.teleportKai(x, z),
    renderInfo: () => ({ calls: ctx.renderer.info.render.calls, triangles: ctx.renderer.info.render.triangles }),
    holdShuttle: (x, y, z) => ctx.shuttle.hold(new THREE.Vector3(x, y, z)),
    lookFrom: (px, py, pz, tx, ty, tz) => { ctx.runtime.freeCam = true; ctx.camera.position.set(px, py, pz); ctx.camera.lookAt(tx, ty, tz); },
    events: (since = 0) => ctx.events.recent.filter((e) => e.seq > since),
  };
  (window as unknown as { __dev: DevHooks }).__dev = hooks;
}
