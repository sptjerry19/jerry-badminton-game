import * as THREE from 'three';
import { COURT, netTopY } from './CourtGeometry';
import { netTexture } from './CourtTextures';

const NET_DEPTH = 0.76; // mesh height below the tape

/** Net with tape that follows netTopY, mesh fabric and two posts. */
export function buildNet(): THREE.Group {
  const g = new THREE.Group();
  const hw = COURT.postX, segs = 48;
  const white = new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.6, side: THREE.DoubleSide });

  // Fabric and tape share a strip whose top edge follows netTopY.
  const strip = (height: number, topOffset: number): THREE.PlaneGeometry => {
    const geo = new THREE.PlaneGeometry(hw * 2, height, segs, 1);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const top = netTopY(x) - topOffset;
      pos.setY(i, pos.getY(i) > 0 ? top : top - height);
    }
    geo.computeVertexNormals();
    return geo;
  };

  const tex = netTexture();
  tex.repeat.set(hw * 2 / 0.05 / 32, (NET_DEPTH - COURT.tapeHeight) / 0.05 / 8); // 5 cm cells
  const fabric = new THREE.Mesh(strip(NET_DEPTH, COURT.tapeHeight),
    new THREE.MeshBasicMaterial({ color: 0x151515, alphaMap: tex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }));
  g.add(fabric);

  const tape = new THREE.Mesh(strip(COURT.tapeHeight, 0), white);
  tape.castShadow = true;
  g.add(tape);

  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.5, metalness: 0.4 });
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, COURT.netHeightPost + 0.05, 12), dark);
    post.position.set(s * COURT.postX, (COURT.netHeightPost + 0.05) / 2, 0);
    post.castShadow = true;
    g.add(post);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.06, 16), dark);
    base.position.set(s * COURT.postX, 0.03, 0);
    g.add(base);
  }
  return g;
}
