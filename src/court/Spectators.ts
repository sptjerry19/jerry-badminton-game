import * as T from 'three';
import { mulberry32 } from '../core/rng';

/** Seat the crowd in `rows` tiers. All the figures share a small set of instance buffers. */
export function buildSpectators(rows = 3, officials = true): T.Group {
  const root = new T.Group();
  root.name = 'Spectators';
  const random = mulberry32(8252);
  const pick = (colors: number[]) => colors[Math.floor(random()*colors.length)];
  const skinTones = [0xffbd90, 0xf2a676, 0xdd8656, 0xffc99b, 0xf6af7d];
  const shirts = [0xf8f7f2, 0x285ce6, 0x143377, 0xff7740, 0xffba16, 0x77cfff, 0xfff6e6];
  const dark = 0x21182a, navy = 0x152954, white = 0xfffafa;
  const parts = {
    ball: new T.SphereGeometry(1, 10, 7),
    small: new T.SphereGeometry(1, 6, 4),
    stick: new T.CylinderGeometry(1, 1, 1, 6, 1),
    cap: new T.SphereGeometry(1, 10, 4, 0, Math.PI*2, 0, Math.PI*.49),
  };
  type Shape = keyof typeof parts;
  const groups = new Map<Shape, { matrix:T.Matrix4; color:number }[]>();
  const local = new T.Object3D(), seat = new T.Object3D();
  function piece(kind:Shape, color:number, x:number,y:number,z:number, w:number,h:number,d:number, tilt=0) {
    local.position.set(x,y,z);
    local.rotation.set(0,0,tilt);
    local.scale.set(w,h,d);
    local.updateMatrix();
    if (!groups.has(kind)) groups.set(kind,[]);
    groups.get(kind)!.push({matrix:seat.matrix.clone().multiply(local.matrix),color});
  }
  function spectator(x:number,y:number,z:number,yaw:number,official=false) {
    seat.position.set(x,y,z);
    seat.rotation.y=yaw;
    seat.scale.setScalar(official ? 1.2 : .86+random()*.2);
    seat.updateMatrix();
    const skin = pick(skinTones);
    const shirt = official ? navy : pick(shirts);
    const hair = pick([0x3b2531,0x221d2c,0x241823,0x683525,0x2a2032]);
    const cap = official || random()<.38;
    const capColor = official ? navy : pick([0xffffff,0x2040a9,0xff7619,0x153476]);
    piece('ball',shirt,0,.218,0,.185,.253,.14);
    piece('small',white,0,.265,.134,.038,.03,.012);
    piece('ball',skin,0,.609,.025,.225,.225,.208);
    piece('ball',hair,0,.655,-.048,.243,.235,.196);
    piece('cap',hair,0,.665,.03,.244,.232,.22);
    piece('small',hair,-.105,.703,.182,.103,.088,.049,.62);
    if(cap){
      piece('cap',capColor,0,.704,.014,.255,.246,.251);
      piece('small',capColor,0,.702,.226,.236,.031,.145);
      piece('small',white,0,.804,.239,.044,.044,.016);
    }
    piece('small',0x781f36,0,.509,.205,.047,official?.009:.035,.015);
    for(const s of [-1,1]){
      piece('small',skin,.213*s,.574,.029,.046,.063,.055);
      piece('small',dark,.087*s,.601,.221,.032,.050,.022);
      piece('small',white,.087*s-.008,.617,.241,.012,.014,.007);
      piece('small',0xf78171,.138*s,.549,.178,.03,.015,.02);
      piece('small',navy,.09*s,.05,.104,.086,.092,.19);
      piece('stick',skin,.101*s,-.066,.24,.051,.195,.052);
      piece('small',white,.102*s,-.17,.281,.071,.069,.121);
      const cheering = !official && random()<.56;
      piece('small',shirt,.182*s,.291,.044,.071,.135,.078,s*(cheering?-.88:.48));
      piece('small',skin,.225*s,cheering?.399:.184,.123,.059,.076,.065);
      if (cheering) {
        piece('stick',random()<.7?0xff740d:0xffba31,.292*s,.55,.129,.04,.41,.04,-s*.38);
        piece('stick',white,.34*s,.67,.129,.041,.023,.041,-s*.38);
      }
    }
  }
  for (const s of [-1,1]) for(let row=0;row<rows;row++) {
    for(let i=0;i<23;i++) {
      if ((i===6||i===16) || random()<.05) continue;
      const z=-8.03+i*.72+row*.09+random()*.07;
      spectator(s*(5.31+row*.9),.46+row*.46,z, -s*Math.PI/2-s*Math.atan(z/12)+random()*.22-.11);
    }
  }
  if (officials) spectator(-3.98,1.67,0,1.28,true);
  if (officials) for(let i=-3;i<=3;i++) spectator(i*.94,.54,-10.76,0,true);
  const material = new T.MeshLambertMaterial();
  for(const [key,items] of groups) {
    const mesh=new T.InstancedMesh(parts[key],material,items.length);
    const col=new T.Color();
    items.forEach(({matrix,color},i)=>{
      mesh.setMatrixAt(i,matrix);
      mesh.setColorAt(i,col.setHex(color));
    });
    mesh.receiveShadow=true;
    root.add(mesh);
  }
  return root;
}
