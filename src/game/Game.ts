import * as THREE from 'three';
import { config, type Difficulty, type TrainingMode } from './GameConfig';
import { GameLoop } from './GameLoop';
import { GameEvents } from './GameEvents';
import { stepMatchTick } from '../simulation/MatchTick';
import { placeSinglesPlayer, registerSinglesHit, setupSinglesServe, singlesBotIntent } from '../simulation/SinglesLifecycle';
import { emptyIntent, other, type PlayerIntent, type SeatId, type Side } from './types';
import { MatchRoster } from './MatchRoster';
import { installDevHooks, type DevRuntime } from './DevHooks';
import { InputManager } from '../core/InputManager';
import { createLocalRecordId } from '../core/localRecordId';
import type { TouchFrame, TouchInput } from '../core/TouchInput';
import { wrapAngle } from '../core/math';
import { mulberry32 } from '../core/rng';
import { AudioManager } from '../core/AudioManager';
import { COURT_VISUALS, CourtScene, type CourtVisualId } from '../court/CourtRegistry';
import { COURT } from '../court/CourtGeometry';
import { ShuttleController, type BodyCapsule } from '../shuttle/ShuttleController';
import { predictLanding, simulateUntil } from '../shuttle/ShuttlePhysics';
import { ShuttleView } from '../shuttle/ShuttleView';
import { loadCharacterTemplate } from '../player/CharacterLoader';
import { CHARACTERS, DEFAULT_ROSTER_PICKS, ROSTER, rosterCharacterId, rosterTeamPalette, type RosterPicks } from '../player/CharacterCatalog';
import { createSimulationFigure, type SimulationFigure as Figure } from '../simulation/SimulationFigure';
import { advanceSimulationFigure } from '../simulation/AdvanceFigure';
import { CharacterLoadMenu, type CharacterLoadStage } from '../ui/CharacterLoadMenu';
import { PlayerController } from '../player/PlayerController';
import { locoMode } from '../player/poses/Locomotion';
import { SquealDetector } from '../player/SquealDetector';
import { CameraController } from '../camera/CameraController';
import { AimRing, aimIsValid, moveCourtAim } from '../camera/AimRing';
import { serveKindForAim } from '../shots/ServeSystem';
import { MatchRules } from '../match/MatchRules';
import { RallyReferee } from '../match/RallyReferee';
import { MatchFlow, type SeatMatchResult } from '../match/MatchFlow';
import { BotBrain } from '../ai/BotBrain';
import { BotPerception } from '../ai/BotPerception';
import { difficultyParams } from '../ai/Difficulty';
import { Feeder, createFeederModel } from '../training/Feeder';
import { TrainingManager } from '../training/TrainingManager';
import { TrainingStats } from '../training/TrainingStats';
import { TargetZones, createTargetMarkers } from '../training/TargetZones';
import { MainMenu } from '../ui/MainMenu';
import { TouchPad } from '../ui/TouchPad';
import { PauseMenu } from '../ui/PauseMenu';
import { SettingsMenu } from '../ui/SettingsMenu';
import { GuestProfileMenu, type ProfileInventory } from '../ui/GuestProfileMenu';
import { GuestProfileSession } from '../profile/GuestProfileSession';
import { balanceFor, WardrobeStore } from '../wardrobe/WardrobeStore';
import { WardrobeLook } from '../wardrobe/WardrobeLook';
import { WardrobeMenu } from '../ui/WardrobeMenu';
import { MovementLesson } from '../training/MovementLesson';
import { AcademySession, AcademyTutorial } from '../training/AcademySession';
import { AcademyPanel } from '../ui/AcademyPanel';
import { inBox, serviceBox, type Box } from '../court/CourtGeometry';
import { ControlsScreen } from '../ui/ControlsScreen';
import { ResultScreen } from '../ui/ResultScreen';
import { HUD } from '../ui/HUD';
import { predictTimingCue } from '../ui/TimingCue';
import { DebugPanel } from '../ui/DebugPanel';
import { TuningPanel } from '../ui/TuningPanel';
import { HitboxDebugView } from '../ui/HitboxDebugView';
import { ShuttleIndicator } from '../fx/ShuttleIndicator';
import { ImpactMarker } from '../fx/ImpactMarker';
import { ShuttleTrail } from '../fx/ShuttleTrail';
import { RacketSwoosh } from '../fx/RacketSwoosh';
import { Particles } from '../fx/Particles';
import { cameraImpulse } from '../fx/CameraImpulse';
import { Feedback } from './Feedback';

type StartMode={kind:'match';difficulty:Difficulty;points:21|11}|{kind:'training';mode:TrainingMode;movementLesson?:boolean;academy?:'tutorial'|'sample'|'practice'|'official'};
type View='main'|'play'|'pause'|'settings'|'controls'|'result'|'modelLoad'|'profiles'|'academy'|'wardrobe';
const profileInventory:ProfileInventory={
 avatar:ROSTER,character:ROSTER,
 outfit:[{id:'default',label:'Bộ mặc định'}],
 court:Object.entries(COURT_VISUALS).map(([id,court])=>({id,label:court.name})),
};
const mid=(a:number,b:number)=>(a+b)*0.5;
const bound=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));

/** Main fixed-step application: menu, match, practice, swing, and rendering. */
export class Game {
 readonly scene=new THREE.Scene();
 private readonly courtScene:CourtScene;
 readonly camera=new THREE.PerspectiveCamera(config.camera.fov,1,0.1,200);
 readonly events=new GameEvents();
 readonly shuttle=new ShuttleController(this.events);
 readonly kai=new PlayerController('kai','near');
 readonly mai=new PlayerController('mai','far');
 readonly cam=new CameraController(this.camera);
 readonly input:InputManager;
 private touchInput:TouchInput|null=null;
 private touchSession=0;
 private practiceServeCourt:'right'|'left'='right';
 private practiceServeCall:'in'|'serveFault'|null=null;
 readonly runtime:DevRuntime={forceRun:false,freeCam:false};
 readonly aimPoint=new THREE.Vector3(0,0,-3);
 aimValid=false;
 private readonly rng=mulberry32(314159);
 private readonly figure:Partial<Record<Side,Figure>>={};
 private readonly bodies:BodyCapsule[]=[];
 private readonly audio=new AudioManager();
 private readonly shuttleView=new ShuttleView(this.shuttle);
 private readonly aimRing=new AimRing(this.scene);
 private readonly trail=new ShuttleTrail(this.scene);
 private readonly swoosh=new RacketSwoosh(this.scene);
 private readonly particles=new Particles(this.scene);
 private readonly squeal=new SquealDetector();
 private readonly hitDebug=new HitboxDebugView(this.scene);
 private readonly impact=new ImpactMarker(this.scene);
 private readonly prediction=new ImpactMarker(this.scene,0x56dfff,true);
 private readonly training=new TrainingManager(new Feeder({launch:(...args)=>{
  this.figure.near?.swing.clearBufferedStroke();this.shuttle.launch(...args);
 }},this.rng),new TrainingStats(),new TargetZones(),this.events,this.rng);
 private readonly feeder=createFeederModel();
 private readonly zones=createTargetMarkers(this.training.zones);
 private readonly ui=document.createElement('div');
 private readonly hud=new HUD(this.ui);
 private readonly pad?:TouchPad;
 private readonly indicator=new ShuttleIndicator(this.scene,this.ui);
 private readonly menu:MainMenu;
 private readonly pauseMenu:PauseMenu;
 private readonly characterLoadMenu:CharacterLoadMenu;
 private characterLoadStage:CharacterLoadStage='loading';
 private pendingStart:{mode:StartMode;lock:boolean;picks:RosterPicks;court?:CourtVisualId}|null=null;
 private figuresFor:RosterPicks|null=null;
 private loadingFiguresFor:RosterPicks|null=null;
 private failedFiguresFor:RosterPicks|null=null;
 private figureLoadVersion=0;
 private readonly rosterTemplates=new Map<string,Promise<THREE.Group>>();
 private readonly profiles=new GuestProfileSession();
 private readonly profileMenu:GuestProfileMenu;
 private readonly wardrobeStore=new WardrobeStore();
 private sectionBack:'main'|'profiles'='main';
 private readonly wardrobeMenu:WardrobeMenu;
 private wardrobeLook:{root:THREE.Object3D;look:WardrobeLook}|null=null;
 private readonly academyMenu:AcademyPanel;
 private readonly academyRun=new AcademySession();
 private tutorial:AcademyTutorial|null=null;
 private academyKind:'tutorial'|'sample'|'practice'|'official'|null=null;
 private academyNote='';
 private academyOwner:string|null=null;
 private academySampleTicks=0;
 private readonly lessonStand=new ImpactMarker(this.scene,0xffd23f);
 private readonly lessonAim=new ImpactMarker(this.scene,0x56dfff,true);
 private readonly lessonStatus=document.createElement('p');
 private movement:{owner:string;engine:MovementLesson;trial:number;wait:number;message:string}|null=null;
 private matchRecord:{profileId:string;id:string}|null=null;
 private readonly settingsMenu:SettingsMenu;
 private readonly controls:ControlsScreen;
 private readonly result:ResultScreen;
 private readonly debug=new DebugPanel(this.ui);
 private readonly tuning=new TuningPanel(this.ui);
 private readonly feedback:Feedback;
 private readonly loop:GameLoop;
 private view:View='main';
 private backView:View='main';
 private mode:StartMode={kind:'match',difficulty:'normal',points:21};
 private nextRoster:MatchRoster|null=null;
 private activeRoster:MatchRoster|null=null;
 private viewerSeatId:SeatId|null=null;
 private archivedResult:SeatMatchResult|null=null;
 private flow=new MatchFlow(new MatchRules(21),new RallyReferee(),this.events);
 private aiFar=new BotBrain('normal',this.rng);
 private aiNear=new BotBrain('normal',this.rng);
 private senseFar=new BotPerception(difficultyParams('normal'),this.rng,config.bot.rallyAssist.coarseReaction);
 private senseNear=new BotPerception(difficultyParams('normal'),this.rng);
 private autopilot=false;
 private hitStop=0;
 private time=0;
 private reactionTime=0;
 private showPrediction:boolean|null=null;
 private predictionT=0;
 private landing:THREE.Vector3|null=null;
 private lastTiming:number|null=null;
 private debugActive=false;
 private readonly intent=emptyIntent();
 private readonly courtAim=new THREE.Vector3(0,0,-3);

 private readonly pivot=new THREE.Vector3();
 private readonly shuttleRender=new THREE.Vector3();
 private testAim:THREE.Vector3|null=null;
 private virtual:{kind:'power'|'soft';remaining:number;first:boolean}|null=null;

 constructor(private canvas:HTMLCanvasElement,readonly renderer:THREE.WebGLRenderer,initial?:StartMode){
  this.courtScene=new CourtScene(this.scene,'jerry-outdoor');
  this.scene.add(this.shuttleView.root,this.feeder,this.zones);
  this.feeder.visible=false;this.zones.visible=false;
  this.training.active=false;
  this.input=new InputManager(canvas);
  document.getElementById('start-overlay')?.remove();
  document.body.append(this.ui);
  this.hud.pause.onclick=()=>{if(this.view==='play')this.doPause();};
  if(!initial&&matchMedia('(pointer: coarse)').matches){
   this.pad=new TouchPad(this.hud.el,()=>this.getTouchFrame(),()=>this.pauseTouch());
   this.setTouchInput(this.pad.input);
  }
  this.menu=new MainMenu(this.ui,{match:(difficulty,points,court,picks)=>{this.nextRoster=null;this.enter({kind:'match',difficulty,points},true,court,picks);},
   training:(mode,court,picks)=>this.enter({kind:'training',mode},true,court,picks),settings:()=>this.openSettings(),controls:()=>this.show('controls'),profiles:()=>this.show('profiles'),
   template:model=>this.template(model),
   account:()=>{const p=this.profiles.current().profile,wardrobe=this.wardrobeStore.open(p.id);return {name:p.name,balance:balanceFor(wardrobe),equipped:wardrobe.equipped};},
   academy:()=>{this.sectionBack='main';this.show('academy');},
   wardrobe:shop=>{this.sectionBack='main';this.wardrobeMenu.shop=shop;this.show('wardrobe');}});
  this.pauseMenu=new PauseMenu(this.ui,{resume:()=>this.resume(),settings:()=>this.openSettings(),menu:()=>this.show('main')});
  this.characterLoadMenu=new CharacterLoadMenu(this.ui,{retry:()=>{
   if(this.characterLoadStage==='failed'&&this.pendingStart)void this.loadFigures(this.pendingStart.picks);
  },enter:()=>this.finishCharacterLoad(),back:()=>this.backFromCharacterLoad()});
  this.settingsMenu=new SettingsMenu(this.ui,()=>this.show(this.backView),s=>{this.showPrediction=s.showLanding;this.audio.setVolume(s.volume);},this.profiles);
  this.profileMenu=new GuestProfileMenu(this.ui,this.profiles,()=>this.applyProfile(),()=>this.show('main'),
   ()=>this.enter({kind:'training',mode:'free',movementLesson:true},true,this.profileCourt()),profileInventory,
   ()=>{this.sectionBack='profiles';this.show('academy');},()=>{this.sectionBack='profiles';this.wardrobeMenu.shop=false;this.show('wardrobe');});
  this.wardrobeMenu=new WardrobeMenu(this.ui,this.wardrobeStore,{guest:()=>this.profiles.current().profile.id,
   name:()=>this.profiles.current().profile.name,back:()=>this.show(this.sectionBack),template:()=>this.template(CHARACTERS.kai.model)});
  this.academyMenu=new AcademyPanel(this.ui,{
   tutorial:()=>this.enterAcademy('tutorial'),sample:()=>this.enterAcademy('sample'),practice:()=>this.enterAcademy('practice'),
   official:()=>{this.academyRun.resetOfficial();this.enterAcademy('official');},next:()=>this.enterAcademy('official'),
   match:()=>this.enter({kind:'match',difficulty:'normal',points:21},true,this.profileCourt()),back:()=>this.show(this.sectionBack),
  });
  this.menu.setCourtDefault(this.profileCourt());
  this.menu.setCharacterDefault(this.profileCharacter());
  this.lessonStatus.setAttribute('role','status');this.lessonStatus.hidden=true;
  Object.assign(this.lessonStatus.style,{position:'absolute',left:'50%',top:'15%',transform:'translateX(-50%)',
   background:'#12213b',color:'#fff',padding:'8px 12px',zIndex:'12',pointerEvents:'none'});
  this.ui.append(this.lessonStatus);
  this.controls=new ControlsScreen(this.ui,()=>this.show('main'));
  this.result=new ResultScreen(this.ui,{rematch:()=>this.enter(this.mode,true,undefined,this.figuresFor??undefined),menu:()=>this.show('main')});
  this.feedback=new Feedback(this.events,{audio:this.audio,hitStop:sec=>{this.hitStop=Math.max(this.hitStop,sec);},
   shake:(pos,n)=>cameraImpulse(this.cam,pos,n),trail:c=>this.trail.tint(c),sparks:p=>this.particles.burst(p,'spark'),dust:p=>this.particles.burst(p,'dust')});
  this.kai.pos.set(0,0,3);this.mai.pos.set(0,0,-3);this.mai.facingYaw=Math.PI;
  this.cam.yaw=0;
  this.bindEvents();
  this.input.onPointerLockChange(locked=>{if(!this.touchInput&&!locked&&this.view==='play'&&!this.runtime.forceRun)this.doPause();});
  window.addEventListener('keydown',this.onKey);window.addEventListener('resize',this.resize);
  this.resize();
  this.loop=new GameLoop({fixedDt:()=>config.physics.fixedDt,maxFrameDt:()=>config.physics.maxFrameDt,
   step:dt=>this.step(dt),render:(a,dt)=>this.render(a,dt)});
  installDevHooks({shuttle:this.shuttle,events:this.events,runtime:this.runtime,camera:this.camera,
   kai:this.kai,mai:this.mai,cam:this.cam,teleportKai:(x,z)=>this.teleportKai(x,z),
   aim:()=>({point:this.aimPoint,valid:this.aimValid}),renderer:this.renderer,
   setRoster:data=>{const roster=new MatchRoster(data);this.nextRoster=roster;return roster;},
   setViewer:id=>this.setViewer(id),
   startRoster:()=>{if(this.nextRoster?.seats.length!==2)throw new Error('Only singles can start now');
    this.enter({kind:'match',difficulty:'normal',points:21},false);},
   rosterState:()=>({seats:this.activeRoster?.seats.map(s=>({...s,
    pos:this.player(s.side).pos.toArray(),fastestSmashKmh:this.flow.fastestSmashForSeat(s.id)}))??[],
    localControllerSeatId:this.activeRoster?.localControllerSeatId??null,viewerSeatId:this.viewerSeatId,
    scoreByTeam:this.activeRoster?Object.fromEntries(this.activeRoster.seats.map(s=>[s.teamId,this.flow.rules.score[s.side]])):null,
    serverTeam:this.activeRoster?.seatsOnSide(this.flow.rules.server)[0]?.teamId??null,
    lastHitterSeatId:this.shuttle.lastHitter?this.activeRoster?.seatsOnSide(this.shuttle.lastHitter)[0]?.id??null:null,
    archivedResult:this.archivedResult}),
   setScore:(n,f)=>{this.flow.rules.score.near=n;this.flow.rules.score.far=f;this.flow.beginServe();this.events.flush();},
   autoplayer:on=>{this.autopilot=on;if(on&&this.view==='main')this.enter(this.mode,false);},
   forceRun:on=>{if(on&&this.view==='main')this.enter(this.mode,false);},
   press:(kind,seconds)=>{this.virtual={kind,remaining:Math.max(0,seconds),first:true};},
   aimAt:(x,z)=>{this.testAim=new THREE.Vector3(x,0,z);},
   runSimulation:(seconds)=>{const dt=config.physics.fixedDt;for(let n=0;n<Math.ceil(seconds/dt);n++)this.step(dt);},
   matchState:()=>({flow:this.flow.state,score:{...this.flow.rules.score},server:this.flow.rules.server,ready:!!this.figure.near&&!!this.figure.far,view:this.view,
    debug:{ near:{state:this.figure.near?.swing.state,shot:this.figure.near?.swing.shot,face:this.figure.near?.swing.hitbox.curr.toArray(), plan:this.aiNear.debug.intercept?.toArray()},
      far:{state:this.figure.far?.swing.state,shot:this.figure.far?.swing.shot,face:this.figure.far?.swing.hitbox.curr.toArray(),plan:this.aiFar.debug.intercept?.toArray()} }}),
   drop:()=>{if(this.mode.kind==='match'&&this.flow.state==='serving'){this.flow.onServeOutcome('served');this.flow.referee.onHit(other(this.flow.rules.server));this.kai.restrictTo(null);this.mai.restrictTo(null);}},
  });
  void this.loadFigures({near:this.profileCharacter(),far:'mai'});
  if(initial)this.enter(initial,false);else this.show('main');
 }
 /** Begin the render/simulation loop. */
 start():void{this.loop.start();}
 /** Stop frame processing and remove this instance's UI and top-level listeners. */
 dispose():void{this.loop.stop();window.removeEventListener('keydown',this.onKey);window.removeEventListener('resize',this.resize);
  this.menu.dispose();this.pad?.dispose();this.courtScene.dispose();this.wardrobeLook?.look.dispose();this.wardrobeMenu.dispose();this.ui.remove();this.debug.dispose();this.tuning.dispose();this.hitDebug.dispose();}
 /** Place Kai in dev mode without sweeping a capsule across the court. */
 teleportKai(x:number,z:number):void{this.place(this.kai,x,z);}

 private bindEvents():void{
  this.events.on('serveReady',()=>{if(this.mode.kind==='match')this.setupServe();});
  this.events.on('shuttleHit',e=>{
   if(e.academyAttemptId!==undefined)this.academyRun.contact({attemptId:e.academyAttemptId,owner:e.owner,shot:e.shot,position:e.pos,errorMs:e.errorMs});
   if(this.tutorial?.step==='return'&&e.owner==='near'&&e.shot!=='serveLong'&&e.shot!=='serveShort'){
    this.tutorial.confirm('return');this.finishAcademy('Hướng dẫn hoàn tất. Bạn có thể vào trận đầu.');
   }
   const local=this.controlSide();if(local&&e.owner===other(local))this.figure[local]?.swing.clearBufferedStroke();
   this.landing=null;this.predictionT=0;
   if(this.mode.kind==='match')registerSinglesHit(this.singlesContext(),e);
   this.senseNear.onShuttleHit(this.shuttle.state,this.time);this.senseFar.onShuttleHit(this.shuttle.state,this.time);
   if(e.owner===local){this.hud.notifyHit(e.grade,e.errorMs,e.speed);this.lastTiming=e.errorMs;}
   this.impact.update(null);
  });
  this.events.on('swingMissed',e=>{
   if(e.owner===this.controlSide())this.hud.notifyMiss();
   const face=this.figure.near?.swing.hitbox.curr;
   if(e.academyAttemptId!==undefined&&face&&face.distanceTo(this.shuttle.state.pos)>config.swing.hitRadius)
    this.academyRun.unreachable(e.academyAttemptId,e.owner);
  });
  this.events.on('shuttleNet',()=>{if(this.mode.kind==='match')this.flow.onNet();});
  this.events.on('shuttleLanded',e=>{
   if(e.academyAttemptId!==undefined){
    const result=this.academyRun.landed(e.academyAttemptId,e.lastHitter,e.pos);
    if(result)this.finishAcademy('Lượt đã chấm.');
   }

   if(this.directTouchServeDrill()&&e.lastHitter==='near'){
    const referee=new RallyReferee();
    referee.beginRally('near',this.activeServiceTargetBox());
    this.practiceServeCall=referee.judgeLanded(e.pos,'near').call==='in'?'in':'serveFault';
   }
   if(this.tutorial?.step==='serve'&&e.lastHitter==='near'&&inBox(e.pos.x,e.pos.z,this.flow.rules.receiverBox(),config.shuttle.corkRadius)){
    this.tutorial.confirm('serve');this.training.setMode('free');
    this.serveTutorialReturn();
   }else if(this.tutorial?.step==='return'&&e.lastHitter==='far')this.serveTutorialReturn();
   this.clearHumanBuffer();this.landing=null;this.predictionT=0;
   this.impact.update(e.pos);
   if(this.mode.kind==='match')this.flow.onLanded(e.pos,e.lastHitter);
   else if(this.training.mode==='serve')this.resetPracticeServe();
  });
  this.events.on('shuttleBody',e=>{if(this.mode.kind==='match')this.flow.onBody(e.owner);});
  this.events.on('shuttleOutOfHall',()=>{if(this.mode.kind==='match')this.flow.onOutOfHall();});
  this.events.on('rallyEnded',e=>{this.hud.notifyCall(e.result.call);this.feedback.pointScored();this.reactionTime=0;});
  this.events.on('gameOver',e=>{
   if(e.seatResult)this.archivedResult=e.seatResult;
   const local=this.controlSide()??'near';
   if(this.mode.kind==='match'&&this.flow.state==='gameOver'&&this.matchRecord){
    const {profileId,id}=this.matchRecord;this.matchRecord=null;
    this.profiles.recordMatch(profileId,{id,for:this.flow.rules.score[local],against:this.flow.rules.score[other(local)]});
   }
   this.result.update({score:{...this.flow.rules.score},labels:this.rosterLabels(),fastestSmashKmh:Math.round(e.stats.fastestSmashKmh),
    winners:e.stats.winners[local],unforcedErrors:e.stats.errors[local],avgTimingMs:e.stats.avgTimingMs});
   this.show('result');if(this.input.pointerLocked)document.exitPointerLock();
  });
 }
 private show(view:View):void{
  if(view==='main'||view==='profiles'||view==='result'){this.movement?.engine.abort();this.movement=null;
   if(this.academyKind){this.academyRun.abort();this.academyKind=null;this.tutorial=null;this.events.tagAcademyAttempt(null);}
  }
  if(view!=='play'){this.lessonStand.group.visible=false;this.lessonAim.group.visible=false;this.lessonStatus.hidden=true;} else if(this.movement&&!this.movement.engine.snapshot().finished){this.lessonStand.group.visible=true;this.lessonAim.group.visible=true;}
  if(this.touchInput&&view!=='play'&&this.view==='play'){this.touchInput.clear();this.touchSession++;}
  this.view=view;this.flow.paused=view!=='play';
  if(view!=='play')this.pad?.reset();
  this.menu.hide();this.pauseMenu.hide();this.settingsMenu.hide();this.controls.hide();this.result.hide();this.hud.hide();
  this.characterLoadMenu.hide();this.profileMenu.hide();this.academyMenu.hide();this.wardrobeMenu.hide();
  if(view==='academy'){
   const owner=this.profiles.current().profile.id;
   if(owner!==this.academyOwner){this.academyOwner=owner;this.academyRun.resetOfficial();this.academyNote='';}
   this.academyMenu.update(this.academyRun.snapshot(),this.academyNote);this.academyMenu.show();}
  if(view==='wardrobe')this.wardrobeMenu.show();
  if(view==='profiles')this.profileMenu.show(); if(view==='main')this.menu.show();if(view==='pause')this.pauseMenu.show();if(view==='settings')this.settingsMenu.show();
  if(view==='controls')this.controls.show();if(view==='result')this.result.show();if(view==='play'){this.syncWardrobe();this.hud.show();}
  if(view==='modelLoad'){this.characterLoadMenu.update(this.characterLoadStage);this.characterLoadMenu.show();}
 }

 /** Opt the browser session into touch explicitly; ordinary desktop sessions never call this. */
 setTouchInput(input:TouchInput|null):void{
  this.touchInput?.clear();this.touchInput=input;input?.clear();this.touchSession++;
  if(input&&this.input.pointerLocked)document.exitPointerLock();
 }
 /** Snapshot the current legal touch context without advancing the simulation. */
 getTouchFrame():TouchFrame{
  const local=this.controlSide(),side=local??'near';
  let phase:TouchFrame['phase']='inactive';
  const figure=this.figure[side];
  if(this.view==='play'&&local&&figure){
   if(this.mode.kind==='training')phase=this.training.mode==='serve'&&figure.serve.state!=='done'?'serve':'rally';
   else if(this.flow.state==='serving')phase=this.flow.rules.server===side?'serve':'waiting';
   else phase=this.flow.state==='rally'?'rally':'waiting';
  }
  return {phase,session:this.touchSession,side,
   facingYaw:side===this.viewSide()?this.cam.yaw:side==='far'?Math.PI:0,courtAim:this.courtAim};
 }

 /** State of direct touch serve practice, independent of competitive service parity. */
 getPracticeServeCourt():{court:'right'|'left';selectable:boolean;receiverBox:Box;lastCall:'in'|'serveFault'|null}|null{
  if(this.view!=='play'||!this.directTouchServeDrill())return null;
  return {court:this.practiceServeCourt,selectable:this.figure.near?.serve.state==='holding'&&!this.shuttle.inPlay,
   receiverBox:this.activeServiceTargetBox(),lastCall:this.practiceServeCall};
 }
 /** Select a service box before tossing, without awarding a match point. */
 setPracticeServeCourt(court:'right'|'left'):boolean{
  const current=this.getPracticeServeCourt();
  if(!current?.selectable||(court!=='right'&&court!=='left'))return false;
  if(court===current.court)return true;
  this.practiceServeCourt=court;this.practiceServeCall=null;
  this.touchInput?.clear();this.touchSession++;
  this.placePracticeServer();this.resetPracticeServe();this.shuttle.hold(new THREE.Vector3(0,1,0));
  this.impact.update(null);
  return true;
 }
 /** Interrupt the opt-in touch match without generating a stroke on resume. */
 pauseTouch():void{if(this.touchInput&&this.view==='play')this.doPause();}
 private openSettings():void{this.backView=this.view==='pause'?'pause':'main';this.show('settings');}
 private doPause():void{this.input.state.clear();this.clearHumanBuffer();this.show('pause');if(this.input.pointerLocked)document.exitPointerLock();}
 private lock():void{
  void this.audio.unlock();
  if(this.touchInput)return;
  try { const locked=this.canvas.requestPointerLock() as Promise<void>|undefined;
   void locked?.catch(()=>{ /* embedded previews can still run the dev simulation */ });
  } catch { /* unsupported in this preview */ }
 }
 private resume():void{this.show('play');this.lock();}
 private enter(mode:StartMode,lock:boolean,court?:CourtVisualId,requested?:RosterPicks):void{
  const roster=mode.kind==='match'&&this.nextRoster?.seats.length===2?this.nextRoster:undefined;
  const picks=requested??{near:rosterCharacterId(roster?.seatsOnSide('near')[0]?.characterId,this.profileCharacter()),
   far:rosterCharacterId(roster?.seatsOnSide('far')[0]?.characterId,DEFAULT_ROSTER_PICKS.far)};
  if(this.characterLoadStage!=='ready'||!this.sameRoster(this.figuresFor,picks)){
   this.pendingStart={mode,lock,court,picks};this.show('modelLoad');
   if(!this.sameRoster(this.loadingFiguresFor,picks)&&!(this.characterLoadStage==='failed'&&this.sameRoster(this.failedFiguresFor,picks)))void this.loadFigures(picks);
   return;
  }
  this.movement?.engine.abort();this.movement=null;
  this.academyRun.abort();this.events.tagAcademyAttempt(null);this.academyKind=null;this.tutorial=null;
  this.lessonStand.update(null);this.lessonAim.update(null);this.lessonStatus.hidden=true;
  if(court)this.courtScene.switchTo(court);
  if(this.touchInput){this.touchInput.clear();this.touchSession++;}
  this.activeRoster=mode.kind==='match'&&this.nextRoster?.seats.length===2?this.nextRoster:null;
  this.viewerSeatId=this.activeRoster?.viewerSeatId??null;
  this.matchRecord=mode.kind==='match'?{profileId:this.profiles.current().profile.id,id:createLocalRecordId()}:null;
  this.practiceServeCourt='right';this.practiceServeCall=null;
  this.mode=mode;this.hitStop=0;this.lastTiming=null;this.testAim=null;this.virtual=null;
  this.courtAim.set(0,0,this.controlSide()==='far'?3:-3);this.cam.yaw=this.viewSide()==='far'?Math.PI:0;this.cam.pitch=-0.08;this.cam.resetAimHeight();this.runtime.freeCam=false;this.impact.update(null);this.feedback.reset();
  const t=mode.kind==='training';
  this.training.active=t;this.training.stats.reset();
  this.feeder.visible=t&&!mode.movementLesson;this.zones.visible=t&&!mode.movementLesson;
  if(this.figure.far)this.figure.far.root.visible=!t;
  this.flow=new MatchFlow(new MatchRules(mode.kind==='match'?mode.points:21),new RallyReferee(),this.events,this.activeRoster??undefined);
  this.show('play');
  if(mode.kind==='match'){
   this.aiFar=new BotBrain(mode.difficulty,this.rng,{rallyAssist:mode.difficulty==='normal'});this.senseFar=new BotPerception(difficultyParams(mode.difficulty),this.rng,
    mode.difficulty==='normal'?config.bot.rallyAssist.coarseReaction:undefined);
   this.aiNear=new BotBrain('normal',this.rng);this.senseNear=new BotPerception(difficultyParams('normal'),this.rng);
   this.flow.beginServe();this.events.flush();
  }else{
   this.place(this.kai,0,3);this.kai.restrictTo(null);this.kai.facingYaw=0;
   this.figure.near?.swing.reset();this.figure.near?.serve.reset();
   this.training.setMode(mode.mode);
   if(this.directTouchServeDrill())this.placePracticeServer();
   if(mode.mode==='serve')this.centerServeAim();
   this.shuttle.hold(new THREE.Vector3(0,1,0));
  }
  if(mode.kind==='training'&&mode.academy)this.startAcademy(mode.academy);
  if(mode.kind==='training'&&mode.movementLesson){
   this.movement={owner:this.profiles.current().profile.id,engine:new MovementLesson(),trial:0,wait:0,message:''};
   this.nextMovementTrial();
  }
  if(lock)this.lock();
 }
 private enterAcademy(kind:'tutorial'|'sample'|'practice'|'official'):void{
  this.enter({kind:'training',mode:'free',academy:kind},true,this.profileCourt());
 }
 private startAcademy(kind:'tutorial'|'sample'|'practice'|'official'):void{
  this.academyKind=kind;
  this.feeder.visible=false;this.zones.visible=false;
  if(kind==='tutorial'){
   this.tutorial=new AcademyTutorial();this.lessonStand.update(new THREE.Vector3(.95,0,3),.52);
   return;
  }
  this.lessonAim.update(new THREE.Vector3(-1.3,0,-4.15),.8);
  const id=this.academyRun.begin({mode:kind,owner:'near',shot:'halfSmash',
   target:{x:-1.3,z:-4.15,radius:.8},ticks:Math.round(5/config.physics.fixedDt)});
  this.events.tagAcademyAttempt(id);
  this.academySampleTicks=Math.round(2.5/config.physics.fixedDt);
  new Feeder(this.shuttle).feed('lift',new THREE.Vector3(this.kai.pos.x+.35,0,this.kai.pos.z-.45));
 }
 private serveTutorialReturn():void{
  new Feeder(this.shuttle).feed('lift',new THREE.Vector3(this.kai.pos.x+.35,0,this.kai.pos.z-.45));
 }
 private finishAcademy(note:string):void{
  this.academyKind=null;this.tutorial=null;this.events.tagAcademyAttempt(null);
  this.lessonStand.update(null);this.lessonAim.update(null);this.lessonStatus.hidden=true;
  this.academyNote=note;this.show('academy');
  if(this.input.pointerLocked)document.exitPointerLock();
 }
 private stepAcademy():void{
  const kind=this.academyKind;if(!kind)return;
  const touch=Boolean(this.touchInput),t=this.tutorial;
  let text='';
  if(t){
   if(t.step==='move'&&Math.hypot(this.kai.pos.x-.95,this.kai.pos.z-3)<=.52){
    t.confirm('move');this.lessonStand.update(null);this.lessonAim.update(new THREE.Vector3(-1.3,0,-4.15),.75);
   }
   if(t.step==='aim'&&Math.hypot(this.aimPoint.x+1.3,this.aimPoint.z+4.15)<=.75){
    t.confirm('aim');this.lessonAim.update(null);this.training.setMode('serve');this.resetPracticeServe();
   }
   if(t.step==='move')text=touch?'Kéo cần trái để vào vòng vàng.':'Dùng W/A/S/D để vào vòng vàng.';
   else if(t.step==='aim')text=touch?'Dùng vùng ngắm để đưa dấu ngắm vào vòng xanh.':'Rê chuột để đưa dấu ngắm vào vòng xanh.';
   else if(t.step==='serve')text=touch?'Chọn ô giao và chạm Giao cầu.':'Chọn ô giao và bấm chuột trái.';
   else if(t.step==='return')text=touch?'Đón cầu rồi chạm nút đánh.':'Đón cầu rồi bấm chuột phải hoặc trái.';
  }else if(kind==='sample'){
   text='Mẫu đường cầu · không tính lượt.';
   if(--this.academySampleTicks<=0){this.academyRun.abort();this.finishAcademy('Đã xem mẫu, không tính lượt.');return;}
  }else{
   if(this.academyRun.advance()){this.finishAcademy('Lượt đã chấm.');return;}
   text=touch?'Di chuyển đón cầu, ngắm vòng xanh và đánh.':'Đón cầu, ngắm vòng xanh rồi đánh đập.';
  }
  this.lessonStatus.hidden=false;if(this.lessonStatus.textContent!==text)this.lessonStatus.textContent=text;
 }
 private syncWardrobe():void{
  const local=this.controlSide(),root=local===null?undefined:this.figure[local]?.root;
  const canonical=root?.userData.characterId==='kai'?root:undefined;
  if(this.wardrobeLook&&this.wardrobeLook.root!==canonical){this.wardrobeLook.look.dispose();this.wardrobeLook=null;}
  if(!canonical)return;
  if(!this.wardrobeLook){
   const look=new WardrobeLook(canonical);
   if(!look.ready){look.dispose();return;}
   this.wardrobeLook={root:canonical,look};
  }
  this.wardrobeLook.look.apply(this.wardrobeStore.open(this.profiles.current().profile.id).equipped);
 }
 private profileCourt():CourtVisualId{
  const id=this.profiles.current().profile.appearance.court;
  return Object.hasOwn(COURT_VISUALS,id)?id as CourtVisualId:'jerry-outdoor';
 }
 private profileCharacter(){return rosterCharacterId(this.profiles.current().profile.appearance.character,'kai');}
 private applyProfile():void{
  this.settingsMenu.reloadProfile();this.menu.setCourtDefault(this.profileCourt());
  this.menu.setCharacterDefault(this.profileCharacter());
 }
 private nextMovementTrial():void{
  const lesson=this.movement;if(!lesson)return;
  const sign=lesson.trial%2===0?1:-1;
  const stand={x:sign*.8,z:3,radius:.57},aim={x:-sign*1.3,z:-4.15,radius:.7};
  lesson.trial=lesson.engine.begin({stand,aim,deadlineTicks:Math.round(3/config.physics.fixedDt)});
  this.lessonStand.update(new THREE.Vector3(stand.x,0,stand.z),stand.radius);
  this.lessonAim.update(new THREE.Vector3(aim.x,0,aim.z),aim.radius);
 }
 private stepMovementLesson():void{
  const lesson=this.movement;if(!lesson)return;
  const before=lesson.engine.snapshot();
  if(!before.finished){
   if(lesson.wait>0){
    if(--lesson.wait===0)this.nextMovementTrial();
   }else{
    const result=lesson.engine.step(lesson.trial,this.kai.pos,this.aimPoint);
    if(result){
     const after=lesson.engine.snapshot();
     lesson.message=result.outcome==='success'?'Đạt':result.outcome==='wrong-aim'?'Ngắm sai vùng':'Đến trễ';
     if(after.finished){
      const saved=this.profiles.recordMovementLesson(lesson.owner,lesson.engine);
      lesson.message='Hoàn thành '+after.correct+'/10 · '+after.stars+' sao'+(saved.warning?' · Chỉ dùng trong phiên này':'');
      this.lessonStand.update(null);this.lessonAim.update(null);
     }else lesson.wait=Math.round(.5/config.physics.fixedDt);
    }
   }
  }
  const left=lesson.engine.snapshot().remainingTicks;
  const prompt='Lượt '+lesson.trial+'/10 · Vào vòng vàng và ngắm vòng xanh · '+((left??0)*config.physics.fixedDt).toFixed(1)+' giây';
  const text=left===null?lesson.message:prompt;
  this.lessonStatus.hidden=false;
  if(this.lessonStatus.textContent!==text)this.lessonStatus.textContent=text;
 }
 private controlSide():Side|null{
  if(!this.activeRoster)return 'near';
  const id=this.activeRoster.localControllerSeatId;
  return id?this.activeRoster.seat(id)?.side??null:null;
 }
 private viewSide():Side{
  return (this.viewerSeatId&&this.activeRoster?.seat(this.viewerSeatId)?.side)||this.controlSide()||'near';
 }
 private setViewer(id:SeatId):void{
  if(!this.activeRoster?.seat(id))throw new Error('Unknown viewer seat');
  this.viewerSeatId=id;
  this.updateCameraAim();
 }
 private updateCameraAim():void{
  const side=this.viewSide(), sign=side==='near'?1:-1;
  const showAim=this.controlSide()===side;
  this.cam.yaw=(side==='far'?Math.PI:0)-(showAim?0.18*sign*this.courtAim.x/COURT.singlesHalfWidth:0);
  this.cam.pitch=showAim?-0.14+0.12*(-sign*this.courtAim.z/COURT.halfLength):-0.08;
 }
 private clearHumanBuffer():void{
  const side=this.controlSide();if(side)this.figure[side]?.swing.clearBufferedStroke();
 }
 private rosterLabels():Readonly<Record<Side,string>>|undefined{
  const a=this.activeRoster?.seatsOnSide('near')[0],b=this.activeRoster?.seatsOnSide('far')[0];
  if(a&&b)return{near:a.displayName,far:b.displayName};
  return this.figuresFor?{near:CHARACTERS[this.figuresFor.near].label,far:CHARACTERS[this.figuresFor.far].label}:undefined;
 }
 private player(side:Side):PlayerController{return side==='near'?this.kai:this.mai;}
 private singlesContext(){
  return {flow:this.flow,shuttle:this.shuttle,player:(s:Side)=>this.player(s),figure:(s:Side)=>this.figure[s]};
 }
 private place(player:PlayerController,x:number,z:number):void{
  placeSinglesPlayer(player,this.figure[player.side],x,z);
 }
 private setupServe():void{
  setupSinglesServe(this.singlesContext(),()=>{
   this.aiFar=new BotBrain(this.mode.kind==='match'?this.mode.difficulty:'normal',this.rng,
    {rallyAssist:this.mode.kind==='match'&&this.mode.difficulty==='normal'});
   this.aiNear=new BotBrain('normal',this.rng);
  },server=>{if(server===this.controlSide()&&!this.autopilot)this.centerServeAim();});
 }

 private directTouchServeDrill():boolean{
  return Boolean(this.touchInput&&this.mode.kind==='training'&&this.mode.mode==='serve'&&
   this.training.mode==='serve'&&!this.academyKind&&!this.movement);
 }
 private activeServiceTargetBox():Box{
  return this.directTouchServeDrill()?serviceBox('far',this.practiceServeCourt):this.flow.rules.receiverBox();
 }
 private placePracticeServer():void{
  const b=serviceBox('near',this.practiceServeCourt);
  this.kai.facingYaw=0;this.kai.restrictTo(b);
  this.place(this.kai,mid(b.minX,b.maxX),mid(b.minZ,b.maxZ));
 }
 private centerServeAim():void{
  const b=this.activeServiceTargetBox();this.courtAim.set(mid(b.minX,b.maxX),0,mid(b.minZ,b.maxZ));
 }
 private constrainServeAim(aim:THREE.Vector3):void{
  const b=this.activeServiceTargetBox(), m=config.serve.targetInset;
  aim.set(bound(aim.x,b.minX+m,b.maxX-m),0,bound(aim.z,b.minZ+m,b.maxZ-m));
 }
 private resetPracticeServe():void{this.figure.near?.serve.reset();this.figure.near?.swing.reset();
  if(this.mode.kind==='training'&&this.training.mode==='serve')this.centerServeAim();
 }
 private sameRoster(a:RosterPicks|null,b:RosterPicks):boolean{return a?.near===b.near&&a?.far===b.far;}
 private template(model:string):Promise<THREE.Group>{
  const cached=this.rosterTemplates.get(model);if(cached)return cached;
  const request=loadCharacterTemplate(model).catch(e=>{this.rosterTemplates.delete(model);throw e;});
  this.rosterTemplates.set(model,request);return request;
 }
 private discardFigure(figure:Figure):void{
  if(this.wardrobeLook?.root===figure.root){this.wardrobeLook.look.dispose();this.wardrobeLook=null;}
  this.scene.remove(figure.root);
  const materials=new Set<THREE.Material>();
  figure.root.traverse(node=>{if(node instanceof THREE.Mesh){const m=node.material;
    if(Array.isArray(m))m.forEach(x=>materials.add(x));else materials.add(m);}});
  for(const material of materials)material.dispose();
 }
 private async loadFigures(picks:RosterPicks):Promise<void>{
  const version=++this.figureLoadVersion;
  this.loadingFiguresFor=picks;this.characterLoadStage='loading';
  this.characterLoadMenu.update('loading');
  try{
   // Share loaded templates; neither seat swaps until both replacements are valid.
   const [nearTemplate,farTemplate]=await Promise.all([this.template(CHARACTERS[picks.near].model),this.template(CHARACTERS[picks.far].model)]);
   if(version!==this.figureLoadVersion)return;
   const [near,far]=await Promise.all([this.makeFigure('near',nearTemplate,picks.near),this.makeFigure('far',farTemplate,picks.far)]);
   if(version!==this.figureLoadVersion){this.discardFigure(near);this.discardFigure(far);return;}
   for(const old of Object.values(this.figure))if(old)this.discardFigure(old);
   this.figure.near=near;this.figure.far=far;this.figuresFor=picks;this.scene.add(near.root,far.root);
  }catch(e){
   if(version!==this.figureLoadVersion)return;
   console.error('Character load failed',e);
   this.failedFiguresFor=picks;this.loadingFiguresFor=null;this.characterLoadStage='failed';this.characterLoadMenu.update('failed');return;
  }
  this.failedFiguresFor=null;this.loadingFiguresFor=null;this.characterLoadStage='ready';this.characterLoadMenu.update('ready');
  // A real-browser start needs a new user gesture for pointer lock after an async load.
  if(this.view==='modelLoad'&&this.pendingStart&&!this.pendingStart.lock)this.finishCharacterLoad();
 }
 private finishCharacterLoad():void{
  const pending=this.pendingStart;
  if(!pending||this.characterLoadStage!=='ready'||!this.sameRoster(this.figuresFor,pending.picks))return;
  this.pendingStart=null;
  this.enter(pending.mode,pending.lock,pending.court,pending.picks);
 }
 private backFromCharacterLoad():void{
  this.pendingStart=null;this.show('main');
 }
 private async makeFigure(side:Side,template:THREE.Group,id:RosterPicks[Side]):Promise<Figure>{
  const figure=await createSimulationFigure(template,this.player(side),this.shuttle,this.events,this.rng,rosterTeamPalette(side));
  figure.root.userData.characterId=id;
  figure.root.visible=side==='near'||this.mode.kind==='match';
  return figure;
 }
 private readonly resize=():void=>{
  this.renderer.setSize(window.innerWidth,window.innerHeight,false);
  this.camera.aspect=window.innerWidth/window.innerHeight;this.camera.updateProjectionMatrix();
 };
 private readonly onKey=(e:KeyboardEvent):void=>{
  if(this.view==='play'&&(this.input.pointerLocked||this.runtime.forceRun)&&(e.code==='PageUp'||e.code==='PageDown')){
   e.preventDefault();if(!e.repeat&&!this.runtime.freeCam)this.cam.adjustAimHeight(e.code==='PageUp'?1:-1);return;
  }
  if(e.repeat)return;
  if(e.code==='F3'){e.preventDefault();this.debugActive=this.debug.toggle();this.tuning.setVisible(this.debugActive);this.hitDebug.setVisible(this.debugActive);return;}
  if(e.code==='Escape'&&this.view==='play'){
   if(this.academyKind){this.academyRun.abort();this.finishAcademy('Đã rời lượt, không tính.');}
   else this.doPause();return;
  }
  if(e.code==='Escape'&&this.view==='modelLoad'){this.backFromCharacterLoad();return;}
  if(e.code==='Escape'&&this.view==='wardrobe'){if(!this.wardrobeMenu.el.querySelector('dialog[open]'))this.wardrobeMenu.back();return;}
  if(this.view!=='play')return;
  if(this.flow.state==='interval')this.flow.skipInterval();
  if(this.mode.kind==='training'&&!this.movement&&!this.academyKind){
   const old=this.training.mode,stagedService=this.directTouchServeDrill();
   this.training.command(e.code,this.kai.pos);
   if(old!==this.training.mode){
    if(stagedService&&!this.directTouchServeDrill())this.kai.restrictTo(null);
    else if(!stagedService&&this.directTouchServeDrill())this.placePracticeServer();
   }
   if(old!==this.training.mode||e.code==='KeyR'){
    this.shuttle.hold(new THREE.Vector3(0,1,0));this.resetPracticeServe();this.impact.update(null);
   }
  }
 };
 private buildIntent(dt:number):PlayerIntent{

  if(this.touchInput){
   this.touchInput.sync(this.getTouchFrame());
   const target=this.touchInput.target();
   if(this.courtAim.x!==target.x||this.courtAim.z!==target.z){
    this.courtAim.set(target.x,0,target.z);this.updateCameraAim();
    this.touchInput.sync(this.getTouchFrame());
   }
   return this.touchInput.sampleIntent(this.intent);
  }
  const f=this.input.state.sampleFrame(this.cam.yaw,this.cam.pitch),i=this.intent;
  i.moveX=f.moveX;i.moveY=f.moveY;i.sprint=f.sprint;i.jumpPressed=f.jumpPressed;i.lungePressed=f.lungePressed;i.smashPressed=f.smashPressed;
  i.powerHeld=f.powerHeld;i.powerPressed=f.powerPressed;i.powerReleased=f.powerReleased;i.softHeld=f.softHeld;
  i.softPressed=f.softPressed;i.softReleased=f.softReleased;i.backHeld=f.backHeld;i.cancel=f.cancelActions;
  i.facingYaw=this.controlSide()===this.viewSide()?this.cam.yaw:this.controlSide()==='far'?Math.PI:0;

  i.aim.copy(this.courtAim);
  if(this.testAim)i.aim.copy(this.testAim);
  const v=this.virtual;
  if(v){i.cancel=false;const end=v.remaining<=0&&!v.first;
   if(v.kind==='power'){i.powerPressed=v.first;i.powerReleased=end;i.powerHeld=!end;}
   else{i.softPressed=v.first;i.softReleased=end;i.softHeld=!end;}
   v.first=false;v.remaining-=dt;if(end)this.virtual=null;
  }
  return i;
 }
 private bot(dt:number,side:Side,serving:boolean):PlayerIntent{
  const sense=side==='near'?this.senseNear:this.senseFar;
  const ai=side==='near'?this.aiNear:this.aiFar;
  return singlesBotIntent(this.singlesContext(),ai,sense,dt,side,serving);
 }
 private step(dt:number):void{
  if(this.view!=='play')return;
  const near=this.figure.near,far=this.figure.far;
  if(!near||(!far&&this.mode.kind==='match'))return;
  this.time+=dt;
  stepMatchTick(dt,{
   flow:this.flow,events:this.events,shuttle:this.shuttle,bodies:this.bodies,
   near:{player:this.kai,figure:near},far:far?{player:this.mai,figure:far}:undefined,
   practice:this.mode.kind==='training'?{update:(dt)=>this.training.update(dt,this.kai.pos),
    isServing:()=>this.training.mode==='serve',resetServe:()=>this.resetPracticeServe()}:undefined,
   autopilot:this.autopilot,controlSide:()=>this.controlSide(),buildIntent:dt=>this.buildIntent(dt),
   usesBot:side=>{const seat=this.activeRoster?.seatsOnSide(side)[0];return !seat||seat.inputSource==='bot';},
   bot:(dt,side,serving)=>this.bot(dt,side,serving),
   constrainServeAim:human=>{this.constrainServeAim(this.courtAim);this.constrainServeAim(human.aim);},
   advanceFigure:(pl,f,i,dt,server,waiting)=>this.advanceFigure(pl,f,i,dt,server,waiting),
   afterPhysics:(ni,fi,local)=>{
    this.aimPoint.copy(local==='far'?fi.aim:ni.aim);this.aimValid=local!==null&&aimIsValid(this.aimPoint,local);
    this.reactionTime+=dt;this.stepMovementLesson();
   },
  });
  this.stepAcademy();
 }
 private advanceFigure(pl:PlayerController,f:Figure,i:PlayerIntent,dt:number,server:Side|null,waiting:boolean):void{
  const human=pl.side===this.controlSide(),bot=!human||this.autopilot;
  advanceSimulationFigure(pl,f,i,{
   dt,time:this.time,reactionTime:this.reactionTime,rallyWinner:this.flow.lastResult?.winner??null,
   server,waiting,bot,assist:!bot&&(this.mode.kind==='training'||this.mode.difficulty==='easy')||Boolean(bot&&i.preferredShot),
   aimHeight:bot?undefined:this.cam.aimHeight,shuttle:this.shuttle,bodies:this.bodies,
   onGroundAction:human?()=>this.feedback.dust(pl.pos):undefined,
  });
  if(human){
   if(pl.landedThisStep)this.feedback.dust(pl.pos);
   const squeak=this.squeal.update(dt,pl.vel,pl.grounded);if(squeak!==null)this.feedback.squeak(squeak);
  }
 }
 private render(alpha:number,dt:number):void{
  // The full-screen menus have their own backdrop and fitting renderer.
  if(this.view==='main'||this.view==='wardrobe'||this.view==='settings'){
   this.loop.timeScale=0;this.indicator.hide();return;
  }
  this.hitStop=Math.max(0,this.hitStop-dt);
  this.loop.timeScale=this.view==='play'?(this.hitStop>0?0:this.flow.requestTimeScale()):0;
  if(!this.touchInput&&this.view==='play'&&!this.runtime.freeCam){
   const m=this.input.consumeMouseDelta();
   if(m.dx||m.dy){
    const sensitivity=config.camera.sensitivity/0.0022;
    const sign=this.controlSide()==='far'?-1:1;
    this.courtAim.multiplyScalar(sign);
    moveCourtAim(this.courtAim,m.dx*sensitivity,m.dy*sensitivity,config.camera.invertY);
    this.courtAim.multiplyScalar(sign);
    this.updateCameraAim();
   }
   this.cam.applyMouse(0,0,m.wheel);
  }
  for(const side of ['near','far'] as const){
   const pl=this.player(side),f=this.figure[side];
   if(f){f.root.position.lerpVectors(f.prev,pl.pos,alpha);f.root.rotation.y=f.yaw+wrapAngle(pl.facingYaw-f.yaw)*alpha;}
  }
  this.shuttleView.sync(alpha);
  const local=this.controlSide(),v=this.viewSide(),viewed=this.player(v);
  const controlled=this.player(local??v),a=local?this.figure[local]:undefined;
  if(!this.runtime.freeCam){
   this.pivot.copy(this.figure[v]?.root.position??viewed.pos);this.pivot.y+=config.camera.targetHeight;
   this.cam.update(dt,this.pivot,{sprinting:viewed.sprinting});
  }
  const play=this.view==='play',practice=this.mode.kind==='training',live=play&&this.shuttle.inPlay;
  if(play&&this.pad)this.pad.update(this.getTouchFrame());
  const labels=this.rosterLabels();this.courtScene.updateScore(this.flow.rules.score,practice,labels);
  this.aimRing.update(this.aimPoint,this.aimValid);this.aimRing.setVisible(play&&local!==null);
  this.shuttle.renderPosition(alpha,this.shuttleRender);this.trail.update(this.shuttleRender,live);
  if(a)this.swoosh.update(a.swing.hitbox.curr,play&&a.swing.state==='swinging');
  this.particles.update(dt);
  this.predictionT-=dt;
  if(this.predictionT<=0){
   this.predictionT=0.12;
   const landingDefault=this.shuttle.lastHitter===other(local??v)||practice||(this.mode.kind==='match'&&this.mode.difficulty==='easy');
   this.landing=live&&(this.showPrediction??landingDefault)?predictLanding(this.shuttle.state,config.shuttle)?.pos??null:null;
  }
  const receiveRadius=live&&this.shuttle.lastHitter===other(local??v)&&this.landing&&this.landing.z*((local??v)==='near'?1:-1)>0?config.swing.receiveLandingRadius:undefined;
  this.prediction.update(live?this.landing:null,receiveRadius);
  if(live)this.indicator.update(this.shuttleRender,this.camera);else this.indicator.hide();
  const swing=a?.swing.state, charging=a?.swing.chargeButton, buffered=a?.swing.bufferedButton;
  this.hud.aim(this.camera,a?.swing.hitbox.curr??controlled.pos,this.aimPoint,live&&!!charging&&this.aimValid);
  const canGuide=live&&Boolean(a?.swing.canAssistReceive(this.shuttle));
  const airSmash=Boolean(a?.swing.bufferedAirSmash||charging==='power'&&controlled.jump.jumped);
  const inReceiveZone=Boolean(receiveRadius&&this.landing&&Math.hypot(this.landing.x-controlled.pos.x,this.landing.z-controlled.pos.z)<=receiveRadius);
  const cue=live&&!this.shuttle.held&&this.shuttle.lastHitter===other(local??v)&&a?.action==='none'&&(swing==='ready'||swing==='charging')
   ?predictTimingCue({shuttle:this.shuttle.state,playerPos:controlled.pos,playerYaw:controlled.facingYaw,side:local??v,button:buffered??charging??'auto',horizontalScale:canGuide?config.swing.receiveHorizontalScale:1,useForwardContact:true,
    receiveFootZone:canGuide,playerVy:controlled.airborne?controlled.vel.y:undefined,airSmash})
   :null;
  const keyQueued=a?.swing.bufferedKeyboardSmash;
  const keyMode=keyQueued??(controlled.airborne?'air':'ground');
  const keyCue=live&&!charging&&a?.action==='none'&&swing==='ready'&&a.swing.canKeyboardSmash(this.shuttle)
   ?predictTimingCue({shuttle:this.shuttle.state,playerPos:controlled.pos,playerYaw:controlled.facingYaw,side:local??v,
    keyboardSmash:keyMode,playerVy:controlled.airborne?controlled.vel.y:undefined,
    jumpStartsAfter:keyQueued==='air'&&controlled.grounded?config.jump.startup:undefined})
   :null;
  this.hud.updateTiming(keyCue??cue,keyCue?'smash':charging==='power'?'power':charging==='soft'?'rightRelease':cue?.button==='power'?'leftClick':'soft',
   live&&Boolean(buffered),inReceiveZone&&(swing==='ready'||swing==='charging'));
  if(play)this.hud.update({points:this.mode.kind==='match'?this.mode.points:undefined,score:this.flow.rules.score,labels,server:this.flow.rules.server,stamina:controlled.stamina.value,
   flashT:controlled.stamina.flashT,aimHeight:this.cam.aimHeight,training:practice?this.training.stats.snapshot():undefined,
   interval:!practice&&this.flow.state==='interval',
   serveReady:!this.autopilot&&a?.serve.state==='holding'&&(practice?this.training.mode==='serve'
    :this.flow.state==='serving'&&this.flow.rules.server===local),
   serveKind:serveKindForAim(this.aimPoint.z)},dt);
  if(this.debugActive&&a){
   const ctx={localVel:a.local,speed:Math.hypot(a.local.x,a.local.z),grounded:controlled.grounded,vy:controlled.vel.y,
    landingT:controlled.timeSinceLanding,time:this.time,lunge:a.action};
   this.debug.update({fps:dt>0?1/dt:0,loco:locoMode(ctx),swing:a.swing.state,stamina:controlled.stamina.value,
    lastTiming:this.lastTiming,botPlan:this.aiFar.debug.plannedShot??null});
   const path:THREE.Vector3[]=[];
   if(live)simulateUntil(this.shuttle.state,config.shuttle,(pos,_vel,t)=>{if(Math.round(t*60)%4===0)path.push(pos.clone());return pos.y<=config.shuttle.corkRadius;},3,1/60);
   this.hitDebug.update(a.swing.hitbox.curr,this.bodies.map(b=>({a:b.a1,b:b.b1,radius:b.r})),path);
  }
  this.renderer.render(this.scene,this.camera);
 }
}
