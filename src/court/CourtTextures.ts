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

/** Speckled acrylic finish. The mark size is in pixels, independent of court dimensions. */
function grain(g: CanvasRenderingContext2D, seed: number): void {
  const rand = mulberry32(seed);
  const { width, height } = g.canvas;
  for (let i=0; i<14000; i++) {
    g.fillStyle = i%2 ? 'rgba(255,255,215,.035)' : 'rgba(0,45,76,.036)';
    const r = 1 + rand() ** 4 * 16;
    g.beginPath();
    g.ellipse(width*rand(), height*rand(), r, r*.68, rand()*Math.PI, 0, Math.PI*2);
    g.fill();
  }
}

/** Bake distant canopy shadows in world coordinates. Both floor textures meet at the same edges. */
function shade(g: CanvasRenderingContext2D, ppm: number): void {
  const rand = mulberry32(49);
  const mask = document.createElement('canvas');
  mask.width = g.canvas.width;
  mask.height = g.canvas.height;
  const m = mask.getContext('2d')!;
  m.translate(mask.width/2, mask.height/2);
  m.scale(ppm, ppm);
  m.fillStyle = '#09295f';
  for (const [x,z,r] of [[4,2,1.45], [4,-3.8,1.2], [4.8,6,1.4], [-4.9,-.1,1.3], [-4.5,5.9,1.6], [-5,-6,1.35]]) {
    for (let i=0; i<75; i++) {
      const a = rand()*Math.PI*2;
      const d = r*1.45*Math.sqrt(rand());
      const cx = x+Math.cos(a)*d, cz = z+Math.sin(a)*d;
      for (let j=0; j<24; j++) {
        const radius = .03+rand()*.12;
        m.beginPath();
        m.ellipse(cx+(rand()-.5)*.63, cz+(rand()-.5)*.72, radius, radius*.5, rand()*Math.PI, 0, Math.PI*2);
        m.fill();
      }
    }
  }
  g.save();
  g.globalAlpha = .33;
  g.filter = 'blur(1.7px)';
  g.drawImage(mask,0,0);
  g.restore();
}

/** Paving around the mat. `leafy`: canopy shadows and fallen leaves. */
export function clayTexture(base = '#ef8e76', leafy = true): THREE.CanvasTexture {
  const ppm = 64;
  return canvasTex(20*ppm, Math.round(27.2*ppm), g => {
    const rand = mulberry32(460);
    g.fillStyle = base;
    g.fillRect(0,0,g.canvas.width,g.canvas.height);
    grain(g, 773);
    if (!leafy) return;
    shade(g, ppm);
    g.translate(g.canvas.width/2, g.canvas.height/2);
    g.scale(ppm, ppm);
    for (let i=0; i<220; i++) {
      const x=(rand()>.5?1:-1)*(3.65+rand()*1.7), z=rand()*18-9;
      const a=rand()*Math.PI;
      const r=.034+rand()*.05;
      for (const dy of [.019,0]) {
        g.fillStyle = dy ? '#79394566' : ['#ffcf25','#e6e43d','#df6023','#ffe57b'][i%4];
        g.beginPath(); g.ellipse(x-dy,z+dy,r,r*.42,a,0,Math.PI*2); g.fill();
      }
    }
  });
}

/** Green mat with BWF markings; spans [-w/2,w/2] × [-l/2,l/2] metres at `ppm` pixels per metre. */
export function courtMatTexture(w: number, l: number, ppm = 125): THREE.CanvasTexture {
  return canvasTex(Math.round(w * ppm), Math.round(l * ppm), (g) => {
    const paint = g.createLinearGradient(0,0,w*ppm,0);
    paint.addColorStop(0,'#149c78');
    paint.addColorStop(.5,'#34c595');
    paint.addColorStop(1,'#18a882');
    g.fillStyle = paint; g.fillRect(0,0,w*ppm,l*ppm);
    grain(g, 530);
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
    shade(g, ppm);
  });
}

/** Net mesh: dark grid on transparent background (alphaMap-style). */
export function netTexture(): THREE.CanvasTexture {
  const t = canvasTex(256, 64, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 256, 64);
    g.strokeStyle = '#fff'; g.lineWidth = 1.4;
    for (let x = 0; x <= 256; x += 8) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 64); g.stroke(); }
    for (let y = 0; y <= 64; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  }, false);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
