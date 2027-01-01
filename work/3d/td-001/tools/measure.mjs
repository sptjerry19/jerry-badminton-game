import { character } from '../../../../scripts/characters/human/build.mjs';
for (const id of ['kai','mai','bona']) { const s = character(id); const out={};
 s.traverse(o=>{ if(!o.isMesh) return; o.geometry.computeBoundingBox(); const b=o.geometry.boundingBox; out[o.parent.name+'/'+o.name]=[o.geometry.index.count/3, ...[b.min,b.max].map(v=>v.toArray().map(x=>+x.toFixed(3)).join(' '))].join(' | ');});
 console.log(id, out); }
