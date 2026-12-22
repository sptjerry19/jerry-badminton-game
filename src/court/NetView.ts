import * as THREE from 'three';
import { COURT, netTopY } from './CourtGeometry';
import { netTexture } from './CourtTextures';

import { Fixtures } from './Structures';

const NET_DEPTH = 0.76; // mesh height below the tape

/** Net with tape that follows netTopY, mesh fabric and two posts. */
export function buildNet(): THREE.Group {
  const g = new THREE.Group();
  const hw = COURT.postX, segs = 48;
  const white = new THREE.MeshBasicMaterial({ color: 0xf4f7ff, side: THREE.DoubleSide });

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
    new THREE.MeshBasicMaterial({ color: 0x142544, alphaMap: tex, transparent: true, depthWrite: false, opacity: .76, side: THREE.DoubleSide }));
  g.add(fabric);

  const tape = new THREE.Mesh(strip(COURT.tapeHeight, 0), white);
  tape.castShadow = true;
  g.add(tape);

  const post = new Fixtures();
  for (const s of [-1, 1]) {
    const x=s*hw;
    const blue=0x1649c3;
    post.box(blue,x,.8,0,.065,1.59,.065);
    post.box(0x85abfc,x,1.575,0,.072,.035,.072);
    post.box(0x0f2869,x,.63,0,.076,.044,.076);
    post.box(blue,x+s*.18,.085,0,.44,.15,.53);
    post.box(0x335cdc,x+s*.26,.19,0,.27,.12,.43);
    post.box(0x102a75,x,.16,0,.098,.28,.098);
    for(const d of [-1,1]){
      const z=d*.235;
      post.pole(0x152346,new THREE.Vector3(x+s*.22,.067,z),new THREE.Vector3(x+s*.38,.067,z),.067);
      post.pole(blue,new THREE.Vector3(x,.38,0),new THREE.Vector3(x,.105,z),.025);
      post.box(0xff9726,x+s*.19,.095,z,.074,.041,.08);
    }
  }
  post.box(0x18334c,0,netTopY(0)-NET_DEPTH,0,hw*2,.014,.012);
  post.addTo(g);
  return g;
}
