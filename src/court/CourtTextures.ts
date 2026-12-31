import * as THREE from 'three';
import { COURT, shortServiceLineSpan } from './CourtGeometry';
import { mulberry32 } from '../core/rng';

export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** What play leaves on a vinyl mat: faint shoe scuffs, thickest where players turn, and the welded seams between its strips. */
function wear(g: CanvasRenderingContext2D, w: number, l: number, ppm: number): void {
  const rand = mulberry32(530);
  g.save();
  g.lineCap = 'round';
  for (let i = 0; i < 420; i++) {
    const x = (.5 + (rand() + rand() - 1) * .42) * w, z = (i % 2 ? .27 : .73) * l + (rand() + rand() - 1) * l * .24, turn = rand() * Math.PI, long = .04 + rand() * .13;
    g.strokeStyle = i % 3 ? `rgba(225,240,225,${.006 + rand() * .012})` : `rgba(4,30,22,${.012 + rand() * .022})`;
    g.lineWidth = ppm * (.008 + rand() * .03);
    g.beginPath(); g.moveTo(x * ppm, z * ppm);
    g.quadraticCurveTo((x + Math.cos(turn) * long) * ppm, (z + Math.sin(turn) * long) * ppm, (x + Math.cos(turn + .12) * long * 1.7) * ppm, (z + Math.sin(turn + .12) * long * 1.7) * ppm);
    g.stroke();
  }
  g.fillStyle = 'rgba(0,25,18,.16)';
  for (const x of [-1.8, 1.8]) g.fillRect((x + w / 2) * ppm, 0, ppm * .008, l * ppm);
  g.restore();
}

/** Shadow of one tree crown on the ground, metres: its middle, its radius across the light, how much longer it is along the light, and the angle of that long side from +x to +z. */
export interface CrownShadow { readonly x: number; readonly z: number; readonly r: number; readonly stretch: number; readonly turn: number }
/** Metres from a tree to its painted shadow. The same for every sun: true lengths end before the mat, and a longer throw under a low sun would cover the middle of the court. */
const THROW = 12;

/** Shadows of `trees` with the light at `sun` shining towards the origin: away from the sun, and longer the lower it stands. */
export function crownShadows(trees: readonly { readonly x: number; readonly z: number; readonly size?: number }[], [sx, sy, sz]: readonly [number, number, number]): CrownShadow[] {
  const stretch = Math.hypot(sx, sy, sz) / sy, turn = Math.atan2(sz, sx);
  return trees.map(({ x, z, size = 1 }) => ({ x: x - Math.cos(turn) * THROW, z: z - Math.sin(turn) * THROW, r: size * .95, stretch, turn }));
}

/** Bake distant canopy shadows in world coordinates. Both floor textures get the same list, so they meet at the same edges. */
function shade(g: CanvasRenderingContext2D, ppm: number, shadows: readonly CrownShadow[]): void {
  const rand = mulberry32(49);
  const mask = document.createElement('canvas');
  mask.width = g.canvas.width;
  mask.height = g.canvas.height;
  const m = mask.getContext('2d')!;
  m.translate(mask.width/2, mask.height/2);
  m.scale(ppm, ppm);
  m.fillStyle = '#0a1712';
  for (const { x, z, r, stretch, turn } of shadows) {
    m.save(); m.translate(x, z); m.rotate(turn); m.scale(stretch, 1);
    for (let i=0; i<75; i++) {
      const a = rand()*Math.PI*2;
      const d = r*1.45*Math.sqrt(rand());
      const cx = Math.cos(a)*d, cz = Math.sin(a)*d;
      for (let j=0; j<24; j++) {
        const radius = .03+rand()*.12;
        m.beginPath();
        m.ellipse(cx+(rand()-.5)*.63, cz+(rand()-.5)*.72, radius, radius*.5, rand()*Math.PI, 0, Math.PI*2);
        m.fill();
      }
    }
    m.restore();
  }
  g.save();
  g.globalAlpha = .33;
  g.filter = 'blur(1.7px)';
  g.drawImage(mask,0,0);
  g.restore();
}

/** Canopy shadows alone, for the paving around the mat; w × l metres. */
export function shadeTexture(w: number, l: number, shadows: readonly CrownShadow[], ppm = 64): THREE.CanvasTexture {
  return canvasTex(Math.round(w * ppm), Math.round(l * ppm), g => shade(g, ppm, shadows));
}

/** Green mat with BWF markings; spans [-w/2,w/2] × [-l/2,l/2] metres at `ppm` pixels per metre. `shadows`: of the trees around it. */
export function courtMatTexture(w: number, l: number, shadows: readonly CrownShadow[] = [], ppm = 125): THREE.CanvasTexture {
  return canvasTex(Math.round(w * ppm), Math.round(l * ppm), (g) => {
    g.fillStyle = '#2c6f54'; g.fillRect(0,0,w*ppm,l*ppm);
    wear(g, w, l, ppm);
    g.fillStyle = '#ffffff';
    // rect in court metres; x/z measured from centre, z grows downwards in the canvas
    const R = (x0: number, x1: number, z0: number, z1: number): void =>
      g.fillRect((x0 + w / 2) * ppm, (z0 + l / 2) * ppm, (x1 - x0) * ppm, (z1 - z0) * ppm);
    const lw = COURT.lineWidth, D = COURT.doublesHalfWidth, S = COURT.singlesHalfWidth, L = COURT.halfLength;
    // lines occupy lw inward of their stated outer edge
    R(-D, D, -L, -L + lw); R(-D, D, L - lw, L);                  // back lines
    R(-D, -D + lw, -L, L); R(D - lw, D, -L, L);                  // doubles sidelines
    R(-S, -S + lw, -L, L); R(S - lw, S, -L, L);                  // singles sidelines
    for (const s of [-1, 1]) {
      const [z0, z1] = shortServiceLineSpan(s as 1 | -1);
      R(-D, D, z0, z1);                                          // short service lines (inside the box)
      const zl = s * COURT.doublesLongService;
      R(-D, D, s > 0 ? zl - lw : zl, s > 0 ? zl : zl + lw);      // doubles long service lines
      R(-lw / 2, lw / 2, s > 0 ? COURT.shortService : -L, s > 0 ? L : -COURT.shortService); // centre line
    }
    if (shadows.length) shade(g, ppm, shadows);
  });
}

/** Knotted net, 16 × 4 meshes to a picture. As much of it is cord as in a real net seen from the court, so what is behind stays visible. */
export function netTexture(): THREE.CanvasTexture {
  const t = canvasTex(512, 128, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 512, 128);
    g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 5;
    for (let x = 16; x < 512; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); }
    for (let y = 16; y < 128; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
    for (let x = 16; x < 512; x += 32) for (let y = 16; y < 128; y += 32) { g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); }
  }, false);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
