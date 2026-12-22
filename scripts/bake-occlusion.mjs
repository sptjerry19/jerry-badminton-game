import { Vector3 } from 'three';

// Bake contact shading into vertex colours. Project each rigid part from evenly
// spaced directions, then measure how often a nearby surface hides each vertex.
// Baking parts separately keeps moving arms from leaving shadows on the jacket.
export function bakeOcclusion(geometries) {
  const size = 512, samples = 64;
  const depth = new Float32Array(size * size);
  const vertices = [], normals = [], indices = [];
  for (const g of geometries) {
    const offset = vertices.length;
    for (const i of g.index.array) indices.push(i + offset);
    for (let i=0; i<g.attributes.position.count; i++) {
      vertices.push(new Vector3().fromBufferAttribute(g.attributes.position, i));
      normals.push(new Vector3().fromBufferAttribute(g.attributes.normal, i));
    }
  }
  const buffer = () => new Float32Array(vertices.length);
  const x = buffer(), y = buffer(), z = buffer(), occlusion = buffer();
  for (let k=0; k<samples; k++) {
    depth.fill(-Infinity);
    const h = 2*(k+.5)/samples - 1, a = k*Math.PI*(3-Math.sqrt(5));
    const r = Math.sqrt(1-h*h);
    const front = new Vector3(Math.sin(a)*r, h, Math.cos(a)*r);
    const right = new Vector3(Math.cos(a), 0, -Math.sin(a));
    const up = new Vector3().crossVectors(front, right);
    let minX=Infinity, minY=Infinity, maxX=-Infinity, maxY=-Infinity;
    for (let i=0; i<vertices.length; i++) {
      x[i]=vertices[i].dot(right);
      y[i]=vertices[i].dot(up);
      z[i]=vertices[i].dot(front);
      minX=Math.min(minX,x[i]); maxX=Math.max(maxX,x[i]);
      minY=Math.min(minY,y[i]); maxY=Math.max(maxY,y[i]);
    }
    const scale=(size-3)/Math.max(maxX-minX,maxY-minY);
    for (let i=0; i<vertices.length; i++) {
      x[i]=1+(x[i]-minX)*scale;
      y[i]=1+(y[i]-minY)*scale;
    }
    for (let j=0; j<indices.length; j+=3) {
      const a=indices[j], b=indices[j+1], c=indices[j+2];
      const ux=x[b]-x[a], uy=y[b]-y[a], vx=x[c]-x[a], vy=y[c]-y[a];
      const det=ux*vy-uy*vx;
      if (det<=0) continue;
      const x0=Math.ceil(Math.min(x[a],x[b],x[c])), x1=Math.max(x[a],x[b],x[c]);
      const y0=Math.ceil(Math.min(y[a],y[b],y[c])), y1=Math.max(y[a],y[b],y[c]);
      for (let row=y0; row<=y1; row++) {
        for (let col=x0; col<=x1; col++) {
          const u=((col-x[a])*vy-(row-y[a])*vx)/det;
          const v=((row-y[a])*ux-(col-x[a])*uy)/det;
          if (u<0 || v<0 || u+v>1) continue;
          const d=z[a]+u*(z[b]-z[a])+v*(z[c]-z[a]);
          const index=row*size+col;
          if (d>depth[index]) depth[index]=d;
        }
      }
    }
    for (let i=0; i<vertices.length; i++) {
      const cosine=normals[i].dot(front);
      if (cosine<=0) continue;
      const d=depth[Math.round(y[i])*size+Math.round(x[i])]-z[i];
      if (d>2) occlusion[i]+=cosine*Math.max(0,1-d/105);
    }
  }
  let offset=0;
  for (const g of geometries) {
    const color=g.attributes.color;
    for (let i=0; i<color.count; i++) {
      const light=1-(g.userData.aoStrength ?? 1)*Math.min(.52,occlusion[offset++]*3.2/samples);
      color.setXYZ(i, color.getX(i)*light, color.getY(i)*light, color.getZ(i)*light);
    }
  }
}
