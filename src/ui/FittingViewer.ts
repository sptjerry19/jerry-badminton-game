import * as THREE from 'three';
import {loadCharacter} from '../player/CharacterLoader';
import {ATHLETE_RIG_DEF,type ChibiRig} from '../player/ChibiRig';
import {createPose} from '../player/Pose';

/** One slow breath every 3.3 seconds. */
const BREATH_RATE=Math.PI*2/3300;
import {WardrobeLook} from '../wardrobe/WardrobeLook';
import type {Outfit} from '../wardrobe/WardrobeCatalog';

export class FittingViewer{
 private readonly scene=new THREE.Scene();
 private readonly camera=new THREE.PerspectiveCamera(33,1,.05,30);
 private readonly parent=new THREE.Group();
 private readonly renderer:THREE.WebGLRenderer;
 private readonly resize:ResizeObserver;
 private disposed=false;
 private look:WardrobeLook|null=null;
 private rig:ChibiRig|null=null;
 private readonly pose=createPose();
 private frame=0;
 private readonly size=new THREE.Vector2();
 private readonly still=matchMedia('(prefers-reduced-motion: reduce)');
 private hold:number|undefined;
 private request=0;
 private lastX=0;
 constructor(readonly canvas:HTMLCanvasElement,private readonly rotate:HTMLInputElement){
  this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
  this.renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio,2));
  this.renderer.outputColorSpace=THREE.SRGBColorSpace;
  this.renderer.setClearColor(0,0);
  this.scene.add(new THREE.HemisphereLight(0xf5f2ee,0x7896bd,2.15),this.parent);
  const key=new THREE.DirectionalLight(0xffe1b7,2.5);key.position.set(3,4,4);this.scene.add(key);
  const fill=new THREE.DirectionalLight(0xb8dfff,1.15);fill.position.set(-2,2,-3);this.scene.add(fill);
  this.camera.position.set(0,1.05,-2.64);this.camera.lookAt(0,.7,0);
  rotate.addEventListener('input',()=>this.draw());
  canvas.addEventListener('pointerdown',e=>{this.hold=e.pointerId;this.lastX=e.clientX;canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{
   if(this.hold!==e.pointerId)return;
   const angle=Number(rotate.value)+(e.clientX-this.lastX)*1.1;
   rotate.value=String(((angle+180)%360+360)%360-180);this.lastX=e.clientX;this.draw();
  });
  canvas.addEventListener('lostpointercapture',()=>{this.hold=undefined;});
  // Hiding the canvas reports size 0 and ends the idle loop; showing it again restarts it.
  this.resize=new ResizeObserver(()=>{cancelAnimationFrame(this.frame);this.breathe();});this.resize.observe(canvas);
 }
 async load(template:THREE.Group,canonical=true):Promise<void>{
  const request=++this.request;
  const {root,rig}=await loadCharacter(template,ATHLETE_RIG_DEF);
  if(this.disposed||this.request!==request){this.disposeMaterials(root);return;}
  this.look?.dispose();this.look=null;this.disposeMaterials(this.parent);this.parent.clear();
  const {pose}=this;
  pose.rot.legR.z=.16;pose.rot.legL.z=-.16;
  pose.rot.armL.z=-.36;pose.rot.elbowL.x=.4;
  pose.rot.armR.z=.25;pose.rot.elbowR.x=.33;
  pose.rot.torso.y=.14;pose.rot.head.y=-.14;
  rig.apply(pose);this.rig=rig;
  if(!canonical){this.parent.add(root);this.draw();return;}
  const look=new WardrobeLook(root);
  if(!look.ready){look.dispose();this.disposeMaterials(root);throw new Error('Missing canonical wardrobe render parts');}
  this.look=look;this.parent.add(root);this.draw();
 }
 fit(outfit:Outfit):void{this.look?.apply(outfit);this.draw();}
 dispose():void{
  if(this.disposed)return;this.disposed=true;this.resize.disconnect();cancelAnimationFrame(this.frame);
  this.look?.dispose();this.disposeMaterials(this.scene);this.renderer.dispose();
 }
 private disposeMaterials(root:THREE.Object3D):void{
  const materials=new Set<THREE.Material>();
  root.traverse(node=>{if(node instanceof THREE.Mesh){if(Array.isArray(node.material))node.material.forEach(m=>materials.add(m));else materials.add(node.material);}});
  for(const material of materials)material.dispose();
 }
 /** Idle motion: the upper body breathes while the feet stay planted. */
 private readonly breathe=(now=performance.now()):void=>{
  if(this.disposed||!this.canvas.clientWidth)return;
  if(this.rig&&!this.still.matches){
   const breath=Math.sin(now*BREATH_RATE),{rot}=this.pose;
   rot.torso.x=.03*breath;rot.head.x=-.02*breath;rot.armL.z=-.36-.04*breath;rot.armR.z=.25+.04*breath;
   this.rig.apply(this.pose);
  }
  this.draw();
  this.frame=requestAnimationFrame(this.breathe);
 };
 private draw():void{
  if(this.disposed)return;
  const w=this.canvas.clientWidth,h=this.canvas.clientHeight;if(w<=0||h<=0)return;
  const size=this.renderer.getSize(this.size);
  if(size.x!==w||size.y!==h){this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();}
  this.parent.rotation.y=Number(this.rotate.value)*Math.PI/180;
  this.renderer.render(this.scene,this.camera);
 }
}

