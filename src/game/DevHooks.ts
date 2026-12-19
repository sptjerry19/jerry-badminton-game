import * as THREE from 'three';
import type { GameEvents } from './GameEvents';
import type { ShuttleController } from '../shuttle/ShuttleController';

/** Test/debug handle on window.__dev (DEV builds only). Later tasks add hooks; Task 17 finalises. */
export interface DevHooks {
  forceRun(on: boolean): void;
  dropShuttle(x: number, y: number, z: number, vx: number, vy: number, vz: number): void;
  state(): { shuttle: { pos: number[]; vel: number[]; inPlay: boolean; held: boolean; lastHitter: string | null }; forceRun: boolean };
  holdShuttle(x: number, y: number, z: number): void;
  /** Move the camera (debug screenshots). */
  lookFrom(px: number, py: number, pz: number, tx: number, ty: number, tz: number): void;
  events(sinceSeq?: number): Array<{ seq: number; type: string; data: unknown }>;
}

export interface DevContext {
  shuttle: ShuttleController;
  events: GameEvents;
  /** Mutable flag the game loop reads: keep simulating without pointer lock. */
  runtime: { forceRun: boolean };
  camera: THREE.Camera;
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
    }),
    holdShuttle: (x, y, z) => ctx.shuttle.hold(new THREE.Vector3(x, y, z)),
    lookFrom: (px, py, pz, tx, ty, tz) => { ctx.camera.position.set(px, py, pz); ctx.camera.lookAt(tx, ty, tz); },
    events: (since = 0) => ctx.events.recent.filter((e) => e.seq > since),
  };
  (window as unknown as { __dev: DevHooks }).__dev = hooks;
}
