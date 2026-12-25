import * as THREE from 'three';
import {loadCharacter} from '../player/CharacterLoader';
import {ATHLETE_RIG_DEF} from '../player/ChibiRig';
import {blendPose,createPose} from '../player/Pose';
import {locomotionPose} from '../player/poses/Locomotion';
import {swingPose} from '../player/poses/Swings';
import {CourtScene,type CourtVisualId} from '../court/CourtRegistry';
import {config} from '../game/GameConfig';
import type {ShotType} from '../game/types';
import {WardrobeLook} from '../wardrobe/WardrobeLook';
import {effectSlots,wardrobeItem,type Outfit} from '../wardrobe/WardrobeCatalog';
import {Particles} from '../fx/Particles';
import {ShuttleTrail} from '../fx/ShuttleTrail';

type Effect=(typeof effectSlots)[number];
/** Seconds of one showing of an effect. */
const SHOWING=1.8;
/** Where effects are shown around the figure: smashes at the racket held up, celebrations above the head. */
const AT={smash:new THREE.Vector3(.33,1.02,-.3),celebration:new THREE.Vector3(0,1.12,-.1)};
export class FittingViewer{
 private readonly fxStage=new THREE.Group();
 private readonly fxShuttle=new THREE.Mesh(new THREE.SphereGeometry(.026,12,8),new THREE.MeshBasicMaterial({color:0xffffff}));
 private readonly trail=new ShuttleTrail(this.fxStage);
 private readonly particles=new Particles(this.fxStage);
 private fx:{kind:Effect;colors:readonly number[];time:number}|null=null;
 private fxShown='';
 private readonly scene=new THREE.Scene();
 private readonly camera=new THREE.PerspectiveCamera(33,1,.05,30);
 private readonly parent=new THREE.Group();
 private readonly renderer:THREE.WebGLRenderer;
 private readonly resize:ResizeObserver;
 private disposed=false;
 private look:WardrobeLook|null=null;
 private hold:number|undefined;
 private request=0;
 private lastX=0;
 private readonly still=matchMedia('(prefers-reduced-motion: reduce)');
 private frame=0;
 private lastFrame=0;
 private drawWidth=0;
 private drawHeight=0;
 private animatedRig?:Awaited<ReturnType<typeof loadCharacter>>['rig'];
 private readonly idlePose=createPose();
 private readonly showcasePose=createPose();
 private readonly strokePose=createPose();
 private readonly neutralReach=new THREE.Vector3();
 private animationStart=0;
 private court?:CourtScene;
 private keys=new Set<string>();
 private readonly velocity=new THREE.Vector3();
 private jumpTime=-1;
 private activeShot?:{family:'side'|'under'|'overhead';shot:ShotType;time:number};
 private lastControl=0;
 private readonly keyDown=(e:KeyboardEvent)=>{
  if(!this.court||!this.canvas.clientWidth||!this.canvas.clientHeight||this.canvas.closest('.jb-home')?.querySelector('dialog[open]'))return;
  const target=e.target as HTMLElement|null;
  if(target&&target!==this.canvas&&target!==document.body&&target!==document.documentElement)return;
  const k=e.code;
  if(!['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','Space','KeyE','KeyQ','KeyF','KeyR','ShiftLeft','ShiftRight'].includes(k))return;
  e.preventDefault();this.keys.add(k);this.lastControl=performance.now();
  if(!e.repeat){
   if(k==='Space')this.jump();
   if(k==='KeyE')this.action('halfSmash');
   if(k==='KeyQ')this.action('drive');
   if(k==='KeyF')this.action('lift');
   if(k==='KeyR')this.action('clear');
  }
 };
 private readonly keyUp=(e:KeyboardEvent)=>{this.keys.delete(e.code);};
 private readonly clearKeys=()=>{this.keys.clear();};
 setCourt(id:CourtVisualId):void{
  if(this.disposed)return;
  if(this.court){this.court.switchTo(id);this.draw();return;}
  // CourtScene owns all the existing visual assets; no second match simulation.
  this.court=new CourtScene(this.scene,id);
  this.camera.fov=43;this.camera.far=120;this.camera.updateProjectionMatrix();
  this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  this.parent.position.set(0,0,-3.75);
  this.canvas.tabIndex=0;this.canvas.setAttribute('aria-label','3D court preview: WASD, Space, E, Q, F, R');
  window.addEventListener('keydown',this.keyDown);window.addEventListener('keyup',this.keyUp);window.addEventListener('blur',this.clearKeys);
  this.canvas.addEventListener('blur',this.clearKeys);
  this.draw();
 }
 jump():void{if(this.court&&this.jumpTime<0){this.jumpTime=0;this.lastControl=performance.now();}}
 action(shot:ShotType):void{
  if(!this.court)return;
  const selected=shot==='halfSmash'&&this.jumpTime>=0?'jumpSmash':shot;
  this.activeShot={family:selected==='drive'?'side':selected==='lift'?'under':'overhead',shot:selected,time:0};
  this.lastControl=performance.now();
 }
 constructor(readonly canvas:HTMLCanvasElement,private readonly rotate:HTMLInputElement,private readonly animated=false){
  this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
  this.renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio,2));
  this.renderer.outputColorSpace=THREE.SRGBColorSpace;
  this.renderer.setClearColor(0,0);
  this.scene.add(new THREE.HemisphereLight(0xf5f2ee,0x7896bd,2.15),this.parent,this.fxStage);this.fxShuttle.visible=false;this.fxStage.add(this.fxShuttle);
  const key=new THREE.DirectionalLight(0xffe1b7,2.5);key.position.set(3,4,4);this.scene.add(key);
  const fill=new THREE.DirectionalLight(0xb8dfff,1.15);fill.position.set(-2,2,-3);this.scene.add(fill);
  this.camera.position.set(0,1.05,animated?-2.98:-2.64);this.camera.lookAt(0,animated?.75:.7,0);
  rotate.addEventListener('input',()=>this.draw());
  canvas.addEventListener('pointerdown',e=>{this.hold=e.pointerId;this.lastX=e.clientX;if(this.court)canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{
   if(this.hold!==e.pointerId)return;
   const angle=Number(rotate.value)+(e.clientX-this.lastX)*1.1;
   rotate.value=String(((angle+180)%360+360)%360-180);this.lastX=e.clientX;this.draw();
  });
  canvas.addEventListener('lostpointercapture',()=>{this.hold=undefined;});
  this.resize=new ResizeObserver(()=>{this.draw();this.animate();});this.resize.observe(canvas);
 }
 async load(template:THREE.Group,hand:1|-1=1):Promise<void>{
  const request=++this.request;
  const {root,rig}=await loadCharacter(template,ATHLETE_RIG_DEF,undefined,hand);
  if(this.disposed||this.request!==request){this.disposeMaterials(root);return;}
  this.animatedRig=undefined;this.look?.dispose();this.look=null;this.disposeMaterials(this.parent);this.parent.clear();
  const pose=this.showcasePose;
  pose.rot.legR.z=.16;pose.rot.legL.z=-.16;
  pose.rot.armL.z=-.36;pose.rot.elbowL.x=.4;
  pose.rot.armR.z=.25;pose.rot.elbowR.x=.33;
  pose.rot.torso.y=.14;pose.rot.head.y=-.14;
  rig.apply(pose);this.animatedRig=rig;this.animationStart=performance.now();
  const look=new WardrobeLook(root);
  if(!look.ready){look.dispose();this.disposeMaterials(root);throw new Error('Missing canonical wardrobe render parts');}
  this.look=look;this.parent.add(root);this.draw();this.animate();
 }
 /** Dress the figure and show one of its effects again and again. The lobby has no shuttle, so a trail passes there once. */
 fit(outfit:Outfit,effect:Effect|undefined=this.court?'trail':undefined):void{
  this.look?.apply(outfit);
  const item=effect&&wardrobeItem(effect,outfit[effect]),shown=item?.colors?item.id:'';
  if(shown!==this.fxShown&&this.look){
   this.fxShown=shown;this.trail.clear();this.particles.update(SHOWING);
   this.fx=item?.colors?{kind:item.slot as Effect,colors:item.colors,time:0}:null;
   this.fxShuttle.visible=this.fx?.kind==='trail';
   // With less motion wanted, one still moment of it.
   if(this.still.matches){if(this.court)this.endFx();else for(let i=0;i<24;i++)this.showFx(1/60);}
  }
  this.draw();this.animate();
 }
 private endFx():void{this.fx=null;this.fxShuttle.visible=false;this.trail.clear();}
 private showFx(dt:number):void{
  const {fx}=this;
  if(fx){
   const before=fx.time;fx.time+=dt;
   if(fx.time>=SHOWING&&this.court)this.endFx();
   else if(fx.kind==='trail'){
    if(fx.time>=SHOWING){fx.time-=SHOWING;this.trail.clear();}
    if(before===0||fx.time<before)this.trail.tint(fx.colors[0]!,fx.colors[1]);
    const way=fx.time/SHOWING;
    this.fxShuttle.position.set(.75-1.5*way,.42+.36*Math.sin(Math.PI*way),-.42);
    this.trail.update(this.fxShuttle.position,true);
   }else{
    if(fx.time>=SHOWING)fx.time-=SHOWING;
    if(before===0||fx.time<before)this.particles.itemBurst(AT[fx.kind],fx.kind,fx.colors,.45);
   }
  }
  this.particles.update(dt);
 }
 /** A separate presentation pose, never mutating match animation or physics. */
 private animate():void{
  if(this.disposed||this.frame||!this.animatedRig)return;
  const tick=(ms:number)=>{
   this.frame=0;
   if(this.disposed||!this.animatedRig||!this.canvas.clientWidth||!this.canvas.clientHeight){this.clearKeys();return;}
   if(!this.animated||this.still.matches){
    if(this.still.matches)return;
    this.showFx(Math.min(.05,Math.max(0,(ms-this.lastFrame)*.001)));this.lastFrame=ms;
    const breath=Math.sin(ms*Math.PI*2/3300),{rot}=this.showcasePose;
    rot.torso.x=.03*breath;rot.head.x=-.02*breath;rot.armL.z=-.36-.04*breath;rot.armR.z=.25+.04*breath;
    this.animatedRig.apply(this.showcasePose);this.draw();
    this.frame=requestAnimationFrame(tick);return;
   }
   if(ms-this.lastFrame>=1000/30){
    const dt=Math.min(.05,Math.max(0,(ms-this.lastFrame)*.001));this.lastFrame=ms;
    const t=Math.max(0,(ms-this.animationStart)*.001),cycle=t%12;
    const pose=this.showcasePose;
    // The ready posture uses the real game's planted feet and articulated elbows.
    locomotionPose({localVel:this.neutralReach,speed:0,grounded:true,vy:0,landingT:1,time:t,lunge:'none'},this.idlePose);
    this.idlePose.rot.head.y=.10*Math.sin(t*.9);
    this.idlePose.rot.torso.y=.05*Math.sin(t*1.3);
    // Hold the forearm forward and the racket across the fist in a relaxed ready stance.
    this.idlePose.rot.armR.set(.56+.035*Math.sin(t*2.1),-.06,.45);
    this.idlePose.rot.elbowR.x=.88+.045*Math.sin(t*1.5);
    this.idlePose.rot.wrist.set(-1.30,0,-.35);
    const stroke=(start:number,length:number,family:'side'|'under'|'overhead',shot:'drive'|'lift'|'clear')=>{
     const elapsed=cycle-start;
     if(elapsed<0||elapsed>length)return false;
     const phase=Math.max(0,Math.min(1,(elapsed-.34)/(length-.68)));
     swingPose(family,'fore',phase,.35,this.neutralReach,this.strokePose,0,shot);
     const x=Math.min(1,Math.max(0,Math.min(elapsed,length-elapsed)/.34));
     blendPose(this.idlePose,this.strokePose,x*x*(3-2*x),pose);return true;
    };
    if(!stroke(1.5,2.0,'side','drive')&&!stroke(5.0,2.1,'under','lift')&&!stroke(8.5,2.1,'overhead','clear'))blendPose(this.idlePose,this.idlePose,0,pose);
    // Move and animate the same real character, but never advance a match.
    if(this.court){
     const down=(...codes:string[])=>codes.some(code=>this.keys.has(code));
     const vx=Number(down('KeyA','ArrowLeft'))-Number(down('KeyD','ArrowRight'));
     const vz=Number(down('KeyW','ArrowUp'))-Number(down('KeyS','ArrowDown'));
     this.velocity.set(vx,0,vz);
     const moving=this.velocity.lengthSq()>0;
     if(moving){
      this.lastControl=ms;
      this.velocity.normalize().multiplyScalar(down('ShiftLeft','ShiftRight')?config.movement.sprintSpeed:config.movement.walkSpeed);
      this.parent.position.x=THREE.MathUtils.clamp(this.parent.position.x+this.velocity.x*dt,-1.25,1.25);
      this.parent.position.z=THREE.MathUtils.clamp(this.parent.position.z+this.velocity.z*dt,-5.3,-2.2);
     }
     let vy=0;
     if(this.jumpTime>=0){
      this.jumpTime+=dt;const startV=Math.sqrt(2*config.jump.gravity*config.jump.height);
      vy=startV-config.jump.gravity*this.jumpTime;
      this.parent.position.y=Math.max(0,startV*this.jumpTime-.5*config.jump.gravity*this.jumpTime*this.jumpTime);
      if(this.parent.position.y<=0&&vy<0){this.jumpTime=-1;this.parent.position.y=0;}
     }
     const controlled=moving||this.jumpTime>=0||this.activeShot||ms-this.lastControl<4000;
     if(controlled){
      const local=this.velocity.clone().applyAxisAngle(new THREE.Vector3(0,1,0),-this.parent.rotation.y);
      locomotionPose({localVel:local,speed:this.velocity.length(),grounded:this.jumpTime<0,vy,landingT:1,time:t,lunge:'none'},pose);
      if(!moving&&this.jumpTime<0)blendPose(this.idlePose,this.idlePose,0,pose);
      if(this.activeShot){
       const a=this.activeShot;a.time+=dt;
       const length=.72,fade=.15;
       swingPose(a.family,'fore',THREE.MathUtils.clamp((a.time-fade)/(length-2*fade),0,1),.9,this.neutralReach,this.strokePose,0,a.shot);
       const x=THREE.MathUtils.clamp(Math.min(a.time,length-a.time)/fade,0,1);
       blendPose(pose,this.strokePose,x*x*(3-2*x),pose);
       if(a.time>=length)this.activeShot=undefined;
      }
     }
    }
    this.fxStage.position.copy(this.parent.position);this.showFx(dt);
    // Blend into the native swing pose, including its authored wrist motion.
    this.animatedRig.apply(pose);this.draw();
   }
   this.frame=requestAnimationFrame(tick);
  };
  this.frame=requestAnimationFrame(tick);
 }
 dispose():void{
  if(this.disposed)return;this.disposed=true;cancelAnimationFrame(this.frame);this.frame=0;this.animatedRig=undefined;this.resize.disconnect();
  window.removeEventListener('keydown',this.keyDown);window.removeEventListener('keyup',this.keyUp);window.removeEventListener('blur',this.clearKeys);this.canvas.removeEventListener('blur',this.clearKeys);this.court?.dispose();this.look?.dispose();this.trail.dispose();this.particles.dispose();this.fxShuttle.geometry.dispose();this.disposeMaterials(this.scene);this.renderer.dispose();
 }
 private disposeMaterials(root:THREE.Object3D):void{
  const materials=new Set<THREE.Material>();
  root.traverse(node=>{if(node instanceof THREE.Mesh){if(Array.isArray(node.material))node.material.forEach(m=>materials.add(m));else materials.add(node.material);}});
  for(const material of materials)material.dispose();
 }
 private draw():void{
  if(this.disposed)return;
  const w=this.canvas.clientWidth,h=this.canvas.clientHeight;if(w<=0||h<=0)return;
  if(w!==this.drawWidth||h!==this.drawHeight){this.drawWidth=w;this.drawHeight=h;this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();}
  this.parent.rotation.y=Number(this.rotate.value)*Math.PI/180;
  if(this.court){
   const {x,y,z}=this.parent.position;
   this.camera.position.set(x*.6,2.4+y*.25,z-4.2);
   // Upright phones centre the player below the menu; landscape leaves room beside it.
   const upright=h>w;this.camera.lookAt(x*.6-(upright?0:.37),(upright?1.2:1.12)+y*.35,z+.15);
  }
  this.renderer.render(this.scene,this.camera);
 }
}

