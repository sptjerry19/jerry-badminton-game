import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {loadCharacter} from '../player/CharacterLoader';
import {ATHLETE_RIG_DEF} from '../player/ChibiRig';
import {blendPose,createPose} from '../player/Pose';
import {locomotionPose} from '../player/poses/Locomotion';
import {readyStance} from '../player/poses/Reactions';
import {swingPose} from '../player/poses/Swings';
import {CHARACTERS} from '../player/CharacterCatalog';
import {motionStyles} from '../player/MotionStyle';
import type {CourtVisualId} from '../court/CourtRegistry';
import {config} from '../game/GameConfig';
import {GameEvents} from '../game/GameEvents';
import {FrameLimiter} from '../game/GameLoop';
import type {CharacterId,ShotType} from '../game/types';
import {WardrobeLook} from '../wardrobe/WardrobeLook';
import type {Outfit} from '../wardrobe/WardrobeCatalog';
import {ShuttleTrail} from '../fx/ShuttleTrail';
import {ShuttleView} from '../shuttle/ShuttleView';
import {loadIbl} from '../court/Ibl';
import {seatSpectators,type Seat} from '../court/Spectators';
import {ShuttleController} from '../shuttle/ShuttleController';

/** What the camera frames; one entry for each kind of menu screen. */
export type StageView='home'|'match'|'training'|'settings'|'player'|'profile'|'kit'|'venue'|'online'|'social';
/** Angle, height, distance, target height, shift right, shift up, field of view, z of the target: scene.js of the prototype. */
type Shot=[number,number,number,number,number,number,number,number];
const PORTRAIT:Shot=[-.17,1.29,2.29,1.1,.5,-.04,32,-4.2],PLAY:Shot=[-.62,1.27,3.6,.89,.525,0,33,-4.2],WIDE:Shot=[1.05,3.05,7.6,1.08,.42,0,38,-2.1];
const SHOTS:Readonly<Record<StageView,Shot>>={home:[.48,.81,3.12,.805,.405,0,33,-4.2],match:PLAY,training:PLAY,settings:[.88,1.25,3.4,.94,.64,0,34,-4.2],
 player:PORTRAIT,profile:PORTRAIT,kit:PORTRAIT,venue:WIDE,online:WIDE,social:[-1.16,3.05,7.6,1.08,.42,0,38,-2.1]};
const START:Shot=[-.93,.48,4.6,.75,.39,-.02,33,-4.2];
/** Light of the arena: accent, second light, haze, floor, court. */
const THEMES=[['#3de8ff','#2663ff','#278cd3','#07162f','#0b4759'],['#ffb756','#ed3a6d','#d68550','#25132b','#743333'],['#b986ff','#4d41f9','#8165fc','#18103e','#352782']] as const;
/** Which of them stands for each court of the game. */
const COURT_THEME:Readonly<Record<CourtVisualId,0|1|2>>={'jerry-outdoor':0,'training-center':0,'night-stadium':0,'school-court':1,'sunset-park':1,
 'professional-arena':2,'rooftop-court':2,'championship-arena':2};
const DRILL_SHOTS:readonly ShotType[]=['clear','drive','lift','lift','drive'];
/** Pixel ratio and longest side by graphics preset. */
const SHARPNESS={low:[.85,1000],medium:[1.25,1660],high:[1.8,2240]} as const;
/** The lobby has no rally, so a shuttle circles the player to show a worn trail: metres, seconds and turns. */
const TRAIL_SHOW={period:4,flight:1.7,turns:1.2,radius:.62,low:.4,high:1.7} as const;
/** How far the letter keys may walk the character, in metres, so that it stays in the picture. */
const WALK={x:.4,z:.45} as const;
/** Strokes on the letter keys, as on court. */
const KEYS:Readonly<Record<string,ShotType>>={KeyE:'halfSmash',KeyQ:'drive',KeyF:'lift',KeyR:'clear'};
const STROKE_SEC=.72;
const TAU=Math.PI*2,{sin,cos,min,max,abs}=Math;
const clamp=(x:number)=>min(1,max(0,x)),smooth=(x:number)=>clamp(x)**2*(3-2*clamp(x));
const family=(shot:ShotType)=>shot==='drive'?'side':shot==='lift'?'under':'overhead';

type Pose=ReturnType<typeof createPose>;
const LEGS=['hips','legL','legR','kneeL','kneeR','ankleL','ankleR'] as const;
interface Actor{readonly root:THREE.Group;readonly rig:Awaited<ReturnType<typeof loadCharacter>>['rig'];readonly look:WardrobeLook;readonly idle:Pose;readonly swing:Pose;readonly pose:Pose}

/** Stadium, lights and crowd behind the menus. `changed` tells when the crowd has taken its seats. */
function buildArena(back:THREE.Scene,changed:()=>void){
 let seed=321;
 const rnd=()=>{seed=seed*16807%2147483647;return seed/2147483647;};
 const paint=(w:number,h:number,fill:(g:CanvasRenderingContext2D,w:number,h:number)=>void)=>{
  const c=document.createElement('canvas');c.width=w;c.height=h;fill(c.getContext('2d')!,w,h);
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;return map;
 };
 const plain=(color:THREE.ColorRepresentation,extra:THREE.MeshBasicMaterialParameters={})=>new THREE.MeshBasicMaterial({color,...extra});
 const add=(geo:THREE.BufferGeometry,mat:THREE.Material,x=0,y=0,z=0,parent:THREE.Object3D=back)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);parent.add(m);return m;};
 const flat=(w:number,h:number,mat:THREE.Material,x:number,y:number,z:number)=>{const m=add(new THREE.PlaneGeometry(w,h),mat,x,y,z);m.rotation.x=-Math.PI/2;return m;};
 const gradient=(stops:readonly (readonly [number,string])[])=>paint(128,128,g=>{
  const a=g.createRadialGradient(64,64,0,64,64,64);for(const [at,c] of stops)a.addColorStop(at,c);g.fillStyle=a;g.fillRect(0,0,128,128);});
 const halo=gradient([[0,'#fff'],[.08,'#ffffffaf'],[.25,'#ffffff33'],[.6,'#ffffff0c'],[1,'#ffffff00']]);
 const soft=gradient([[0,'#fff'],[.25,'#ffffffcf'],[.7,'#ffffff44'],[1,'#ffffff00']]);
 const light={transparent:true,depthWrite:false,blending:THREE.AdditiveBlending} as const;
 const glow=(color:number,w:number,h:number,opacity=1,parent:THREE.Object3D=back)=>{
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:halo,color,opacity,fog:false,...light}));parent.add(s);s.scale.set(w,h,1);return s;};

 // Court and net
 const turf=plain(0xffffff,{map:paint(1024,2048,(g,w,h)=>{
  g.fillStyle='#fff';g.fillRect(0,0,w,h);
  for(let i=0;i<20000;i++){g.fillStyle='rgba(0,15,25,'+rnd()*.08+')';g.fillRect(rnd()*w,rnd()*h,2,7);}
  for(let i=0;i<60;i++){g.fillStyle='rgba(0,0,0,'+rnd()*.025+')';g.fillRect(i*18,0,18,h);}
 })}),outer=plain(0xffffff),line=plain(0x9fd6dd);
 flat(50,50,outer,0,-.01,0);flat(6.16,13.46,turf,0,0,0);
 for(const z of [-6.7,-5.94,-1.98,0,1.98,5.94,6.7])flat(6.14,.04,line,0,.002,z);
 for(const x of [-3.05,-2.59,2.59,3.05])flat(.04,13.4,line,x,.002,0);
 for(const i of [-1,1])flat(.04,4.72,line,0,.002,i*4.34);
 const mesh=paint(1024,128,(g,w,h)=>{
  g.lineWidth=1;g.strokeStyle='#01122acd';g.beginPath();
  for(let i=0;i<w;i+=5){g.moveTo(i,0);g.lineTo(i,h);}
  for(let i=0;i<h;i+=5){g.moveTo(0,i);g.lineTo(w,i);}
  g.stroke();
 });
 add(new THREE.PlaneGeometry(6.1,.76),plain(0xffffff,{map:mesh,transparent:true,side:THREE.DoubleSide,depthWrite:false}),0,1.145,0);
 add(new THREE.BoxGeometry(6.12,.033,.028),plain(0xd4e7ec),0,1.524,0);
 for(const i of [-1,1]){
  const steel=new THREE.MeshStandardMaterial({color:0x8d9aa8,roughness:.4,metalness:.3}),iron=new THREE.MeshStandardMaterial({color:0x1a2230,roughness:.6});
  add(new THREE.CylinderGeometry(.021,.025,1.55,20),steel,3.05*i,.775,0);
  add(new THREE.CylinderGeometry(.045,.05,.12,20),iron,3.05*i,.1,0);add(new RoundedBoxGeometry(.46,.09,.36,3,.03),iron,3.24*i,.05,0);
 }
 const pool=plain(0x8defff,{map:soft,opacity:.5,...light});flat(6,6,pool,0,.004,-4);
 const glints=Array.from({length:24},(_,i)=>{
  const angle=i*TAU/24,mat=plain(0x84ceff,{map:soft,opacity:.3,...light});
  flat(.25+1.6*rnd(),9+rnd()*5,mat,6*sin(angle),.004,6*cos(angle)).rotation.z=-angle;return mat;
 });

 // Grandstands, LED ribbons and lamps
 const ring=(rad:number,y:number,h:number,mat:THREE.Material,top=rad)=>{mat.side=THREE.BackSide;add(new THREE.CylinderGeometry(top,rad,h,128,1,true),mat,0,y,0);};
 const dark=plain(0x060f20),accent=plain(0x36daff),cool=plain(0x1b53fa);
 ring(12,.36,.72,dark);ring(18,6,12,dark,19);
 const crowd=paint(4096,512,(g,w,h)=>{
  g.fillStyle='#091633';g.fillRect(0,0,w,h);
  for(let j=0;j<14;j++)for(let i=0;i<195;i++){
   if(i%24<2)continue;
   const y=j*38,x=i*21+rnd()*4;
   g.fillStyle=['#3284c0','#0d366b','#293574','#b46c54','#5eabc4','#94accb','#4361a7'][Math.floor(rnd()*7)]!;
   g.globalAlpha=.12+rnd()*.54;g.beginPath();g.roundRect(x,y+10,18,22,7);g.fill();
   g.fillStyle=rnd()<.7?'#0a1931':'#af836f';g.beginPath();g.arc(x+9,y+9,7,0,TAU);g.fill();
   g.fillStyle='#060b1e';g.fillRect(x+4,y+2,11,4);
   if(rnd()<.2){g.fillStyle='#c0faff';g.fillRect(x+13,y+9,3,3);}
  }
 });
 crowd.wrapS=THREE.RepeatWrapping;crowd.repeat.x=2;
 // Six tiers with people on them; the upper stand is far enough away for a picture.
 const TIERS=6,edge=11.25,deep=.62,high=.42,profile:THREE.Vector2[]=[];
 for(let i=0;i<TIERS;i++)profile.push(new THREE.Vector2(edge+i*deep,.42+i*high),new THREE.Vector2(edge+i*deep,.42+(i+1)*high),new THREE.Vector2(edge+(i+1)*deep-.001,.42+(i+1)*high));
 const seats:Seat[]=[];
 for(let i=0;i<TIERS;i++){
  const r=edge+i*deep+.3,n=Math.floor(TAU*r/.66);
  for(let k=0;k<n;k++){
   const a=k*TAU/n;
   // Stairs run up through every tier at the same angles.
   if((a+.1)%(TAU/14)<.085||rnd()<.12)continue;
   seats.push({x:r*sin(a),y:.42+(i+1)*high+.02,z:r*cos(a),yaw:a+Math.PI});
  }
 }
 const tiers=add(new THREE.LatheGeometry(profile,96),new THREE.MeshStandardMaterial({color:0x3d4657,roughness:.9,side:THREE.DoubleSide,flatShading:true}));tiers.name='Tiers';
 back.add(seatSpectators(seats,changed),new THREE.HemisphereLight(0xa9c8ff,0x1a2440,.85));
 const flood=new THREE.DirectionalLight(0xcfe2ff,.9);flood.position.set(2,9,-3);back.add(flood);
 ring(14.95,5.0,3.6,plain(0x94b4ef,{map:crowd}),17.4);
 const ribbon=paint(2048,96,(g,w,h)=>{
  g.fillStyle='#122e68';g.fillRect(0,0,w,h);g.translate(w,0);g.scale(-1,1);
  for(let i=0;i<4;i++){
   const x=i*512;g.fillStyle='#ecfaff';g.font='italic 900 42px Arial';g.textAlign='center';
   g.fillText(i%2?'BADMINTON':'JERRY   /   TOUR',x+214,65);
   g.save();g.transform(1,0,-.43,1,x+463,0);for(let j=0;j<3;j++)g.fillRect(j*17,18,11,60);g.restore();
  }
  for(let i=0;i<h;i+=4){g.fillStyle='#00174166';g.fillRect(0,i,w,1);}
 });
 ribbon.wrapS=THREE.RepeatWrapping;ribbon.repeat.x=5;
 const band=plain(0x87fcff,{map:ribbon});
 ring(13.8,3.44,.57,band);ring(11.1,.39,.66,band);
 for(const [rad,y,h,mat] of [[11.1,.71,.031,accent],[13.8,3.76,.045,accent],[13.8,3.11,.055,cool],[14.7,4.05,.023,accent],[16.4,6.9,.09,cool],[16.4,7.2,.04,accent]] as const)ring(rad,y,h,mat);
 const flashes=Array.from({length:62},()=>{
  const a=rnd()*TAU,y=1+rnd()*5,rad=10+y*.75,s=glow(0xe2faff,1.1,.95);s.position.set(sin(a)*rad,y,cos(a)*rad);return s.material;
 });
 const lamps=paint(512,110,g=>{
  for(let i=0;i<12;i++)for(let j=0;j<2;j++){
   const x=24+i*42,y=33+j*43;
   g.fillStyle='#cdefff';g.shadowColor='#1cb5ff';g.shadowBlur=18;g.beginPath();g.roundRect(x-17,y-16,34,33,6);g.fill();
   g.fillStyle='#fff';g.fillRect(x-12,y-12,24,24);
  }
 });
 const beams=paint(256,256,(g,w,h)=>{
  for(let y=0;y<h;y++){
   const t=y/255,ww=18+t*110,a=g.createLinearGradient(128-ww,0,128+ww,0);
   for(const [k,v] of [[0,0],[.23,.35],[.5,.68],[.77,.35],[1,0]] as const)a.addColorStop(k,'rgba(255,255,255,'+v*(1-t)**1.5+')');
   g.fillStyle=a;g.fillRect(0,y,w,1);
  }
 });
 const spots=Array.from({length:15},(_,i)=>{
  const a=TAU*(i+.3)/15,group=new THREE.Group();back.add(group);group.position.set(10.6*sin(a),3.8,10.6*cos(a));group.lookAt(0,2,0);
  add(new THREE.PlaneGeometry(2.5,.52),plain(0xffffff,{map:lamps,transparent:true,fog:false,depthWrite:false}),0,0,0,group);
  const star=glow(0x64caff,10,7,.9,group).material,flare=glow(0xdffbff,11,.8,.87,group).material,beam=new THREE.Group();group.add(beam);
  const ray=plain(0x39b6ff,{map:beams,fog:false,side:THREE.DoubleSide,...light});
  add(new THREE.PlaneGeometry(6,12),ray,0,0,0,beam).geometry.translate(0,-6,0);beam.rotation.x=-.76;
  return {beam,ray,star,flare};
 });
 const dust=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(Array.from({length:750},()=>[(rnd()-.5)*17,rnd()*7,(rnd()-.5)*17]).flat(),3)),
  new THREE.PointsMaterial({color:0xd1fbff,map:soft,size:.031,opacity:.79,...light}));
 back.add(dust);
 return {
  soft,
  theme(i:number,fog:THREE.Color,rim:THREE.Color){
   const [a,b,c,d,e]=THEMES[i]!;
   turf.color.set(e);outer.color.set(d);accent.color.set(a);cool.color.set(b);rim.set(a);band.color.set(a);pool.color.set(a);fog.set(d).lerp(new THREE.Color(c),.065);
   spots.forEach((s,j)=>{s.ray.color.set(j%3?a:b);s.star.color.set(j%3?c:b);});glints.forEach((g,j)=>g.color.set(j%3?c:b));
  },
  move(tm:number,fx:boolean){
   spots.forEach(({beam,star,ray,flare},i)=>{
    beam.rotation.z=.95*sin(tm*.59+i*2.4);ray.opacity=fx?.43+.085*sin(tm+i*1.57):.08;
    star.opacity=fx?.78+.22*sin(tm+i):.5;flare.opacity=fx?.65+.28*cos(tm*1.9+i):.18;
   });
   flashes.forEach((s,i)=>{s.opacity=fx?max(0,cos(tm*(1.3+i%6*.42)+i*4.2))**42:0;});
   glints.forEach((g,i)=>{g.opacity=.265+.12*cos(tm+i);});
   dust.visible=fx;dust.rotation.y=tm*.04;dust.position.y=sin(tm*.7)*.42;ribbon.offset.x=tm/30;
  },
 };
}

/** The 3D arena behind all menus: scene.js of the Night Arena prototype with the game's own roster, outfits and settings. */
export class NightStage{
 readonly canvas=document.createElement('canvas');
 private readonly renderer:THREE.WebGLRenderer;
 private readonly world=new THREE.Scene();
 private readonly back=new THREE.Scene();
 private readonly camera=new THREE.PerspectiveCamera(33,1,.05,68);
 private readonly arena:ReturnType<typeof buildArena>;
 private readonly rim=new THREE.DirectionalLight(0x64eaff,2.2);
 private readonly fog=new THREE.FogExp2(0x102845,.034);
 private readonly buffer=new THREE.WebGLRenderTarget(1,1,{depthBuffer:true});
 private readonly blurScene=new THREE.Scene();
 private readonly blurCamera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
 private readonly blur:THREE.ShaderMaterial;
 private readonly actors=new Map<CharacterId,Actor>();
 private readonly lit=new WeakSet<THREE.Material>();
 private readonly still=new THREE.Vector3();
 private readonly events=new AbortController();
 private readonly keys=new Set<string>();
 private readonly walk=new THREE.Vector3();
 private readonly velocity=new THREE.Vector3();
 private jump=-1;
 private lost=false;
 private readonly limiter=new FrameLimiter();
 private stroke?:{shot:ShotType;time:number};
 private flight?:{trail:ShuttleTrail;shuttle:ShuttleController;view:ShuttleView;worn:boolean};
 private view:StageView='home';
 private drill=0;
 private court:CourtVisualId='jerry-outdoor';
 private theme=-1;
 private wanted:CharacterId='kai';
 private hero?:Actor;
 private outfit?:{who:CharacterId;worn:Outfit};
 private frame=0;
 private running=false;
 private current:Shot=[...START];
 private from:Shot=[...START];
 private readonly born=performance.now();
 private moved=0;private revealed=-800;private last=0;
 private mx=0;private my=0;private drag=0;private spin=0;private grab:number|null=null;
 private size='';private dirty=true;private slow={frames:0,seconds:0,rate:1};

 /**
  * `template` gives a character's model. `ready` tells that `id` stands on the stage; `failed` that nothing can be drawn.
  * Throws when the browser has no WebGL left.
  */
 constructor(private readonly template:(model:string)=>Promise<THREE.Group>,private readonly ready:(id:CharacterId)=>void,private readonly failed:()=>void){
  const {canvas,world,back,fog}=this;
  this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  back.background=new THREE.Color(0x051225);world.fog=back.fog=fog;
  this.arena=buildArena(back,()=>{this.dirty=true;});
  // Only the character passes through this: the arena behind is drawn to a buffer first.
  this.renderer.toneMapping=THREE.ACESFilmicToneMapping;
  this.renderer.shadowMap.enabled=true;
  const key=new THREE.DirectionalLight(0xffe6cc,3.1);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.normalBias=.01;key.shadow.radius=4;
  Object.assign(key.shadow.camera,{left:-2.6,right:2.6,top:2,bottom:-1.4,near:.5,far:12});key.target.position.set(0,.8,-4.2);world.add(key.target);
  void loadIbl('championship-arena').then(map=>{if(map&&!this.events.signal.aborted){world.environment=map;world.environmentIntensity=.22;this.dirty=true;}else map?.dispose();});
  world.add(new THREE.HemisphereLight(0xdce9ff,0x3c4460,.25));
  for(const [x,y,z,light] of [[3.2,4.6,-6.6,key],[-2,2,3,this.rim],[-3,1.5,-5,new THREE.DirectionalLight(0x8cc4ff,.5)]] as const){light.position.set(x,y,z);world.add(light);}
  this.buffer.texture.colorSpace=THREE.SRGBColorSpace;
  // The background is blurred on its own, so the athlete stays sharp.
  this.blur=new THREE.ShaderMaterial({uniforms:{src:{value:this.buffer.texture},texel:{value:new THREE.Vector2()},amount:{value:1}},
   vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
   fragmentShader:`uniform sampler2D src; uniform vec2 texel; uniform float amount; varying vec2 v;
    void main(){
     vec2 d=texel*amount*(.14+smoothstep(.18,.60,v.y));
     vec3 c=texture2D(src,v).rgb*2.;
     for(int i=0;i<12;i++){float a=float(i)*2.4; c+=texture2D(src,v+vec2(cos(a),sin(a))*sqrt(float(i)+1.)*d).rgb;}
     c/=14.; c*=1.07-.46*dot(v-.5,v-.5);
     gl_FragColor=vec4(c,1.);
     #include <colorspace_fragment>
    }`,depthTest:false,depthWrite:false});
  this.blurScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),this.blur));
  const {signal}=this.events;
  canvas.addEventListener('webglcontextlost',()=>{this.lost=true;this.failed();},{signal});
  // The browser may give it back; three.js then sets itself up again.
  canvas.addEventListener('webglcontextrestored',()=>{this.lost=false;this.dirty=true;if(this.hero)this.ready(this.wanted);},{signal});
  addEventListener('pointermove',e=>{
   this.mx=e.clientX/innerWidth-.5;this.my=e.clientY/innerHeight-.5;
   if(this.grab!==null){this.drag+=(e.clientX-this.grab)*.014;this.grab=e.clientX;this.dirty=true;}
  },{signal});
  addEventListener('pointerdown',e=>{if(e.target instanceof Element&&e.target.closest('.jb-night .drag'))this.grab=e.clientX;},{signal});
  const release=()=>{this.grab=null;};
  for(const name of ['pointerup','pointercancel','blur'])addEventListener(name,release,{signal});
  addEventListener('resize',()=>{this.dirty=true;},{signal});
  addEventListener('keydown',e=>this.keyDown(e),{signal});
  addEventListener('keyup',e=>this.keys.delete(e.code),{signal});addEventListener('blur',()=>this.keys.clear(),{signal});
 }
 /** Frame another screen. `drill` is the stroke shown on the training screen. */
 look(view:StageView,drill=this.drill):void{
  this.drill=drill;this.dirty=true;
  if(view!==this.view){this.view=view;this.turn();}
 }
 setCourt(id:CourtVisualId):void{
  if(id===this.court&&this.theme>=0)return;
  this.court=id;this.dirty=true;this.turn();
 }
 /** Bring a character on stage in this outfit, or in the default one. The one before stays until the new one is there. */
 async show(id:CharacterId,outfit?:Outfit):Promise<void>{
  this.wanted=id;if(outfit)this.outfit={who:id,worn:outfit};
  let actor=this.actors.get(id);
  if(!actor){
   try{actor=await this.load(id);}catch(error){console.warn('Lobby character',error);if(this.wanted===id&&!this.hero)this.failed();return;}
  }
  if(this.wanted!==id||this.events.signal.aborted)return;
  if(this.hero!==actor){
   if(this.hero){this.hero.root.visible=false;this.revealed=performance.now()-this.born;this.turn();}
   this.hero=actor;actor.root.visible=true;
  }
  this.dress();this.dirty=true;if(!this.lost)this.ready(id);
 }
 start():void{if(this.running)return;this.running=true;this.dirty=true;this.frame=requestAnimationFrame(this.tick);}
 stop():void{this.running=false;cancelAnimationFrame(this.frame);this.keys.clear();this.grab=null;}
 /** Settings changed: draw once even while nothing moves. */
 refresh():void{
  this.dirty=true;
  // Nothing would end a step, jump or stroke that was under way.
  if(!config.menu.motion){this.keys.clear();this.jump=-1;this.stroke=undefined;this.walk.set(0,0,0);}
 }
 dispose():void{
  this.stop();this.events.abort();
  for(const {look} of this.actors.values())look.dispose();
  this.flight?.trail.dispose();
  for(const scene of [this.world,this.back,this.blurScene])scene.traverse(o=>{
   if(o instanceof THREE.Mesh||o instanceof THREE.Points||o instanceof THREE.Sprite)for(const m of [o.material].flat() as THREE.MeshBasicMaterial[]){m.map?.dispose();m.dispose();}
  });
  this.world.environment?.dispose();this.buffer.dispose();this.renderer.dispose();
 }

 private turn():void{this.moved=performance.now()-this.born;this.from=[...this.current];this.drag=this.spin=0;}
 private async load(id:CharacterId):Promise<Actor>{
  const {root,rig}=await loadCharacter(await this.template(CHARACTERS[id].model),ATHLETE_RIG_DEF,undefined,motionStyles[id].hand);
  const ready=this.actors.get(id);if(ready)return ready;
  // The light on the edges is for this stage only; the match may share the materials.
  const own=new Map<THREE.Material,THREE.Material>();
  root.traverse(o=>{if(o instanceof THREE.Mesh&&!Array.isArray(o.material)){const m=o.material as THREE.Material;if(!own.has(m))own.set(m,m.clone());o.material=own.get(m);}});
  const look=new WardrobeLook(root);
  const shadow=new THREE.MeshBasicMaterial({color:0x010417,map:this.arena.soft,transparent:true,depthWrite:false,opacity:.92});
  for(const [w,h,x,y] of [[1.35,.86,0,.013],[.32,.29,-.105,.014],[.32,.29,.105,.014]] as const){
   const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),shadow);m.rotation.x=-Math.PI/2;m.position.set(x,y,0);root.add(m);
  }
  root.visible=false;this.world.add(root);
  const actor={root,rig,look,idle:createPose(),swing:createPose(),pose:createPose()};
  this.actors.set(id,actor);return actor;
 }
 private dress():void{
  const {hero,outfit}=this;if(!hero)return;
  const worn=outfit?.who===this.wanted?outfit.worn:undefined;
  if(worn)hero.look.apply(worn);
  hero.root.traverse(o=>{if(o instanceof THREE.Mesh&&!(o.material instanceof THREE.MeshBasicMaterial))this.edge(o.material as THREE.Material);});
  if(worn?.trail&&!this.flight){
   const shuttle=new ShuttleController(new GameEvents()),view=new ShuttleView(shuttle);
   this.flight={trail:new ShuttleTrail(this.world),shuttle,view,worn:true};this.world.add(view.root);
  }
  if(this.flight){this.flight.worn=Boolean(worn?.trail);this.flight.trail.wear(worn?.trail);}
 }
 /** Cyan light along the silhouette. */
 private edge(material:THREE.Material):void{
  if(this.lit.has(material))return;
  this.lit.add(material);
  material.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   float edge=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
   outgoingLight+=vec3(.05,.16,.22)*edge*smoothstep(-.6,.6,normal.y-normal.x);
   #include <opaque_fragment>`);};
  material.customProgramCacheKey=()=>'night-edge';material.needsUpdate=true;
 }
 private keyDown(e:KeyboardEvent):void{
  if(!this.running||!config.menu.motion||this.view!=='home'||e.ctrlKey||e.metaKey||e.altKey||(e.target instanceof Element&&e.target!==document.body&&!e.target.matches('.jb-night button')))return;
  if(document.querySelector('dialog[open],.jb-community-drawer:not([hidden])'))return;
  const {code}=e;
  if(code==='Space'){if(e.target!==document.body)return;e.preventDefault();if(this.jump<0)this.jump=0;return;}
  if(/^(Key[WASD]|Shift(Left|Right))$/.test(code))this.keys.add(code);
  const shot=KEYS[code];if(shot&&!e.repeat)this.stroke={shot:shot==='halfSmash'&&this.jump>=0?'jumpSmash':shot,time:0};
 }
 private readonly tick=(now:number):void=>{
  if(!this.running)return;
  this.frame=requestAnimationFrame(this.tick);
  if(document.hidden||this.lost||!this.limiter.due(now,config.graphics.fps))return;
  if(config.menu.motion||this.dirty)this.draw(now-this.born);
 };
 /** The character's pose for this moment: at rest, in the stroke it shows now and then, or as the letter keys say. */
 private pose(actor:Actor,tm:number,dt:number):void{
  const {idle,pose,swing,rig}=actor,{rot}=idle;
  readyStance(tm,idle);
  rot.torso.y+=.03*sin(1.46*tm);
  rot.head.y+=.1*sin(tm*.95)+this.mx*.2;rot.head.x+=.02*sin(1.65*tm);
  const training=this.view==='training',act=training?tm%3.5-1.5:tm%12-7.25;
  let shot:ShotType=training?DRILL_SHOTS[this.drill]??'drive':'drive',phase=act*.81+.5,weight=config.menu.motion?smooth((.93-abs(act))/.31):0;
  const held=(code:string)=>Number(this.keys.has(code)),x=held('KeyA')-held('KeyD'),z=held('KeyW')-held('KeyS');
  if(x||z||this.jump>=0){
   this.velocity.set(x,0,z).normalize().multiplyScalar(this.keys.has('ShiftLeft')||this.keys.has('ShiftRight')?config.movement.sprintSpeed:config.movement.walkSpeed);
   this.walk.x=THREE.MathUtils.clamp(this.walk.x+this.velocity.x*dt,-WALK.x,WALK.x);this.walk.z=THREE.MathUtils.clamp(this.walk.z+this.velocity.z*dt,-WALK.z,WALK.z);
   const {gravity,height}=config.jump,up=Math.sqrt(2*gravity*height);let vy=0;
   if(this.jump>=0){this.jump+=dt;vy=up-gravity*this.jump;this.walk.y=max(0,up*this.jump-.5*gravity*this.jump**2);if(!this.walk.y&&vy<0)this.jump=-1;}
   locomotionPose({localVel:this.velocity.clone().applyAxisAngle(new THREE.Vector3(0,1,0),-actor.root.rotation.y),speed:this.velocity.length(),grounded:this.jump<0,vy,landingT:1,time:tm,lunge:'none'},idle);
   weight=0;
  }
  if(this.stroke){
   const s=this.stroke;s.time+=dt;shot=s.shot;phase=(s.time-.15)/(STROKE_SEC-.3);weight=smooth(min(s.time,STROKE_SEC-s.time)/.15);
   if(s.time>=STROKE_SEC)this.stroke=undefined;
  }
  if(weight<=0){rig.apply(idle);return;}
  swingPose(family(shot),'fore',clamp(phase),.52,this.still,swing,0,shot);
  blendPose(idle,swing,weight,pose);
  // A drive is played from the ready stance; its own footwork would slide the feet together.
  if(shot==='drive'&&this.jump<0){pose.rootOffset.copy(idle.rootOffset);for(const j of LEGS)pose.rot[j].copy(rot[j]);}
  rig.apply(pose);
 }
 /** Place the circling shuttle that shows a worn trail. */
 private fly(tm:number):void{
  if(!this.flight)return;
  const {trail,shuttle,view,worn}=this.flight,{period,flight,turns,radius,low,high}=TRAIL_SHOW,now=config.menu.motion?tm%period:flight/2,shown=worn&&config.fx.trail&&now<flight;
  view.root.visible=shown;
  if(!shown){trail.clear();return;}
  const at=(t:number,out:THREE.Vector3)=>out.set(radius*sin(TAU*turns*t/flight),low+(high-low)*t/flight,-4.2+radius*cos(TAU*turns*t/flight)),{pos,vel}=shuttle.state;
  if(!config.menu.motion){trail.clear();for(let i=20;i>0;i--)trail.update(at(now-i/60,pos),true,this.camera.position);}
  at(now+.01,vel).sub(at(now,pos)).normalize().negate();
  shuttle.prevPos.copy(pos);shuttle.orientation.setFromUnitVectors(new THREE.Vector3(0,1,0),vel);view.sync(1);trail.update(pos,true,this.camera.position);
 }
 private draw(ms:number):void{
  const {renderer:r,camera:cam,hero,view}=this,{motion}=config.menu,width=innerWidth,height=innerHeight,aspect=width/height,upright=aspect<.87,home=view==='home';
  const dt=min(.2,(ms-this.last)*.001);this.last=ms;this.dirty=false;
  const theme=COURT_THEME[this.court];if(theme!==this.theme){this.theme=theme;this.arena.theme(theme,this.fog.color,this.rim.color);}
  const [ratio,longest]=SHARPNESS[config.graphics.preset],scale=min(devicePixelRatio,ratio,longest/max(width,height))*this.slow.rate,size=[width,height,scale.toFixed(2)].join();
  if(size!==this.size){this.size=size;r.setPixelRatio(scale);r.setSize(width,height,false);}
  // A computer that cannot keep up gets fewer pixels, judged once from its first frames.
  const {slow}=this;
  if(ms>1200&&slow.frames<24&&motion){slow.seconds+=dt;if(++slow.frames===24&&slow.seconds>24*2.3*1/config.graphics.fps*1.5)slow.rate=slow.seconds>24*4/config.graphics.fps*1.5?.65:.84;}
  const tm=motion?ms*.001:0,reveal=motion?1-smooth((ms-this.revealed)/520):0;
  if(hero){
   if(!home)this.walk.set(0,0,0);
   hero.root.position.set(this.walk.x,this.walk.y,this.walk.z-4.2);
   this.spin+=(this.drag-this.spin)*(motion?min(1,dt*13):1);if(this.grab===null&&motion)this.drag*=Math.exp(-dt*1.1);
   hero.root.rotation.y=.2+this.spin-.74*reveal;
   this.pose(hero,tm,dt);
  }
  const target:Shot=[...SHOTS[view]];
  if(width<981&&!home)target[4]=.64;
  if(upright){target[4]=0;target[5]=home?height<700?.44:.34:.48;target[2]=home?height<700?6.9:5.8:5.1;target[3]=.87;}
  const a=motion?smooth((ms-this.moved)*.001/.77):1;
  this.current=target.map((v,i)=>this.from[i]!+(v-this.from[i]!)*a) as Shot;
  let [angle,y,rad,ty,ox,oy,fov,pz]=this.current;
  if(motion){
   // The pointer turns the view as much as it would on court.
   const aim=clamp((config.camera.sensitivity-.0005)/.0075)*100;
   angle+=.15*sin(tm*.5236)+this.mx*.004*aim;y+=.055*sin(tm*.86)+this.my*.003*aim*(config.camera.invertY?-1:1);rad+=.068*cos(tm*.75)+reveal*.24;
  }
  if(home&&aspect<1.37&&!upright)ox=.5;
  cam.position.set(-sin(angle)*rad,y,pz-cos(angle)*rad);cam.lookAt(0,ty,pz);cam.aspect=aspect;cam.fov=fov;cam.updateProjectionMatrix();
  // Shift the picture, so that the menu has the left side.
  cam.projectionMatrix.elements[8]=-ox;cam.projectionMatrix.elements[9]=-oy;cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  this.arena.move(tm,config.fx.trail);this.fly(tm);
  const w=Math.max(1,Math.round(this.canvas.width*.92)),h=Math.max(1,Math.round(this.canvas.height*.92));
  if(this.buffer.width!==w||this.buffer.height!==h)this.buffer.setSize(w,h);
  this.blur.uniforms.texel!.value.set(1/w,1/h);this.blur.uniforms.amount!.value=h/620*(SHOTS[view][2]>7?.32:1.16)*(1.75-.75*a);
  r.autoClear=true;r.setRenderTarget(this.buffer);r.render(this.back,cam);
  r.setRenderTarget(null);r.render(this.blurScene,this.blurCamera);
  r.autoClear=false;r.clearDepth();r.render(this.world,cam);
 }
}
