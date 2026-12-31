import * as THREE from 'three';

/**
 * Base paint of every area of the modelled outfit that an item can recolour. The models are painted with exactly
 * these by scripts/characters/human/looks.mjs; contact shading only darkens them, so an area is found by its hue.
 */
export const gearPaints={
 trim:0xf4f9ff,tick:0xf6f0ff,print:0xfffbf2,printEdge:0xff822d,
 shorts:0x22306b,side:0xff8a1e,sideEdge:0xecf4ff,
 upper:0xe9ecff,accent:0x1c55d8,heel:0xff7a1c,
 frame:0xf4611c,frameInsert:0x2b3550,
} as const;
export type GearArea=keyof typeof gearPaints;
/** New colours for some areas; null leaves an area out, so that another print can take its place. */
/** Base paints that differ on one model, null for an area its kit does not have; its file carries them as `gearPaints`. */
export type GearBase=Readonly<Partial<Record<GearArea,number|null>>>;
export type GearPaint=Readonly<Partial<Record<GearArea,number|null>>>;

const near=.035;
/**
 * Copy a vertex-coloured geometry with the listed areas in their new colours, keeping its baked shading.
 * `own` holds the base paints of a character whose kit is painted differently.
 */
export function repaint(source:THREE.BufferGeometry,paint:GearPaint,own:GearBase={}):THREE.BufferGeometry{
 const geometry=source.clone(),color=geometry.getAttribute('color');
 if(!color)return geometry;
 const areas=(Object.keys(paint) as GearArea[]).filter(area=>own[area]!==null).map(area=>{
  const from=new THREE.Color(own[area]??gearPaints[area]),to=paint[area],top=Math.max(from.r,from.g,from.b);
  return {hue:[from.r/top,from.g/top,from.b/top] as const,top,to:to==null?null:new THREE.Color(to)};
 });
 const rgb=new Float32Array(color.count*3),gone=new Set<number>();
 for(let i=0;i<color.count;i++){
  const rgbIn=[color.getX(i),color.getY(i),color.getZ(i)] as const,top=Math.max(...rgbIn);
  let best:typeof areas[number]|undefined,least=near;
  if(top>0)for(const area of areas){
   const off=Math.hypot(rgbIn[0]/top-area.hue[0],rgbIn[1]/top-area.hue[1],rgbIn[2]/top-area.hue[2]);
   if(off<least){least=off;best=area;}
  }
  const shade=best?top/best.top:1;
  if(best&&!best.to)gone.add(i);
  rgb.set(best?.to?[best.to.r*shade,best.to.g*shade,best.to.b*shade]:rgbIn,i*3);
 }
 geometry.setAttribute('color',new THREE.BufferAttribute(rgb,3));
 if(gone.size){
  const index=[...geometry.getIndex()!.array],kept:number[]=[];
  for(let i=0;i<index.length;i+=3)if(!gone.has(index[i]!))kept.push(index[i]!,index[i+1]!,index[i+2]!);
  geometry.setIndex(kept);
 }
 return geometry;
}
