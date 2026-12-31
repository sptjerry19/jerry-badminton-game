import * as THREE from 'three';
import { COURT, netTopY } from './CourtGeometry';
import { canvasTex, netTexture } from './CourtTextures';
import { Solids } from './Solids';

const NET_DEPTH = 0.76; // mesh height below the tape
const MESH = .025;

/** White tape folded over the cord, with a line of stitches near its lower edge. */
function tapeTexture(): THREE.CanvasTexture {
  const map = canvasTex(256, 64, g => {
    g.fillStyle = '#f6f8fb'; g.fillRect(0, 0, 256, 64);
    g.fillStyle = 'rgba(120,132,150,.16)'; g.fillRect(0, 0, 256, 7); g.fillRect(0, 58, 256, 6);
    g.strokeStyle = 'rgba(110,122,140,.55)'; g.lineWidth = 1.6; g.setLineDash([9, 5]);
    for (const y of [50, 54]) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  });
  map.wrapS = THREE.RepeatWrapping;
  return map;
}

/** Net whose tape follows netTopY, hung on two weighted posts that stand outside the court. */
export function buildNet(): THREE.Group {
  const g = new THREE.Group();
  const hw = COURT.postX, segs = 48;

  // A strip whose top edge follows netTopY, `out` in front of the net's plane at the bottom.
  const strip = (height: number, topOffset: number, out = 0): THREE.PlaneGeometry => {
    const geo = new THREE.PlaneGeometry(hw * 2, height, segs, 1);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const top = netTopY(pos.getX(i)) - topOffset, upper = pos.getY(i) > 0;
      pos.setY(i, upper ? top : top - height);
      pos.setZ(i, upper ? out * .55 : out);
    }
    geo.computeVertexNormals();
    return geo;
  };

  const tex = netTexture();
  tex.repeat.set(hw * 2 / MESH / 16, (NET_DEPTH - COURT.tapeHeight) / MESH / 4);
  const fabric = new THREE.Mesh(strip(NET_DEPTH - COURT.tapeHeight, COURT.tapeHeight),
    new THREE.MeshBasicMaterial({ color: 0x142030, alphaMap: tex, transparent: true, depthWrite: false, opacity: .8, side: THREE.DoubleSide, forceSinglePass: true }));
  g.add(fabric);

  const band = tapeTexture();
  band.repeat.x = hw * 2 / .3;
  // Partly lit by itself: the tape has to stay the brightest line in the picture on every court.
  const cloth = new THREE.MeshStandardMaterial({ map: band, emissiveMap: band, emissive: 0xffffff, emissiveIntensity: .5, roughness: .9, side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    const tape = new THREE.Mesh(strip(COURT.tapeHeight, 0, side * .006), cloth);
    tape.castShadow = side > 0;
    g.add(tape);
  }

  const rig = new Solids(), blue = 0x1a4fb4, dark = 0x1a2029;
  const line = (drop: number, r: number, colour: number) => rig.bar('cloth', colour, [-1, -.5, 0, .5, 1].map(t => [t * hw, netTopY(t * hw) - drop, 0] as [number, number, number]), r, 6);
  line(.002, .006, 0xf3f5f8); line(NET_DEPTH, .004, 0x20283a);
  for (const s of [-1, 1]) {
    const x = s * (hw + .02), at = (dx: number) => x + s * dx;
    // Post: a steel tube with its collar, cap and the pulley the cord runs over.
    rig.turned('paint', blue, [[.024, .1], [.024, 1.5], [.021, 1.51], [.021, 1.55]], [x, 0, 0], 20);
    rig.turned('paint', dark, [[.034, .1], [.034, .2], [.029, .22]], [x, 0, 0], 20);
    rig.turned('steel', 0xc9cfd6, [[.0, 1.562], [.02, 1.56], [.026, 1.552], [.026, 1.535], [.022, 1.53]].reverse().map(p => p as [number, number]), [x, 0, 0], 20);
    // Side cords tied to the post, and the winch on its outer side.
    for (const y of [1.47, 1.14, .82]) rig.bar('cloth', 0xe8ebf0, [[s * hw, y, 0], [x, y + .012, .027], [at(.03), y, 0], [x, y - .012, -.027], [s * hw, y, 0]], .003, 5);
    rig.box('steel', 0x9aa2ac, .055, .1, .06, [at(.045), .92, 0]);
    rig.turned('steel', 0xc9cfd6, [[.02, -.045], [.02, .045]], [at(.05), .92, 0, Math.PI / 2], 14);
    rig.bar('steel', 0xc9cfd6, [[at(.05), .92, .045], [at(.05), .92, .06], [at(.05), .84, .062]], .006, 8); rig.turned('rubber', dark, [[.011, 0], [.011, .045]], [at(.05), .815, .062], 10);
    rig.bar('steel', 0xaeb5be, [[x, 1.54, 0], [at(.05), 1.2, 0], [at(.05), .93, 0]], .003, 5);
    // Weighted foot on wheels, clear of the court.
    rig.box('paint', blue, .52, .1, .44, [at(.2), .095, 0], .03);
    rig.box('paint', 0x2a62cc, .34, .1, .34, [at(.25), .19, 0], .035);
    rig.box('rubber', dark, .5, .03, .42, [at(.2), .037, 0], .008);
    rig.bar('paint', blue, [[x, .5, 0], [at(.16), .2, 0]], .013);
    rig.bar('steel', 0xb8bfc8, [[at(.36), .22, -.1], [at(.4), .3, -.1], [at(.4), .3, .1], [at(.36), .22, .1]], .01);
    for (const z of [-.25, .25]) {
      rig.turned('rubber', 0x23272e, [[.0, -.018], [.05, -.018], [.056, -.01], [.056, .01], [.05, .018], [.0, .018]], [at(.36), .057, z, Math.PI / 2], 20);
      rig.turned('steel', 0xb8bfc8, [[.0, -.021], [.018, -.021], [.018, .021], [.0, .021]], [at(.36), .057, z, Math.PI / 2], 12);
    }
  }
  g.add(rig.build());
  return g;
}
