import * as THREE from 'three';
import { COURT, shortServiceLineSpan } from './CourtGeometry';

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Parquet planks, tiled by the caller via `repeat`. */
export function woodTexture(): THREE.CanvasTexture {
  const t = canvasTex(1024, 1024, (g) => {
    const planks = 16, pw = 1024 / planks;
    for (let i = 0; i < planks; i++) {
      const s = 150 + ((i * 37) % 40);
      g.fillStyle = `rgb(${s + 55},${s + 5},${s - 55})`;
      g.fillRect(i * pw, 0, pw, 1024);
      for (let k = 0; k < 30; k++) {
        g.strokeStyle = `rgba(110,60,20,${0.04 + ((k * 7 + i) % 5) * 0.015})`;
        const x = i * pw + ((k * 53 + i * 11) % pw);
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x + ((k % 3) - 1) * 4, 1024); g.stroke();
      }
      g.fillStyle = 'rgba(90,50,20,0.5)'; g.fillRect(i * pw, 0, 1.5, 1024);
      g.fillRect(i * pw, ((i * 211) % 700) + 100, pw, 1.5);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Green mat with BWF markings; spans [-w/2,w/2] × [-l/2,l/2] metres at `ppm` pixels per metre. */
export function courtMatTexture(w: number, l: number, ppm = 100): THREE.CanvasTexture {
  return canvasTex(Math.round(w * ppm), Math.round(l * ppm), (g) => {
    g.fillStyle = '#2f7d4f'; g.fillRect(0, 0, w * ppm, l * ppm);
    // subtle mat grain
    for (let i = 0; i < 1800; i++) {
      g.fillStyle = `rgba(0,0,0,${0.015 + (i % 4) * 0.008})`;
      g.fillRect((i * 97) % (w * ppm), (i * 211) % (l * ppm), 2 + (i % 5), 2);
    }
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
  });
}

/** Net mesh: dark grid on transparent background (alphaMap-style). */
export function netTexture(): THREE.CanvasTexture {
  const t = canvasTex(256, 64, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 256, 64);
    g.strokeStyle = '#fff'; g.lineWidth = 3;
    for (let x = 0; x <= 256; x += 8) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 64); g.stroke(); }
    for (let y = 0; y <= 64; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  }, false);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
