import * as THREE from 'three';
import { COURT, netTopY } from '../court/CourtGeometry';

/** t ∈ [0,1] along the swept segment; point = shuttle CENTRE at contact; normal points from the obstacle toward the shuttle. */
export interface SweepHit { t: number; normal: THREE.Vector3; point: THREE.Vector3 }
export type NetPart = 'mesh' | 'tape' | 'post';

const lerp3 = (a: THREE.Vector3, b: THREE.Vector3, t: number) => new THREE.Vector3().lerpVectors(a, b, t);

export function sweptSpherePlaneY(p0: THREE.Vector3, p1: THREE.Vector3, r: number, planeY: number): SweepHit | null {
  const level = planeY + r;
  if (p1.y >= level && p0.y >= level) return null;
  if (p1.y >= p0.y) return null;                       // moving away or level
  const t = p0.y <= level ? 0 : (p0.y - level) / (p0.y - p1.y);
  const point = lerp3(p0, p1, t); point.y = Math.max(point.y, level);
  return { t, normal: new THREE.Vector3(0, 1, 0), point };
}

/** Both spheres may move linearly over the step; solved in relative motion. */
export function sweptSphereSphere(
  b0: THREE.Vector3, b1: THREE.Vector3, rb: number, h0: THREE.Vector3, h1: THREE.Vector3, rh: number,
): SweepHit | null {
  const R = rb + rh;
  const r0 = new THREE.Vector3().subVectors(b0, h0);
  const d = new THREE.Vector3().subVectors(b1, b0).sub(new THREE.Vector3().subVectors(h1, h0));
  const a = d.lengthSq(), b = 2 * r0.dot(d), c = r0.lengthSq() - R * R;
  let t: number;
  if (c <= 0) {                                         // already overlapping: only a hit if closing in
    if (b >= 0) return null;
    t = 0;
  } else {
    if (a < 1e-12 || b >= 0) return null;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return null;
    t = (-b - Math.sqrt(disc)) / (2 * a);
    if (t < 0 || t > 1) return null;
  }
  const rel = r0.clone().addScaledVector(d, t);
  const len = rel.length();
  const normal = len > 1e-9 ? rel.divideScalar(len) : new THREE.Vector3(0, 1, 0);
  return { t, normal, point: lerp3(b0, b1, t) };
}

const _ab = new THREE.Vector3(), _ap = new THREE.Vector3();
function closestOnSegment(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, out: THREE.Vector3): number {
  _ab.subVectors(b, a); _ap.subVectors(p, a);
  const l2 = _ab.lengthSq();
  const u = l2 < 1e-12 ? 0 : Math.min(1, Math.max(0, _ap.dot(_ab) / l2));
  out.copy(a).addScaledVector(_ab, u);
  return p.distanceTo(out);
}

/** Capsule endpoints A and B both move linearly; earliest distance crossing found by sampling then bisection. */
export function sweptSphereCapsule(
  b0: THREE.Vector3, b1: THREE.Vector3, rb: number,
  a0: THREE.Vector3, a1: THREE.Vector3, bA0: THREE.Vector3, bA1: THREE.Vector3, rc: number,
): SweepHit | null {
  const R = rb + rc;
  const p = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), q = new THREE.Vector3();
  const f = (t: number) => {
    p.lerpVectors(b0, b1, t); A.lerpVectors(a0, a1, t); B.lerpVectors(bA0, bA1, t);
    return closestOnSegment(p, A, B, q) - R;
  };
  const N = 12;
  let prevT = 0, prevF = f(0);
  // Neither side can close a gap wider than the distance both travel in this step.
  if (prevF > b0.distanceTo(b1) + Math.max(a0.distanceTo(a1), bA0.distanceTo(bA1)) + 1e-9) return null;
  let lo = -1, hi = -1;
  if (prevF <= 0) { lo = hi = 0; }
  else for (let i = 1; i <= N; i++) {
    const t = i / N, ft = f(t);
    if (ft <= 0) { lo = prevT; hi = t; break; }
    prevT = t; prevF = ft;
  }
  if (lo < 0) return null;
  let t = hi;
  if (hi > lo) { for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (f(m) <= 0) hi = m; else lo = m; } t = hi; }
  f(t);
  const normal = new THREE.Vector3().subVectors(p, q);
  const len = normal.length();
  if (len < 1e-9) normal.set(0, 1, 0); else normal.divideScalar(len);
  if (t === 0) { // overlapping at the start: only count if the shuttle is moving into the capsule
    const vrel = new THREE.Vector3().subVectors(b1, b0).sub(new THREE.Vector3().subVectors(a1, a0).add(new THREE.Vector3().subVectors(bA1, bA0)).multiplyScalar(0.5));
    if (vrel.dot(normal) >= 0) return null;
  }
  return { t, normal, point: lerp3(b0, b1, t) };
}

/** Moving point (2D) vs circle; earliest t in [0,1] where distance == R while approaching. */
function sweepPointCircle2D(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, R: number): { t: number; nx: number; ny: number } | null {
  const rx = ax - cx, ry = ay - cy, dx = bx - ax, dy = by - ay;
  const a = dx * dx + dy * dy, b = 2 * (rx * dx + ry * dy), c = rx * rx + ry * ry - R * R;
  let t: number;
  if (c <= 0) { if (b >= 0) return null; t = 0; }
  else { if (a < 1e-12 || b >= 0) return null; const disc = b * b - 4 * a * c; if (disc < 0) return null; t = (-b - Math.sqrt(disc)) / (2 * a); if (t < 0 || t > 1) return null; }
  const px = rx + dx * t, py = ry + dy * t, len = Math.hypot(px, py) || 1;
  return { t, nx: px / len, ny: py / len };
}

export const NET_MESH_BOTTOM = 0.76;
const POST_TOP = COURT.netHeightPost;
const _zero = new THREE.Vector3(), _top = new THREE.Vector3(0, POST_TOP, 0);
const _pa0 = new THREE.Vector3(), _pa1 = new THREE.Vector3();

/** Net plane z=0 (mesh below the tape, tape on top) and the two posts; earliest hit wins. */
export function sweptShuttleNet(p0: THREE.Vector3, p1: THREE.Vector3, r: number): (SweepHit & { part: NetPart }) | null {
  const hw = COURT.postX, tapeH = COURT.tapeHeight, tapeR = tapeH / 2;
  let best: (SweepHit & { part: NetPart }) | null = null;
  const consider = (t: number, normal: THREE.Vector3, part: NetPart) => {
    if (!best || t < best.t) best = { t, normal, point: lerp3(p0, p1, t), part };
  };

  // mesh: plane z = 0 crossed by the sphere surface, between the net bottom and the tape
  if (p0.z !== p1.z) {
    const side = p0.z >= 0 ? 1 : -1, level = side * r, dz = p1.z - p0.z;
    const approaching = side > 0 ? dz < 0 : dz > 0;
    // also covers a start already inside the r band: that is a hit at t = 0 (no tunnelling)
    if (approaching && side * p1.z < r && side * p0.z >= 0) {
      const t = side * p0.z >= r ? (level - p0.z) / dz : 0;
      const x = p0.x + (p1.x - p0.x) * t, y = p0.y + (p1.y - p0.y) * t;
      if (Math.abs(x) <= hw && y >= NET_MESH_BOTTOM && y <= netTopY(x) - tapeH) {
        consider(t, new THREE.Vector3(0, 0, side), 'mesh');
        if (t === 0 && best) (best as { point: THREE.Vector3 }).point.z = level;
      }
    }
  }
  // tape: horizontal cylinder along x, solved in the (y, z) plane
  if (Math.min(p0.x, p1.x) <= hw && Math.max(p0.x, p1.x) >= -hw) {
    const xm = Math.min(hw, Math.abs((p0.x + p1.x) / 2));
    const h = sweepPointCircle2D(p0.y, p0.z, p1.y, p1.z, netTopY(xm) - tapeR, 0, r + tapeR);
    if (h) {
      const x = p0.x + (p1.x - p0.x) * h.t;
      if (Math.abs(x) <= hw) consider(h.t, new THREE.Vector3(0, h.nx, h.ny).normalize(), 'tape');
    }
  }
  // posts: vertical capsules, radius 0.02, height 0 → 1.55
  for (const s of [-1, 1]) {
    _pa0.copy(_zero).setX(s * hw); _pa1.copy(_top).setX(s * hw);
    const h = sweptSphereCapsule(p0, p1, r, _pa0, _pa0, _pa1, _pa1, 0.02);
    if (h) consider(h.t, h.normal, 'post');
  }
  return best;
}
