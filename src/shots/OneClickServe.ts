import type { Box } from '../court/CourtGeometry';
import { config } from '../game/GameConfig';
import type { PlayerIntent } from '../game/types';
import type { ShuttleController } from '../shuttle/ShuttleController';
import { simulateUntil } from '../shuttle/ShuttlePhysics';
import { serveKindForAim, type ServeSystem } from './ServeSystem';

/** Keep a service target inside the receiver's box, away from its lines. */
export function clampServeAim(aim: PlayerIntent['aim'], box: Box): void {
  const inset = config.serve.targetInset, inside = (v: number, lo: number, hi: number) => Math.min(hi - inset, Math.max(lo + inset, v));
  aim.set(inside(aim.x, box.minX, box.maxX), 0, inside(aim.z, box.minZ, box.maxZ));
}

/** Online service: one click tosses towards a legal target and the stroke times itself. The server and the server's own screen share this rule. */
export function oneClickServe(i: PlayerIntent, box: Box, serve: ServeSystem, shuttle: ShuttleController): void {
  clampServeAim(i.aim, box);
  const pressed = i.powerPressed || i.softPressed;
  i.powerPressed = i.softPressed = i.powerReleased = i.softReleased = false;
  if (serve.state === 'holding' && pressed) {
    if (serveKindForAim(i.aim.z) === 'short') i.softPressed = true; else i.powerPressed = true;
  } else if (serve.state === 'tossed') {
    const s = config.swing, windup = (serve.kind === 'short' ? s.softDuration : s.powerDuration) * s.idealPhase;
    const contact = simulateUntil(shuttle.state, config.shuttle, (p, v) => v.y < 0 && p.y < config.serve.idealContactY, 2);
    if (contact && contact.t <= windup) i.powerReleased = i.softReleased = true;
  }
}
