import { character } from '../../../../scripts/characters/human/build.mjs';
for (const id of ['kai','mai','so9']) { const s = character(id), p=s.getObjectByName('RosterSkin').geometry.attributes.position, b={};
 for (const nm of ['Brows','RosterFace','Lashes']) { const m=s.getObjectByName(nm); m.geometry.computeBoundingBox(); }
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i); const k=Math.round(y/.01)*.01; const r=b[k.toFixed(2)]??={n:0,x:0,zx:0,z0:9,z1:-9}; r.n++; if(x>r.x){r.x=x;r.zx=z} r.z0=Math.min(r.z0,z); r.z1=Math.max(r.z1,z);}
 console.log(id, s.userData.human.band); for(const k of Object.keys(b).sort().reverse()){const r=b[k]; console.log(k,r.n,'x',r.x.toFixed(4),'at z',r.zx.toFixed(4),'z',r.z0.toFixed(4),r.z1.toFixed(4));}}
