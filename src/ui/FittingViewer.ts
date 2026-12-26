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
import type {Outfit} from '../wardrobe/WardrobeCatalog';
import {ShuttleTrail} from '../fx/ShuttleTrail';
import {ShuttleView} from '../shuttle/ShuttleView';
import {ShuttleController} from '../shuttle/ShuttleController';
import {GameEvents} from '../game/GameEvents';

/** The lobby has no rally, so a shuttle circles the player to show a worn trail: metres, seconds and turns. */
const trailShow={period:4,flight:1.7,turns:1.2,radius:.62,low:.4,high:1.7,samples:20,sampleSeconds:1/60} as const;

export class FittingViewer{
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
 private flight?:{trail:ShuttleTrail;shuttle:ShuttleController;view:ShuttleView;worn:boolean};
 private keys=new Set<string>();
 private readonly velocity=new THREE.Vector3();
 private jumpTime=-1;
 private activeShot?:{family:'side'|'under'|'overhead';shot:ShotType;time:number};
 private lastControl=0;
 private orbitAngle=Math.PI*1.10;
 private readonly foliageClip=new THREE.Plane();
 private readonly viewDirection=new THREE.Vector3();
 private readonly clipPoint=new THREE.Vector3();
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
  if(this.court){this.court.switchTo(id);this.clipLobbyFoliage();this.draw();return;}
  // CourtScene owns all the existing visual assets; no second match simulation.
  this.court=new CourtScene(this.scene,id);
  this.clipLobbyFoliage();
  this.camera.fov=43;this.camera.far=120;this.camera.updateProjectionMatrix();
  this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  this.parent.position.set(0,0,-3.75);
  this.canvas.tabIndex=0;this.canvas.setAttribute('aria-label','3D court preview: WASD, Space, E, Q, F, R');
  window.addEventListener('keydown',this.keyDown);window.addEventListener('keyup',this.keyUp);window.addEventListener('blur',this.clearKeys);
  this.canvas.addEventListener('blur',this.clearKeys);
  this.draw();
 }
 private clipLobbyFoliage():void{
  this.renderer.localClippingEnabled=true;
  this.court?.root.traverse(object=>{
   if(object.name==='court-foliage'&&object instanceof THREE.Mesh&&!Array.isArray(object.material)){
    object.material.clippingPlanes=[this.foliageClip];object.material.needsUpdate=true;
   }
  });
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
  this.scene.add(new THREE.HemisphereLight(0xf5f2ee,0x7896bd,2.15),this.parent);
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
 fit(outfit:Outfit):void{this.look?.apply(outfit);this.wearTrail(outfit.trail);this.draw();this.animate();}
 private wearTrail(id:string|undefined):void{
  if(id&&!this.flight){
   const shuttle=new ShuttleController(new GameEvents()),view=new ShuttleView(shuttle);
   this.flight={trail:new ShuttleTrail(this.scene),shuttle,view,worn:true};this.scene.add(view.root);
  }
  if(!this.flight)return;
  this.flight.worn=Boolean(id);this.flight.trail.wear(id);
 }
 /** Place the circling shuttle for this moment. Without animation it stays in the middle of its flight. */
 private drawFlight():void{
  if(!this.flight)return;
  const {trail,shuttle,view,worn}=this.flight,{period,flight,turns,radius,low,high,samples,sampleSeconds}=trailShow,still=this.still.matches;
  const now=still?flight/2:performance.now()*.001%period,shown=worn&&config.fx.trail&&now<flight;
  view.root.visible=shown;
  if(!shown){trail.clear();return;}
  const at=(seconds:number,out:THREE.Vector3)=>{
   const t=seconds/flight,angle=2*Math.PI*turns*t;
   return out.set(radius*Math.sin(angle),low+(high-low)*t,radius*Math.cos(angle)).add(this.parent.position);
  };
  const {pos,vel}=shuttle.state;
  if(still){trail.clear();for(let i=samples;i>0;i--)trail.update(at(now-i*sampleSeconds,pos),true,this.camera.position);}
  at(now+.01,vel).sub(at(now,pos)).normalize().negate();
  shuttle.prevPos.copy(pos);shuttle.orientation.setFromUnitVectors(new THREE.Vector3(0,1,0),vel);
  view.sync(1);trail.update(pos,true,this.camera.position);
 }
 /** A separate presentation pose, never mutating match animation or physics. */
 private animate():void{
  if(this.disposed||this.frame||!this.animatedRig)return;
  const tick=(ms:number)=>{
   this.frame=0;
   if(this.disposed||!this.animatedRig||!this.canvas.clientWidth||!this.canvas.clientHeight){this.clearKeys();return;}
   if(!this.animated||this.still.matches){
    if(this.still.matches)return;
    const breath=Math.sin(ms*Math.PI*2/3300),{rot}=this.showcasePose;
    rot.torso.x=.03*breath;rot.head.x=-.02*breath;rot.armL.z=-.36-.04*breath;rot.armR.z=.25+.04*breath;
    this.animatedRig.apply(this.showcasePose);this.draw();
    this.frame=requestAnimationFrame(tick);return;
   }
   if(ms-this.lastFrame>=1000/30){
    const dt=Math.min(.05,Math.max(0,(ms-this.lastFrame)*.001));this.lastFrame=ms;
    if(this.court)this.orbitAngle=(this.orbitAngle+dt*2*Math.PI/82)%(2*Math.PI);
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
    // Blend into the native swing pose, including its authored wrist motion.
    this.animatedRig.apply(pose);this.draw();
   }
   this.frame=requestAnimationFrame(tick);
  };
  this.frame=requestAnimationFrame(tick);
 }
 dispose():void{
  if(this.disposed)return;this.disposed=true;cancelAnimationFrame(this.frame);this.frame=0;this.animatedRig=undefined;this.resize.disconnect();
  window.removeEventListener('keydown',this.keyDown);window.removeEventListener('keyup',this.keyUp);window.removeEventListener('blur',this.clearKeys);this.canvas.removeEventListener('blur',this.clearKeys);this.court?.dispose();this.look?.dispose();this.flight?.trail.dispose();this.disposeMaterials(this.scene);this.renderer.dispose();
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
   // Cinematic lobby orbit: keep the lens inside indoor halls and below their ceilings.
   const enclosed=this.court.id==='training-center'||this.court.id==='professional-arena';
   const upright=h>w, angle=this.orbitAngle;
   const radiusX=enclosed?7.0:5.1, radiusZ=enclosed?10.4:10.8;
   const endView=Math.cos(angle)**2;
   const height=6.3+2.1*endView;
   const fov=upright?70:56-7*endView;
   if(this.camera.fov!==fov){this.camera.fov=fov;this.camera.updateProjectionMatrix();}
   this.camera.position.set(Math.sin(angle)*radiusX,height,Math.cos(angle)*radiusZ);
   this.camera.lookAt(0,1.05,-.4);
   this.camera.getWorldDirection(this.viewDirection);
   this.foliageClip.setFromNormalAndCoplanarPoint(this.viewDirection,this.clipPoint.copy(this.camera.position).addScaledVector(this.viewDirection,5.5));
  }
  this.drawFlight();
  this.renderer.render(this.scene,this.camera);
 }
}

