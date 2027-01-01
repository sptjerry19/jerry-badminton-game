import * as THREE from 'three';
import { config, type Difficulty, type TrainingMode } from './GameConfig';
import { GameLoop } from './GameLoop';
import { GameEvents, type GameEventMap } from './GameEvents';
import { stepMatchTick } from '../simulation/MatchTick';
import { placeSinglesPlayer, registerSinglesHit, setupSinglesServe, singlesBotIntent } from '../simulation/SinglesLifecycle';
import { emptyIntent, other, type PlayerIntent, type SeatId, type Side } from './types';
import { MatchRoster } from './MatchRoster';
import { FigureRoster } from './FigureRoster';
import { installDevHooks, type DevRuntime } from './DevHooks';
import { InputManager } from '../core/InputManager';
import type { PadButton } from '../core/GamepadInput';
import { padText } from '../ui/padLabels';
import { PadControl } from '../ui/PadControl';
import { padCommand } from './padCommands';
import { createLocalRecordId } from '../core/localRecordId';
import type { TouchFrame, TouchInput } from '../core/TouchInput';
import { wrapAngle } from '../core/math';
import { mulberry32 } from '../core/rng';
import { AudioManager } from '../core/AudioManager';
import { COURT_VISUALS, CourtScene, type CourtVisualId } from '../court/CourtRegistry';
import { COURT, inDoubles } from '../court/CourtGeometry';
import { ShuttleController, type BodyCapsule } from '../shuttle/ShuttleController';
import { predictLanding, simulateUntil } from '../shuttle/ShuttlePhysics';
import { ShuttleView } from '../shuttle/ShuttleView';
import { CHARACTERS, DEFAULT_ROSTER_PICKS, ROSTER, rosterCharacterId, type RosterPicks } from '../player/CharacterCatalog';
import { createDoublesSeat, doublesBotIntent, registerDoublesHit, setupDoublesServe, stepDoublesTick, type DoublesContext } from '../simulation/DoublesTick';
import { DoublesTactics } from '../ai/DoublesTactics';
import { DoublesRules } from '../match/DoublesRules';
import { lobbyDoublesRoster, mainAndPartner, withPartners, type CourtPicks } from './DoublesLineup';
import { SeatMarkers } from '../fx/SeatMarkers';
import { TeamCalls } from '../ui/TeamCalls';
import type { SimulationFigure as Figure } from '../simulation/SimulationFigure';
import { advanceSimulationFigure } from '../simulation/AdvanceFigure';
import { endBoot } from '../ui/BootScreen';
import { CharacterLoadMenu } from '../ui/CharacterLoadMenu';
import { PlayerController } from '../player/PlayerController';
import { locoMode } from '../player/poses/Locomotion';
import { SquealDetector } from '../player/SquealDetector';
import { CameraController } from '../camera/CameraController';
import { AimRing, aimIsValid, moveCourtAim, shiftCourtAim } from '../camera/AimRing';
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
import { GameHub } from '../ui/GameHub';
import { MainMenu } from '../ui/MainMenu';
import { NightShell } from '../ui/NightShell';
import type { StageView } from '../ui/NightStage';
import { TouchPad } from '../ui/TouchPad';
import { PauseMenu } from '../ui/PauseMenu';
import { SettingsMenu } from '../ui/SettingsMenu';
import { GuestProfileMenu, type ProfileInventory } from '../ui/GuestProfileMenu';
import { GuestProfileSession } from '../profile/GuestProfileSession';
import { GuestProfileStore, isAccountProfile } from '../profile/GuestProfileStore';
import { accountProfileId, createSocial } from '../social';
import { localProgress } from '../social/localProgress';
import { balanceFor, WardrobeStore } from '../wardrobe/WardrobeStore';
import { WardrobeLook } from '../wardrobe/WardrobeLook';
import { WardrobeMenu } from '../ui/WardrobeMenu';
import { LessonDirector, type AcademyKind } from '../training/LessonDirector';
import { AcademySessions } from '../training/AcademyApi';
import { gameApi } from '../online/gameApi';
import { AcademyPanel } from '../ui/AcademyPanel';
import { serviceBox, type Box } from '../court/CourtGeometry';
import { ControlsScreen } from '../ui/ControlsScreen';
import { ResultScreen } from '../ui/ResultScreen';
import { HUD } from '../ui/HUD';
import { predictTimingCue } from '../ui/TimingCue';
import { DebugPanel } from '../ui/DebugPanel';
import { TuningPanel } from '../ui/TuningPanel';
import { PerfPanel } from '../ui/FrameMeter';
import { HitboxDebugView } from '../ui/HitboxDebugView';
import { ShuttleIndicator } from '../fx/ShuttleIndicator';
import { ImpactMarker } from '../fx/ImpactMarker';
import { ShuttleTrail } from '../fx/ShuttleTrail';
import { RacketSwoosh } from '../fx/RacketSwoosh';
import { Particles } from '../fx/Particles';
import { cameraImpulse } from '../fx/CameraImpulse';
import { Feedback, smashShown, type FeedbackHooks } from './Feedback';
import { OnlinePlay } from '../online/OnlinePlay';
import { replayProblemText } from '../online/texts';
import { readReplay, replayLineup, type Replay } from '../replay/Replay';
import { placeCamera } from '../replay/replayAngles';
import { ReplayPlayer } from '../replay/ReplayPlayer';
import { ReplayRecorder } from '../replay/ReplayRecorder';
import { MatchPresenter } from '../player/motion/MatchPresenter';
import { ReplayScreen } from '../ui/ReplayScreen';
import type { Outfit } from '../wardrobe/WardrobeCatalog';
import type { OnlineMatchStage } from '../online/OnlineMatch';
import { portraitView } from '../camera/portraitView';
import { highView } from '../camera/highView';
import { courtMove } from '../player/Movement';
import { holdLandscape } from '../ui/Fullscreen';
import { AssistControl, orderLabel } from '../assist/AssistControl';
import { assistAllowed, assistOffText, type AssistCase } from '../assist/assistRules';
import { feedIntent, onlineRoster, turnPair, turnSide } from '../online/seatView';
import type { RoomState } from '../net/LobbyProtocol';
import type { PlayerKey } from '../net/Protocol';

type StartMode={kind:'match';difficulty:Difficulty;points:21|11;doubles?:boolean}|{kind:'training';mode:TrainingMode;movementLesson?:boolean;academy?:AcademyKind};
type DoublesGame=DoublesContext&{readonly localId:SeatId|null};
type View='main'|'play'|'pause'|'settings'|'controls'|'result'|'modelLoad'|'profiles'|'academy'|'wardrobe'|'online'|'hub'|'replay';
const profileInventory:ProfileInventory={
 avatar:ROSTER,character:ROSTER,
 outfit:[{id:'default',label:'Bộ mặc định'}],
 court:Object.entries(COURT_VISUALS).map(([id,court])=>({id,label:court.name})),
};
/** Views of the Night Arena menus, and what the camera behind them frames. */
const STAGES:Partial<Record<View,StageView>>={main:'home',settings:'settings',controls:'settings',profiles:'profile',academy:'training',wardrobe:'kit',online:'online',hub:'social'};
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
 private readonly partners:Record<Side,PlayerController>={near:new PlayerController('kai','near'),far:new PlayerController('mai','far')};
 private doubles:DoublesGame|null=null;
 private readonly seatMarkers=new SeatMarkers(this.scene);
 readonly cam=new CameraController(this.camera);
 readonly input:InputManager;
 private touchInput:TouchInput|null=null;
 /** Game controllers; while one is in use, neither the mouse lock nor touch is needed. */
 private readonly gamepad:PadControl;
 /** A controller was just put down during play; the next click on court gives the mouse to the game. */
 private padPutDown=false;
 private touchSession=0;
 private practiceServeCourt:'right'|'left'='right';
 private practiceServeCall:'in'|'serveFault'|null=null;
 readonly runtime:DevRuntime={forceRun:false,freeCam:false};
 readonly aimPoint=new THREE.Vector3(0,0,-3);
 aimValid=false;
 private readonly rng=mulberry32(314159);
 private readonly roster=new FigureRoster({scene:this.scene,shuttle:this.shuttle,events:this.events,rng:this.rng,
  player:side=>this.player(side),partner:side=>this.partners[side],farVisible:()=>this.mode.kind==='match',
  beforeDiscard:root=>{if(this.wardrobeLook?.root===root){this.wardrobeLook.look.dispose();this.wardrobeLook=null;}},
  onStage:stage=>{
   this.characterLoadMenu.update(stage);
   // A real-browser start needs a new user gesture for pointer lock after an async load.
   if(stage==='ready'&&this.view==='modelLoad'&&this.pendingStart&&!this.pendingStart.lock)this.finishCharacterLoad();
  }});
 private readonly figure=this.roster.figures;
 private readonly bodies:BodyCapsule[]=[];
 private readonly audio=new AudioManager();
 private readonly shuttleView=new ShuttleView(this.shuttle);
 private readonly aimRing=new AimRing(this.scene);
 private readonly trail=new ShuttleTrail(this.scene);
 private readonly swoosh=new RacketSwoosh(this.scene);
 private readonly particles=new Particles(this.scene);
 private readonly still=matchMedia('(prefers-reduced-motion: reduce)');
 private readonly squeal=new SquealDetector();
 private readonly hitDebug=new HitboxDebugView(this.scene);
 private readonly impact=new ImpactMarker(this.scene);
 private readonly prediction=new ImpactMarker(this.scene,0x56dfff,true);
 private readonly training=new TrainingManager(new Feeder({launch:(...args)=>{
  this.figure.near?.swing.clearBufferedStroke();this.trail.clear();this.shuttle.launch(...args);
 }},this.rng),new TrainingStats(),new TargetZones(),this.events,this.rng);
 private readonly feeder=createFeederModel();
 private readonly zones=createTargetMarkers(this.training.zones);
 private readonly ui=document.createElement('div');
 private readonly hud=new HUD(this.ui);
 private readonly pad?:TouchPad;
 private readonly teamCalls=new TeamCalls(this.hud.el,call=>{
  const d=this.doubles;if(this.online.match)this.online.session.chat(call,'team');else if(d?.localId)d.tactics.call(d.localId,call);
 });
 private readonly indicator=new ShuttleIndicator(this.scene,this.ui);
 /** Arena, header and sounds that the menus share. */
 private readonly shell:NightShell;
 private readonly menu:MainMenu;
 private readonly pauseMenu:PauseMenu;
 private readonly characterLoadMenu:CharacterLoadMenu;
 private pendingStart:{mode:StartMode;lock:boolean;picks:CourtPicks;court?:CourtVisualId}|null=null;
 private readonly profileStore=new GuestProfileStore();
 private readonly profiles=new GuestProfileSession(this.profileStore);
 private readonly profileMenu:GuestProfileMenu;
 private readonly wardrobeStore=new WardrobeStore(undefined,()=>{this.progressSeen=this.progressKey();void this.social.economy.wear();});
 /** Jbam account, friends, messages and progress sync. The game never waits for it. */
 private readonly social=createSocial(localProgress(this.profileStore,this.wardrobeStore),this.wardrobeStore,()=>this.profiles.guestId);
 private readonly academySessions=new AcademySessions(gameApi(this.social.matches),()=>this.social.session.user?.id??null);
 /** Progress last shown, to tell news from the account apart from changes made here. */
 private progressSeen='';
 private sectionBack:'main'|'profiles'='main';
 private readonly wardrobeMenu:WardrobeMenu;
 private readonly fxPoint=new THREE.Vector3();
 private wardrobeLook:{root:THREE.Object3D;look:WardrobeLook}|null=null;
 private readonly academyMenu:AcademyPanel;
 private readonly lessons=new LessonDirector({scene:this.scene,shuttle:this.shuttle,events:this.events,
  learner:this.kai.pos,aim:this.aimPoint,usesTouch:()=>this.onTouch,reword:hint=>this.gamepad.names?padText(hint,this.gamepad.names):hint,leftHanded:()=>this.profiles.current().profile.settings.leftHanded,
  profileId:()=>this.profiles.current().profile.id,receiverBox:()=>this.flow.rules.receiverBox(),
  setTrainingMode:mode=>this.training.setMode(mode),resetPracticeServe:()=>this.resetPracticeServe(),
  prepareServe:court=>{this.training.setMode('serve');this.practiceServeCourt=court;this.placePracticeServer();this.resetPracticeServe();},
  stars:()=>this.profiles.current().profile.academy,
  rival:this.mai.pos,saving:()=>this.kai.lungeDive.state!=='none',prepareRival:({x,z})=>{
   this.mai.restrictTo(null);this.mai.facingYaw=Math.PI;this.place(this.mai,x,z);
   this.figure.far?.swing.reset();if(this.figure.far)this.figure.far.root.visible=true;
   this.aiFar=new BotBrain('normal',this.rng,{rallyAssist:true});
   this.senseFar=new BotPerception(difficultyParams('normal'),this.rng,config.bot.rallyAssist.coarseReaction);
  },
  beginOfficial:lesson=>this.academySessions.begin(lesson),
  recordLesson:(owner,lesson,run)=>{
   this.academySessions.finish(lesson,run.snapshot().correct);
   const {warning}=this.profiles.recordLesson(owner,lesson,run);this.progressSaved();return Boolean(warning);
  },
  showAcademy:()=>{this.show('academy');if(this.input.pointerLocked)document.exitPointerLock();}});
 private matchRecord:{profileId:string;id:string}|null=null;
 /** Recording of the match against bots that runs or was just played; kept until the next one or the lobby. */
 private recorder:ReplayRecorder|null=null;
 private readonly replayScreen=new ReplayScreen(this.ui,()=>this.watched?.done());
 /** The match that is watched again, and what it took the place of. */
 private watched:{player:ReplayPlayer;labels:Record<Side,string>;dressed:{side:Side;outfit:Outfit}|null;done:()=>void;
  before:{mode:StartMode;roster:MatchRoster|null;viewer:SeatId|null}}|null=null;
 private readonly settingsMenu:SettingsMenu;
 private readonly controls:ControlsScreen;
 private readonly result:ResultScreen;
 private readonly debug=new DebugPanel(this.ui);
 private readonly tuning=new TuningPanel(this.ui);
 private readonly perf=new PerfPanel(this.ui);
 private readonly feedback:Feedback;
 private readonly effects:FeedbackHooks;
 /** Rooms, connection and the running online match; offline play never touches it. */
 private readonly online:OnlinePlay;
 /** The lobby's screen for everything around online matches. */
 private readonly hub:GameHub;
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
 private senseNear=new BotPerception(difficultyParams('normal'),this.rng,config.bot.rallyAssist.coarseReaction);
 private autopilot=false;
 private readonly assist=new AssistControl();
 private moveAssist=false;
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
 private readonly cuePoint=new THREE.Vector3();
 private readonly shuttleRender=new THREE.Vector3();
 /** Draws the players' bodies over the poses of the simulation, which never reads them. `shown` is the match time of the last picture. */
 private readonly presenter=new MatchPresenter();
 private shown=0;
 private testAim:THREE.Vector3|null=null;
 private virtual:{kind:'power'|'soft';remaining:number;first:boolean}|null=null;

 constructor(private canvas:HTMLCanvasElement,readonly renderer:THREE.WebGLRenderer,initial?:StartMode){
  this.courtScene=new CourtScene(this.scene,'jerry-outdoor');
  this.scene.add(this.shuttleView.root,this.feeder,this.zones);
  this.feeder.visible=false;this.zones.visible=false;
  this.training.active=false;
  this.input=new InputManager(canvas);
  this.gamepad=new PadControl(this.ui,{inMenu:()=>this.view!=='play'||this.online.covered,command:button=>this.padPress(button),
   changed:labels=>{this.padPutDown=!labels&&this.view==='play';this.hud.setPad(labels);this.touchInput?.clear();},
   lost:()=>{if(this.view==='play'&&!this.online.match)this.doPause('Tay cầm đã ngắt kết nối. Nối lại rồi bấm một nút, hoặc bấm Tiếp tục để chơi bằng thiết bị khác.');}});
  document.getElementById('start-overlay')?.remove();
  document.body.append(this.ui);
  this.hud.pause.onclick=()=>{if(this.view==='play')this.doPause();};
  this.hud.view.onclick=()=>this.switchCamera();
  if(!initial&&matchMedia('(pointer: coarse)').matches){
   this.pad=new TouchPad(this.hud.el,()=>this.getTouchFrame(),()=>this.pauseTouch(),code=>this.practiceCommand(code),order=>{if(this.assisted)this.assist.order(order);});
   this.setTouchInput(this.pad.input);
  }
  this.shell=new NightShell(this.ui,{template:model=>this.roster.template(model),sound:kind=>void this.audio.ui(kind),setSound:sound=>this.settingsMenu.change({sound}),
   go:place=>{const here=this.view==='main';if(place==='settings'){if(this.view==='settings')this.leaveSettings();else this.openSettings();}else if(this.toLobby())this.menu.place(place,here);}});
  this.menu=new MainMenu(this.ui,this.shell,{social:this.social,joinRoom:code=>this.online.join(code),roomFor:()=>this.online.roomFor(),
   online:to=>{if(typeof to==='string')this.online.open(to);else this.online.quick(to);},
   hub:(...at)=>{this.menu.social.close();this.menu.social.moveTo(this.hub.el);this.hubAt=at;this.show('hub');},
   match:(difficulty,points,court,picks,doubles)=>{this.nextRoster=null;this.enter({kind:'match',difficulty,points,doubles},true,court,picks);},
   training:(mode,court,picks)=>this.enter({kind:'training',mode},true,court,picks),
   prepare:picks=>{if(!this.roster.isReady(picks))this.roster.request(picks);},
   // Reached from the sign-in form over the online menu, which would stay on top.
   profiles:()=>{if(this.toLobby())this.show('profiles');},
   account:()=>{const p=this.profiles.current().profile,wardrobe=this.wardrobeStore.open(p.id);return {name:p.name,avatar:p.appearance.avatar,balance:balanceFor(wardrobe),equipped:wardrobe.equipped};},
   academy:()=>{this.sectionBack='main';this.lessons.syncOwner();this.show('academy');},
   wardrobe:shop=>{this.sectionBack='main';this.wardrobeMenu.shop=shop;this.show('wardrobe');}});
  this.pauseMenu=new PauseMenu(this.ui,{resume:()=>this.resume(),settings:()=>this.openSettings(),menu:()=>{if(this.online.match)this.online.leave();else this.show('main');}});
  this.characterLoadMenu=new CharacterLoadMenu(this.ui,{retry:()=>{
   if(this.roster.stage==='failed'&&this.pendingStart)void this.roster.load(this.pendingStart.picks);
  },enter:()=>this.finishCharacterLoad(),back:()=>this.backFromCharacterLoad()});
  this.settingsMenu=new SettingsMenu(this.ui,{back:()=>this.leaveSettings(),controls:()=>this.show('controls'),toast:text=>this.shell.toast(text),
   test:()=>void this.audio.unlock().then(()=>this.audio.racketHit(40)),explain:(title,text)=>this.shell.tell(title,text),changed:s=>{
   this.showPrediction=s.showLanding;this.audio.setVolume(s.volume);this.audio.setMuted(!s.sound);this.audio.music.enable(s.music);this.shell.settings(s);
   this.perf.el.hidden=!s.showPerf;
   if(s.moveAssist!==this.moveAssist){this.moveAssist=s.moveAssist;this.assist.clear();holdLandscape(!s.moveAssist);}
   // Other sliders report every step of a drag; resizing the renderer for them would stutter.
   const graphics=s.graphics+s.fps;if(graphics!==this.appliedGraphics){this.appliedGraphics=graphics;this.applyGraphics();}}},this.profiles);
  this.profileMenu=new GuestProfileMenu(this.ui,this.profiles,()=>this.applyProfile(),()=>this.show('main'),
   ()=>this.enter({kind:'training',mode:'free',movementLesson:true},true,this.profileCourt()),profileInventory,
   ()=>{this.sectionBack='profiles';this.show('academy');},()=>{this.sectionBack='profiles';this.wardrobeMenu.shop=false;this.show('wardrobe');});
  this.wardrobeMenu=new WardrobeMenu(this.ui,this.wardrobeStore,{economy:this.social.economy,guest:()=>this.profiles.current().profile.id,
   name:()=>this.profiles.current().profile.name,back:()=>this.show(this.sectionBack),
   wear:outfit=>{const {character,court}=this.menu.choice();this.shell.dress(character,outfit,court);}});
  this.academyMenu=new AcademyPanel(this.ui,{
   tutorial:()=>this.enterAcademy('tutorial'),sample:()=>this.enterAcademy('sample'),practice:()=>this.enterAcademy('practice'),
   select:lesson=>{this.lessons.select(lesson);this.updateAcademy();},
   official:()=>{this.lessons.resetOfficial();this.enterAcademy('official');},next:()=>this.enterAcademy('official'),fix:()=>this.enterAcademy('fix'),
   match:()=>this.enter({kind:'match',difficulty:'normal',points:21},true,this.profileCourt()),back:()=>this.show(this.sectionBack),
  });
  this.menu.setCourtDefault(this.profileCourt());
  this.menu.setCharacterDefault(this.profileCharacter());
  this.ui.append(this.lessons.status);
  this.controls=new ControlsScreen(this.ui,()=>this.show('settings'));
  this.result=new ResultScreen(this.ui,{rematch:()=>this.enter(this.mode,true,undefined,this.roster.picks??undefined),menu:()=>this.show('main'),replay:()=>void this.replayLast()});
  this.effects={audio:this.audio,hitStop:sec=>{this.hitStop=Math.max(this.hitStop,sec);},
   shake:(pos,n)=>cameraImpulse(this.cam,pos,n),trail:c=>this.trail.tint(c),sparks:p=>this.particles.burst(p,'spark'),dust:p=>this.particles.burst(p,'dust'),
   confetti:p=>this.particles.burst(p,'confetti')};
  this.feedback=new Feedback(this.events,this.effects);
  this.kai.pos.set(0,0,3);this.mai.pos.set(0,0,-3);this.mai.facingYaw=Math.PI;
  this.cam.yaw=0;
  this.bindEvents();
  this.hud.lock.onclick=()=>this.lock();
  this.online=this.createOnline();
  this.hub=new GameHub(this.ui,this.social,{signIn:()=>this.menu.social.openAccount(),signedIn:()=>this.menu.social.close(),join:code=>this.online.join(code),
   back:()=>{this.showOnline('main');this.menu.focusHub();}});
  this.input.onPointerLockChange(locked=>{
   // Granted only after the match had gone or a notice had covered it.
   if(locked&&(this.view==='online'||this.view==='main'||this.online.covered)){document.exitPointerLock();return;}
   if(this.online.match&&this.online.covered)return;
   // Esc gives the mouse back by itself; while writing it closes the field, not the match.
   if(!locked&&this.online.typing){this.online.stopTyping();return;}
   if(!this.touchInput&&!locked&&this.view==='play'&&!this.runtime.forceRun)this.doPause();});
  // Without the lock the mouse cannot aim or strike, so a bot match must not run on. An online one cannot stop; its HUD offers the lock again.
  this.input.onPointerLockRefused(()=>{if(!this.touchInput&&!this.gamepad.active&&!this.online.match&&this.view==='play'&&!this.runtime.forceRun)
   this.doPause('Trình duyệt chưa cho khóa chuột. Đợi một giây rồi bấm Tiếp tục. Nếu vẫn lỗi, hãy cho phép khóa con trỏ trong cài đặt trang.');});
  window.addEventListener('keydown',this.onKey);window.addEventListener('resize',this.resize);
  window.addEventListener('pointerdown',this.onCourtClick);window.addEventListener('blur',this.onBlur);
  this.resize();
  this.loop=new GameLoop({fixedDt:()=>config.physics.fixedDt,maxFrameDt:()=>config.physics.maxFrameDt,
   step:dt=>this.step(dt),render:(a,dt)=>this.render(a,dt),poll:now=>this.gamepad.poll(now),maxFps:()=>config.graphics.fps});
  installDevHooks({shuttle:this.shuttle,events:this.events,runtime:this.runtime,camera:this.camera,
   kai:this.kai,mai:this.mai,cam:this.cam,teleportKai:(x,z)=>this.teleportKai(x,z),
   aim:()=>({point:this.aimPoint,valid:this.aimValid}),renderer:this.renderer,
   setRoster:data=>{const roster=new MatchRoster(data);this.nextRoster=roster;return roster;},
   setViewer:id=>this.setViewer(id),
   startRoster:()=>{if(!this.nextRoster)throw new Error('Set a roster first');
    this.enter({kind:'match',difficulty:'normal',points:21,doubles:this.nextRoster.seats.length===4},false);},
   rosterState:()=>({seats:this.activeRoster?.seats.map(s=>({...s,
    pos:(this.doubles?.seats.find(d=>d.id===s.id)?.player??this.player(s.side)).pos.toArray(),fastestSmashKmh:this.flow.fastestSmashForSeat(s.id)}))??[],
    localControllerSeatId:this.activeRoster?.localControllerSeatId??null,viewerSeatId:this.viewerSeatId,
    scoreByTeam:this.activeRoster?Object.fromEntries(this.activeRoster.seats.map(s=>[s.teamId,this.flow.rules.score[s.side]])):null,
    serverTeam:this.activeRoster?.seatsOnSide(this.flow.rules.server)[0]?.teamId??null,
    responsible:this.doubles?.tactics.responsible()??null,shuttleLog:this.doubles?.tactics.log??null,serverSeatId:this.doubles?.rules.serverSeat()??null,
    lastHitterSeatId:this.shuttle.lastHitterSeat??(this.shuttle.lastHitter?this.activeRoster?.seatsOnSide(this.shuttle.lastHitter)[0]?.id??null:null),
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
  this.social.session.subscribe(()=>this.followAccount());
  this.social.sync.subscribe(()=>this.followProgress());
  this.social.player.subscribe(()=>this.noteAccount());
  this.social.economy.subscribe(()=>this.followEconomy());
  this.social.realtime.onCounts(({messages})=>this.pauseMenu.setUnread(messages));
  this.social.sound.play=()=>this.audio.message();
  // Browsers let a page make sound only after a press; a member can get messages before any match has started.
  window.addEventListener('pointerup',()=>{if(this.social.session.user&&this.social.sound.on)void this.audio.unlock();});
  this.audio.wakeOn(window);
  // A stored sign-in is read at once, so the lobby opens on the member's profile; requests answer later.
  void this.social.start();
  // Staying signed out is no change, so nothing was told about it.
  this.followAccount();
  void this.roster.load({near:this.profileCharacter(),far:'mai'});
  if(initial)this.enter(initial,false);
  // A room link may have opened its own menu already.
  else if(this.view!=='online')this.show('main');
  if(initial||this.view==='online')requestAnimationFrame(endBoot);
 }
 /** Begin the render/simulation loop. */
 start():void{this.loop.start();}
 /** Stop frame processing and remove this instance's UI and top-level listeners. */
 dispose():void{this.loop.stop();this.audio.dispose();window.removeEventListener('keydown',this.onKey);window.removeEventListener('resize',this.resize);
  window.removeEventListener('pointerdown',this.onCourtClick);window.removeEventListener('blur',this.onBlur);this.gamepad.dispose();
  this.online.dispose();this.hub.dispose();this.social.dispose();this.menu.dispose();this.shell.dispose();this.pad?.dispose();this.courtScene.dispose();this.wardrobeLook?.look.dispose();this.ui.remove();this.debug.dispose();this.tuning.dispose();this.hitDebug.dispose();}
 /** Place Kai in dev mode without sweeping a capsule across the court. */
 teleportKai(x:number,z:number):void{this.place(this.kai,x,z);}

 private bindEvents():void{
  this.events.on('serveReady',()=>{if(this.mode.kind==='match')this.setupServe();});
  this.events.on('shuttleHit',e=>{
   this.lessons.onHit(e);
   const local=this.controlSide(),own=this.isLocalHit(e);
   // A partner's hit also cancels a stroke still waiting for that shuttle.
   if(local&&!own)this.figure[local]?.swing.clearBufferedStroke();
   this.landing=null;this.predictionT=0;
   if(this.doubles){
    registerDoublesHit(this.doubles,e,this.time);
   }else if(this.mode.kind==='match')registerSinglesHit(this.singlesContext(),e);
   this.senseNear.onShuttleHit(this.shuttle.state,this.time);this.senseFar.onShuttleHit(this.shuttle.state,this.time);
   if(own){this.hud.notifyHit(e.grade,e.errorMs,e.speed);this.lastTiming=e.errorMs;}
   this.impact.update(null);
  });
  this.events.on('swingMissed',e=>{
   if(this.isLocalHit(e))this.hud.notifyMiss();
   this.lessons.onMiss(e,this.figure.near?.swing.hitbox.curr);
  });
  this.events.on('shuttleNet',()=>{if(this.mode.kind==='match')this.flow.onNet();});
  this.events.on('shuttleUnderNet',e=>{if(this.mode.kind==='match')this.flow.onUnderNet(e.pos,e.lastHitter);});
  this.events.on('shuttleLanded',e=>{
   this.lessons.onAttemptLanded(e);
   if(this.directTouchServeDrill()&&e.lastHitter==='near'){
    const referee=new RallyReferee();
    referee.beginRally('near',this.activeServiceTargetBox());
    this.practiceServeCall=referee.judgeLanded(e.pos,'near').call==='in'?'in':'serveFault';
   }
   this.lessons.onTutorialLanded(e);
   this.clearHumanBuffer();this.landing=null;this.predictionT=0;
   this.impact.update(e.pos);
   if(this.mode.kind==='match')this.flow.onLanded(e.pos,e.lastHitter);
   else if(this.training.mode==='serve')this.resetPracticeServe();
  });
  this.events.on('shuttleBody',e=>{if(this.mode.kind==='match')this.flow.onBody(e.owner);});
  this.events.on('shuttleOutOfHall',()=>{if(this.mode.kind==='match')this.flow.onOutOfHall();});
  this.events.on('rallyEnded',e=>{this.doubles?.tactics.endRally();this.hud.notifyCall(e.result.fault??e.result.call);
   this.feedback.pointScored((this.doubles?.seats.map(s=>s.player)??[this.kai,this.mai]).filter(p=>p.side===e.result.winner).map(p=>p.pos));this.reactionTime=0;});
  this.events.on('gameOver',e=>{
   if(e.seatResult)this.archivedResult=e.seatResult;
   const local=this.controlSide()??'near';
   if(this.mode.kind==='match'&&this.flow.state==='gameOver'&&this.matchRecord){
    const {profileId,id}=this.matchRecord;this.matchRecord=null;
    this.profiles.recordMatch(profileId,{id,for:this.flow.rules.score[local],against:this.flow.rules.score[other(local)]});
    this.progressSaved();
   }
   this.result.update({score:{...this.flow.rules.score},labels:this.rosterLabels(),fastestSmashKmh:Math.round(e.stats.fastestSmashKmh),
    winners:e.stats.winners[local],unforcedErrors:e.stats.errors[local],avgTimingMs:e.stats.avgTimingMs},this.recorder!==null&&!this.recorder.lost);
   this.show('result');if(this.input.pointerLocked)document.exitPointerLock();
  });
 }
 /** A match or drill is on court, perhaps paused. */
 private get onCourt():boolean{return this.view==='play'||this.view==='replay'||this.view==='pause'||((this.view==='settings'||this.view==='controls')&&this.backView==='pause');}
 private followAccount():void{
  const {status,user}=this.social.session.state;
  if(status==='checking')return;
  this.noteAccount();
  this.online.account(user?.id??null,false);
  if(this.settleAccount())this.refreshView();
 }
 /** Keep the member's local profile under the name and picture of the game profile, or Jbam's name until that is known. */
 private noteAccount():void{
  const {user}=this.social.session,own=this.social.player.current;
  this.profiles.setAccount(user&&{id:accountProfileId(user.id),name:own?.name??user.name,avatar:own?.character??undefined});
 }
 /** Select the signed-in member's profile, or the guest's. A match keeps its figure, settings and owner, so this waits until it is left. */
 private settleAccount():boolean{
  if(this.onCourt||this.online.busy||!this.profiles.settle())return false;
  this.applyProfile();this.progressSeen=this.progressKey();
  return true;
 }
 private progressKey():string{
  const {id,academy,academyBest,recent}=this.profiles.current().profile,{purchased,equipped,coins}=this.wardrobeStore.open(id);
  return JSON.stringify([id,academy,academyBest,recent,purchased,equipped,coins]);
 }
 /** Progress was saved by play on this device; the account gets it in the background. */
 private progressSaved():void{this.progressSeen=this.progressKey();this.social.sync.changed();}
 private followProgress():void{
  const key=this.progressKey();
  if(key===this.progressSeen)return;
  this.progressSeen=key;this.refreshView();
 }
 /** Jbam told of coins, items or an outfit. The wardrobe takes them in by itself, so that a fitting is not lost. */
 private followEconomy():void{
  if(this.ui.dataset.view!=='wardrobe'){this.followProgress();return;}
  this.progressSeen=this.progressKey();this.wardrobeMenu.refresh();
 }
 /** Redraw the open screen after its profile or progress changed underneath. */
 private refreshView():void{
  const shown=this.ui.dataset.view;
  if(shown==='main')this.menu.show();
  else if(shown==='profiles')this.profileMenu.show();
  else if(shown==='wardrobe')this.wardrobeMenu.show();
  else if(shown==='academy')this.show('academy');
 }
 private createOnline():OnlinePlay{
  return new OnlinePlay({ui:this.ui,hud:this.hud.el,pause:this.pauseMenu.el.querySelector<HTMLElement>('.jb-card')!,social:this.social,choice:()=>this.menu.choice(),assisted:()=>this.moveAssist,
   load:(picks,court)=>this.loadCourt(picks,court),watch:(replay,done)=>this.watch(replay,done),
   stage:(room,seat)=>this.stageOnline(room,seat),show:view=>this.showOnline(view),
   lock:()=>{if(this.view==='play')this.lock();},
   unlock:()=>{this.input.state.clear();if(this.input.pointerLocked)document.exitPointerLock();},
   release:()=>{this.input.state.clear();if(this.touchInput){this.touchInput.clear();this.touchSession++;}},
   profileId:()=>this.profiles.current().profile.id,
   record:(id,match)=>{this.profiles.recordMatch(id,match);this.progressSaved();},
   openAccount:()=>this.menu.social.openAccount(),openFriends:()=>this.menu.social.toggle('friends'),
   closeDrawers:()=>this.menu.social.close(),drawerOpen:()=>this.menu.social.isOpen,
   notice:(title,text)=>this.menu.notice(title,text)});
 }
 private async loadCourt(picks:CourtPicks,court:CourtVisualId):Promise<boolean>{
  if(!this.roster.isReady(picks))await this.roster.load(picks);
  if(!this.roster.isReady(picks))return false;
  try{this.courtScene.switchTo(court);return true;}catch{return false;}
 }
 /** Write down the match against bots that is about to begin. */
 private record(points:21|11):void{
  const d=this.doubles,picks=this.roster.picks!,own=this.activeRoster?this.activeRoster.localControllerSeatId:'s1';
  const seats=d?.seats??(['near','far'] as const).map((side,n)=>({id:this.activeRoster?.seatsOnSide(side)[0]!.id??(['s1','s2'] as const)[n]!,player:this.player(side),figure:this.figure[side]!}));
  this.recorder=new ReplayRecorder({match:this.matchRecord!.id,points,court:this.courtScene.id!,tickRate:Math.round(1/config.physics.fixedDt),seats:seats.map(({id,player:{side}})=>{
   const seat=this.activeRoster?.seat(id),character=seat?rosterCharacterId(seat.characterId,'kai'):picks[side];
   return {id,team:seat?.teamId??(side==='near'?'A' as const:'B' as const),side,character,name:seat?.displayName??CHARACTERS[character].label,
    ...(id===own&&{outfit:{...this.wardrobeStore.open(this.matchRecord!.profileId).equipped}})};
  })},{events:this.events,flow:this.flow,shuttle:this.shuttle,seats:seats.map(({id,player,figure})=>({id,player,figure:figure as Figure})),
   serverSeat:()=>d?d.rules.serverSeat():seats.find(s=>s.player.side===this.flow.rules.server)!.id});
 }
 /** Watch the match of the result screen again. */
 private async replayLast():Promise<void>{
  try{
   const replay=readReplay(JSON.parse(this.recorder!.text()));
   if(!await this.loadCourt(replayLineup(replay).picks,replay.head.court))throw new Error('load');
   if(this.view==='result')this.watch(replay,()=>this.show('result'));
  }catch(error){this.result.say(replayProblemText(error));}
 }
 /** Show a match again. It is only drawn: no rules, record or progress take part. */
 private watch(replay:Replay,done:()=>void):void{
  void this.audio.unlock();
  const before={mode:this.mode,roster:this.activeRoster,viewer:this.viewerSeatId},{seats}=replayLineup(replay),doubles=seats.length>2;
  this.resetCourt({kind:'match',difficulty:'normal',points:replay.head.points,doubles},replay.roster);
  const stage=seats.map(({seat,main})=>({id:seat.id,player:main?this.player(seat.side):this.partners[seat.side],figure:(main?this.figure:this.roster.partners)[seat.side]!}));
  for(const {figure} of stage)figure.root.visible=true;
  const dressed=replay.head.seats.find(s=>s.outfit),names=(side:Side)=>replay.roster.seatsOnSide(side).map(s=>s.displayName).join(' · ');
  // The picture never stops for a hard hit here, and the camera stands still.
  const player=new ReplayPlayer(replay,{seats:stage,shuttle:this.shuttle,effects:{...this.effects,hitStop:undefined,shake:undefined}});
  this.watched={player,done,before,labels:{near:names('near'),far:names('far')},dressed:dressed?.outfit?{side:dressed.side,outfit:dressed.outfit}:null};
  // Left from play, or from the start of the page; watching has no use for them.
  this.aimRing.setVisible(false);this.prediction.update(null);this.swoosh.update(this.shuttleRender,false);
  this.trail.clear();this.replayScreen.open(replay,player);this.show('replay');
 }
 /** Put back what was there before the match was watched. */
 private endWatching():void{
  if(!this.watched)return;
  const {player,before}=this.watched;
  this.watched=null;player.dispose();this.replayScreen.close();this.camera.up.set(0,1,0);
  this.resetCourt(before.mode,before.roster);this.viewerSeatId=before.viewer;
  // The result is shown over the court it was played on.
  if(before.mode.kind==='match'&&before.mode.doubles&&before.roster)for(const f of Object.values(this.roster.partners))if(f)f.root.visible=true;
 }
 private presentPlayers(players:readonly (readonly [PlayerController,Figure|undefined])[],at:number):void{
  const dt=Math.max(0,Math.min(.05,at-this.shown));this.shown=at;
  this.presenter.frame(players,this.shuttle,this.shuttleRender,dt);
 }
 private renderReplay(dt:number):void{
  const {player,labels}=this.watched!,from=player.tick,alpha=player.frame(dt),{angle}=this.replayScreen;
  for(const {player:pl,figure:f} of player.seats){f.root.position.lerpVectors(f.prev,pl.pos,alpha);f.root.rotation.y=f.yaw+wrapAngle(pl.facingYaw-f.yaw)*alpha;}
  this.shuttleView.sync(alpha);this.shuttle.renderPosition(alpha,this.shuttleRender);
  this.presentPlayers(player.seats.map(s=>[s.player,s.figure] as const),(player.tick+alpha)*config.physics.fixedDt);
  // A jump leaves no streak across the court.
  if(player.jumped)this.trail.clear();
  if(player.tick!==from)this.trail.update(this.shuttleRender,this.shuttle.inPlay);
  this.particles.update(dt);
  this.courtScene.updateScore(player.scene.score,false,labels);
  this.renderer.localClippingEnabled=Boolean(angle.farEnd);this.courtScene.openFarEnd(Boolean(angle.farEnd));
  placeCamera(this.camera,angle);
  this.replayScreen.update();
  this.renderer.render(this.scene,this.camera);
 }
 private showOnline(view:'play'|'main'|'online'):void{
  if(view!=='play'&&this.input.pointerLocked)document.exitPointerLock();
  if(view==='online'){this.menu.social.moveTo(this.online.menu.el);this.show('online');return;}
  this.menu.social.close();this.menu.social.moveTo(null);
  if(view==='main'){this.activeRoster=null;this.viewerSeatId=null;}
  this.show(view);
 }
 /** Set the court up for an online match. The server decides it: nothing here moves, scores or reports by itself. */
 private stageOnline(room:RoomState,seat:SeatId):OnlineMatchStage{
  const roster=new MatchRoster(onlineRoster(room,seat)),{side}=roster.seat(seat)!,mode={kind:'match',difficulty:room.aimAssist??'normal',points:room.points,doubles:room.format==='doubles'} as const;
  this.resetCourt(mode,roster,room.court,side==='far');
  this.matchRecord=null;this.dropRecording();
  if(mode.doubles)this.setupDoubles(roster,mode);
  else this.flow=new MatchFlow(new MatchRules(room.points),new RallyReferee(),{emit(){}},roster);
  this.tellAssist(room.ranked);
  const at=(key:PlayerKey)=>this.doubles?this.doubles.seats.find(s=>s.id===key)!:{player:this.player(key as Side),figure:this.figure[key as Side]!};
  return {player:key=>at(key).player,figure:key=>at(key).figure,shuttle:this.shuttle,effects:this.effects,
   placed:server=>{if(server===(mode.doubles?seat:side))this.centerServeAim();this.impact.update(null);},
   struck:({own,grade,ms,speed})=>{
    this.landing=null;this.predictionT=0;this.impact.update(null);
    if(own){this.hud.notifyHit(grade,ms,speed);this.lastTiming=ms;}
   },
   missed:()=>this.hud.notifyMiss(),
   landed:pos=>{this.landing=null;this.predictionT=0;this.impact.update(pos);},
   called:call=>this.hud.notifyCall(call)};
 }
 /** Show what the online match has reached; returns the share of a tick to draw between. */
 private followOnline(dt:number):number|null{
  const alpha=this.online.frame(dt),match=this.online.match;
  if(!match)return null;
  const {rules}=this.flow,{score,server,phase}=match.scene;
  this.flow.state=phase;rules.server=server;rules.score.near=score.near;rules.score.far=score.far;
  return alpha??1;
 }
 /** Where the lobby opens the hub. */
 private hubAt:[sectionId?:string,params?:Record<string,string>]=[];
 private show(view:View):void{
  // The drawers were moved into the hub; anywhere else but online they belong to the lobby.
  if(this.view==='hub'&&view!=='hub'&&view!=='online'){this.menu.social.close();this.menu.social.moveTo(null);}
  if(view!=='play')this.online?.stopTyping();
  this.online?.session.setMenuOpen(view!=='play');
  if(view!=='replay')this.endWatching();
  if(view==='main')this.dropRecording();
  if(view==='main'||view==='profiles'||view==='result')this.lessons.abandon();
  this.lessons.setCourtVisible(view==='play');
  if(this.touchInput&&view!=='play'&&this.view==='play'){this.touchInput.clear();this.touchSession++;}
  this.view=this.ui.dataset.view=view;this.flow.paused=view!=='play';this.assist.clear();
  // Keys pressed on a menu stay latched, so drop them before the court reads input.
  if(view!=='play')this.pad?.reset();else this.input.state.clear();
  this.gamepad.clear();
  this.settleAccount();
  if(this.onCourt)this.social.realtime.pause();else this.social.realtime.resume();
  this.audio.music.play(!this.onCourt);
  if(view==='pause')this.social.realtime.refreshCounts();
  // A match may have paid, or another device may have bought something.
  if(view==='main'||view==='wardrobe')void this.social.economy.refresh();
  this.menu.hide(view==='online');this.pauseMenu.hide();this.settingsMenu.hide();this.controls.hide();this.result.hide();this.hud.hide();
  this.characterLoadMenu.hide();this.profileMenu.hide();this.academyMenu.hide();this.wardrobeMenu.hide();this.hub?.hide();
  if(view==='academy'){
   this.lessons.syncOwner();
   this.updateAcademy();this.academyMenu.show();}
  if(view==='wardrobe')this.wardrobeMenu.show();
  if(view==='hub')this.hub.show(...this.hubAt);
  if(view==='profiles')this.profileMenu.show(); if(view==='main')this.menu.show();if(view==='pause'){this.pauseMenu.setOnline(Boolean(this.online.match));this.pauseMenu.show();}if(view==='settings'){this.settingsMenu.lockAssist(this.assistCase().ranked?assistOffText({...this.assistCase(),setting:true}):null);this.settingsMenu.show();}
  if(view==='controls')this.controls.show();if(view==='result')this.result.show();if(view==='play'){this.syncWardrobe();this.hud.show();}if(view==='replay')this.syncWardrobe();
  if(view==='modelLoad'){this.characterLoadMenu.update(this.roster.stage);this.characterLoadMenu.show();}
  // The lobby frames its own screens.
  const stage=STAGES[view];
  if(!stage){this.shell.show(null);return;}
  const menu={main:this.menu,settings:this.settingsMenu,controls:this.controls,profiles:this.profileMenu,academy:this.academyMenu,wardrobe:this.wardrobeMenu,online:this.online?.menu,hub:this.hub}[view as 'main']!;
  this.shell.show(menu.el,view==='main'?this.menu.stage:stage,this.onCourt||view==='online');
 }

 /** Touch is there and no controller has taken its place. */
 private get onTouch():boolean{return Boolean(this.touchInput)&&!this.gamepad.active;}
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
   else if(this.flow.state==='serving')phase=this.localServes()?'serve':'waiting';
   else phase=this.flow.state==='rally'?'rally':'waiting';
  }
  return {phase,session:this.touchSession,side,
   facingYaw:side===this.viewSide()?this.cam.yaw:side==='far'?Math.PI:0,courtAim:this.courtAim,
   halfWidth:this.doubles?COURT.doublesHalfWidth:undefined};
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
 private updateAcademy():void{this.academyMenu.update(this.lessons.snapshot(),this.lessons.note,this.lessons.lesson,this.profiles.current().profile);}
 private openSettings():void{
  const from=this.view;
  // The list of controls belongs to the settings, which keep their own way back.
  if(from==='controls'){this.show('settings');return;}
  if(from==='online'&&!this.toLobby())return;
  this.backView=from==='pause'||from==='wardrobe'||from==='profiles'||from==='academy'||from==='hub'?from:'main';this.show('settings');
 }
 private leaveSettings():void{if(this.backView==='hub'){this.menu.social.moveTo(this.hub.el);this.hubAt=[];}this.show(this.backView);}
 /** Bring the lobby up from another menu. False while a room holds this player. */
 private toLobby():boolean{
  if(this.view==='online'){if(this.online.busy)return false;this.online.leave();}
  else if(this.view==='hub')this.showOnline('main');
  else if(this.view!=='main')this.show('main');
  return true;
 }
 private doPause(why=''):void{this.pauseMenu.explain(why);this.input.state.clear();this.clearHumanBuffer();this.show('pause');if(this.input.pointerLocked)document.exitPointerLock();}
 private lock():void{
  void this.audio.unlock();
  // A press on a controller may not lock the mouse, and playing with it needs no lock.
  if(this.touchInput||this.gamepad.active)return;
  try { const locked=this.canvas.requestPointerLock() as Promise<void>|undefined;
   void locked?.catch(()=>{ /* onPointerLockRefused pauses the match */ });
  } catch { /* unsupported in this preview */ }
 }
 private resume():void{this.show('play');this.lock();}
 private enter(mode:StartMode,lock:boolean,court?:CourtVisualId,requested?:CourtPicks):void{
  const doubles=mode.kind==='match'&&Boolean(mode.doubles);
  let roster=mode.kind==='match'&&this.nextRoster?.seats.length===(doubles?4:2)?this.nextRoster:undefined;
  let picks:CourtPicks=requested??{near:rosterCharacterId(roster?.seatsOnSide('near')[0]?.characterId,this.profileCharacter()),
   far:rosterCharacterId(roster?.seatsOnSide('far')[0]?.characterId,DEFAULT_ROSTER_PICKS.far)};
  if(doubles){
   if(roster){
    const [near,mate]=mainAndPartner(roster,'near'),[far,rival]=mainAndPartner(roster,'far');
    picks={near:near.characterId,far:far.characterId,partners:{near:mate.characterId,far:rival.characterId}};
   }else{
    picks=withPartners(picks);roster=lobbyDoublesRoster(picks);
   }
  }
  if(!this.roster.isReady(picks)){
   this.pendingStart={mode,lock,court,picks};this.show('modelLoad');
   this.roster.request(picks);
   return;
  }
  if(court&&!this.openCourt(court))return;
  this.resetCourt(mode,roster??null,court);
  this.matchRecord=mode.kind==='match'?{profileId:this.profiles.current().profile.id,id:createLocalRecordId()}:null;
  if(mode.kind==='match'&&doubles&&roster)this.setupDoubles(roster,mode);
  else this.flow=new MatchFlow(new MatchRules(mode.kind==='match'?mode.points:21),new RallyReferee(),this.events,this.activeRoster??undefined);
  this.show('play');
  this.dropRecording();
  if(mode.kind==='match'){
   this.aiFar=new BotBrain(mode.difficulty,this.rng,{rallyAssist:mode.difficulty==='normal'});this.senseFar=new BotPerception(difficultyParams(mode.difficulty),this.rng,
    mode.difficulty==='normal'?config.bot.rallyAssist.coarseReaction:undefined);
   this.aiNear=new BotBrain('normal',this.rng,{rallyAssist:true});this.senseNear=new BotPerception(difficultyParams('normal'),this.rng,config.bot.rallyAssist.coarseReaction);
   this.record(mode.points);
   this.flow.beginServe();this.events.flush();
  }else{
   this.place(this.kai,0,3);this.kai.restrictTo(null);this.kai.facingYaw=0;
   this.figure.near?.swing.reset();this.figure.near?.serve.reset();
   this.training.setMode(mode.mode);
   if(this.directTouchServeDrill())this.placePracticeServer();
   if(mode.mode==='serve')this.centerServeAim();
   this.shuttle.hold(new THREE.Vector3(0,1,0));
  }
  if(mode.kind==='training'&&mode.academy){
   this.feeder.visible=false;this.zones.visible=false;this.lessons.startAcademy(mode.academy);
  }
  if(mode.kind==='training'&&mode.movementLesson)this.lessons.startMovement();
  this.tellAssist();
  if(lock)this.lock();
 }
 /** Build the chosen court before anything else changes. One that fails leaves the old court up and the player in the lobby, told what to do. */
 private openCourt(court:CourtVisualId):boolean{
  try{this.courtScene.switchTo(court);return true;}
  catch(error){
   console.error('Court failed to open',error);
   this.show('main');
   this.menu.notice('Chưa vào được sân','Không mở được sân '+COURT_VISUALS[court].name+'. Bấm Vào sân để thử lại, hoặc chọn sân khác.');
   return false;
  }
 }
 /** Put everything on court back to the start of a session of this kind, before its flow begins. `farCamera`: seen from the end with the scoreboard. */
 private resetCourt(mode:StartMode,roster:MatchRoster|null,court?:CourtVisualId,farCamera=false):void{
  this.lessons.reset();this.hud.clearNotice();this.assist.clear();
  this.kai.stamina.reset();this.mai.stamina.reset();
  if(court)this.courtScene.switchTo(court);
  this.renderer.localClippingEnabled=farCamera;this.courtScene.openFarEnd(farCamera);
  this.applyGraphics();
  if(this.touchInput){this.touchInput.clear();this.touchSession++;}
  this.activeRoster=roster;
  this.viewerSeatId=roster?.viewerSeatId??null;
  this.practiceServeCourt='right';this.practiceServeCall=null;
  this.mode=mode;this.hitStop=0;this.lastTiming=null;this.testAim=null;this.virtual=null;
  this.courtAim.set(0,0,this.controlSide()==='far'?3:-3);this.cam.yaw=this.viewSide()==='far'?Math.PI:0;this.cam.pitch=-0.08;this.cam.resetAimHeight();this.runtime.freeCam=false;this.impact.update(null);this.feedback.reset();
  const t=mode.kind==='training';
  this.training.active=t;this.training.stats.reset();
  this.feeder.visible=t&&!mode.movementLesson;this.zones.visible=t&&!mode.movementLesson;
  if(this.figure.far)this.figure.far.root.visible=!t;
  this.leaveDoubles();
 }
 private enterAcademy(kind:AcademyKind):void{
  this.enter({kind:'training',mode:'free',academy:kind},true,this.profileCourt());
 }
 /** Give all four seats a player and a figure; the local seat keeps the side's main one, so input, HUD and aim work as in singles. */
 private setupDoubles(roster:MatchRoster,mode:Extract<StartMode,{kind:'match'}>):void{
  const lineup=(['near','far'] as const).flatMap(side=>{
   const [main,partner]=mainAndPartner(roster,side);
   return [{id:main.id,player:this.player(side),figure:this.figure[side]!},{id:partner.id,player:this.partners[side],figure:this.roster.partners[side]!}];
  });
  const seats=lineup.map(({id,player,figure})=>{
   player.seatId=id;player.stamina.reset();figure.root.visible=true;
   return createDoublesSeat(player,figure,mode.difficulty,this.rng);
  });
  const rules=new DoublesRules(mode.points,roster,roster.seatsOnSide('near')[0]!.id,roster.seatsOnSide('far')[0]!.id);
  this.flow=new MatchFlow(rules,new RallyReferee(),this.events,roster);
  this.doubles={flow:this.flow,rules,shuttle:this.shuttle,tactics:new DoublesTactics(seats),seats,localId:roster.localControllerSeatId};
  this.seatMarkers.prepare(this.renderer,this.camera,seats.map(s=>s.figure.root));
 }
 private leaveDoubles():void{
  this.doubles=null;this.kai.seatId=this.mai.seatId=undefined;
  this.seatMarkers.clear();this.teamCalls.update(false,null,null);
  for(const figure of Object.values(this.roster.partners))if(figure)figure.root.visible=false;
 }
 private dropRecording():void{this.recorder?.stop();this.recorder=null;}
 private syncWardrobe():void{
  const local=this.watched?this.watched.dressed?.side??null:this.controlSide(),root=local===null?undefined:this.figure[local]?.root;
  if(this.wardrobeLook&&this.wardrobeLook.root!==root){this.wardrobeLook.look.dispose();this.wardrobeLook=null;}
  if(!root)return;
  if(!this.wardrobeLook){
   const look=new WardrobeLook(root);
   if(!look.ready){look.dispose();return;}
   this.wardrobeLook={root,look};
  }
  // In a replay the saved outfit of the one who watches, not what they wear now.
  const outfit=this.watched?.dressed?.outfit??this.wardrobeStore.open(this.profiles.current().profile.id).equipped;
  this.wardrobeLook.look.apply(outfit);this.trail.wear(outfit.trail);
 }
 private profileCourt():CourtVisualId{
  const id=this.profiles.current().profile.appearance.court;
  return Object.hasOwn(COURT_VISUALS,id)?id as CourtVisualId:'jerry-outdoor';
 }
 private profileCharacter(){return rosterCharacterId(this.profiles.current().profile.appearance.character,'kai');}
 private applyProfile():void{
  this.settingsMenu.reloadProfile();this.menu.setCourtDefault(this.profileCourt());
  this.menu.setCharacterDefault(this.profileCharacter());
  // The lobby dresses the stage only while it is open itself.
  if(this.view==='profiles')this.shell.dress(this.profileCharacter(),this.wardrobeStore.open(this.profiles.current().profile.id).equipped,this.profileCourt());
 }
 private controlSide():Side|null{
  if(!this.activeRoster)return 'near';
  const id=this.activeRoster.localControllerSeatId;
  return id?this.activeRoster.seat(id)?.side??null:null;
 }
 /** Whether the locally controlled player struck; a doubles partner shares the side but not the seat. */
 private isLocalHit(e:{owner:Side;seatId?:SeatId}):boolean{
  return e.owner===this.controlSide()&&(!this.doubles||e.seatId===this.doubles.localId);
 }
 private localServes():boolean{
  return this.flow.state==='serving'&&(this.doubles?this.servingSeat(this.doubles)===this.doubles.localId:this.flow.rules.server===this.controlSide());
 }
 /** Online the server tells who serves; the rules here only keep its score. */
 private servingSeat(d:DoublesGame):SeatId|null{const {match}=this.online;return match?match.scene.serverSeat??null:d.rules.serverSeat();}
 private viewSide():Side{
  return (this.viewerSeatId&&this.activeRoster?.seat(this.viewerSeatId)?.side)||this.controlSide()||'near';
 }
 private setViewer(id:SeatId):void{
  if(!this.activeRoster?.seat(id))throw new Error('Unknown viewer seat');
  this.viewerSeatId=id;
  this.updateCameraAim();
 }
 /** Move the aim as the player sees the court, from either side. */
 private shiftAim(move:(aim:THREE.Vector3)=>void):void{
  const sign=this.controlSide()==='far'?-1:1;
  this.courtAim.multiplyScalar(sign);move(this.courtAim);this.courtAim.multiplyScalar(sign);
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
  const names=(side:Side)=>this.activeRoster!.seatsOnSide(side).map(s=>s.displayName).join(' · ');
  if(this.activeRoster)return{near:names('near'),far:names('far')};
  const picks=this.roster.picks;
  return picks?{near:CHARACTERS[picks.near].label,far:CHARACTERS[picks.far].label}:undefined;
 }
 private player(side:Side):PlayerController{return side==='near'?this.kai:this.mai;}
 private singlesContext(){
  return {flow:this.flow,shuttle:this.shuttle,player:(s:Side)=>this.player(s),figure:(s:Side)=>this.figure[s]};
 }
 private place(player:PlayerController,x:number,z:number):void{
  placeSinglesPlayer(player,this.figure[player.side],x,z);
 }
 private setupServe():void{
  if(this.doubles){
   setupDoublesServe(this.doubles);if(this.localServes()&&!this.autopilot)this.centerServeAim();
   return;
  }
  setupSinglesServe(this.singlesContext(),()=>{
   this.aiFar=new BotBrain(this.mode.kind==='match'?this.mode.difficulty:'normal',this.rng,
    {rallyAssist:this.mode.kind==='match'&&this.mode.difficulty==='normal'});
   this.aiNear=new BotBrain('normal',this.rng,{rallyAssist:true});
  },server=>{if(server===this.controlSide()&&!this.autopilot)this.centerServeAim();});
 }

 private directTouchServeDrill():boolean{
  return Boolean(this.touchInput&&this.mode.kind==='training'&&this.mode.mode==='serve'&&
   this.training.mode==='serve'&&!this.lessons.active);
 }
 private activeServiceTargetBox():Box{
  return this.directTouchServeDrill()||this.lessons.serveCourt?serviceBox('far',this.practiceServeCourt):this.flow.rules.receiverBox();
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
 private finishCharacterLoad():void{
  const pending=this.pendingStart;
  if(!pending||!this.roster.isReady(pending.picks))return;
  this.pendingStart=null;
  this.enter(pending.mode,pending.lock,pending.court,pending.picks);
 }
 private backFromCharacterLoad():void{
  this.pendingStart=null;this.show('main');
 }
 private appliedGraphics='';
 /** Apply the chosen preset to the renderer and the current court. */
 private applyGraphics():void{
  const {shadows,spectators}=config.graphics.presets[config.graphics.preset];
  this.courtScene.root.traverse(o=>{
   if(o instanceof THREE.DirectionalLight)o.castShadow=shadows;
   else if(o.name==='Spectators')o.visible=spectators;
  });
  this.resize();this.perf.meter.reset();
 }
 private readonly resize=():void=>{
  this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,config.graphics.presets[config.graphics.preset].pixelRatio));
  this.renderer.setSize(window.innerWidth,window.innerHeight,false);
  this.camera.aspect=window.innerWidth/window.innerHeight;this.camera.updateProjectionMatrix();
 };
 private readonly onKey=(e:KeyboardEvent):void=>{
  if(this.view==='play'&&!this.online.match&&(this.input.pointerLocked||this.runtime.forceRun)&&(e.code==='PageUp'||e.code==='PageDown')){
   e.preventDefault();if(!e.repeat&&!this.runtime.freeCam)this.cam.adjustAimHeight(e.code==='PageUp'?1:-1);return;
  }
  if(e.repeat)return;
  if(e.isTrusted&&this.gamepad.active)void this.audio.unlock();
  if(e.code==='F3'){e.preventDefault();this.debugActive=this.debug.toggle();this.tuning.setVisible(this.debugActive);this.hitDebug.setVisible(this.debugActive);return;}
  if(e.code==='Escape'&&this.view==='play'){this.leaveCourt();return;}
  if(e.code==='Escape'&&this.view==='replay'){this.watched?.done();return;}
  if(e.code==='Escape'&&this.view==='modelLoad'){this.backFromCharacterLoad();return;}
  // Otherwise the same Enter would be typed into the field it opens.
  if(this.view==='play'&&this.courtKey(e.code))e.preventDefault();
 };
 /** Esc, or its button on a controller, during play. */
 private leaveCourt():void{if(this.lessons.academyActive)this.lessons.leaveAcademy();else this.doPause();}
 /** A key pressed on court that neither moves nor strikes. True when the chat took it. */
 private courtKey(code:string):boolean{
  if(this.online.match&&!this.online.covered&&this.doubles&&this.teamCalls.key(code))return false;
  if(this.online.chatKey(code))return true;
  if(code==='KeyV'){this.switchCamera();return false;}
  if(this.online.match)return false;
  if(this.flow.state==='interval')this.flow.skipInterval();
  if(this.doubles&&this.teamCalls.key(code))return false;
  this.practiceCommand(code);return false;
 }
 /** The match is seen from high behind the baseline, with the whole court in the picture. */
 private get fromHigh():boolean{return this.settingsMenu.settings.cameraView==='high';}
 /** The other view of the match, kept for the next one. */
 private switchCamera():void{
  if(this.view==='play'&&!this.online.covered)this.settingsMenu.change({cameraView:this.fromHigh?'low':'high'});
 }
 /** A button of the controller on court; strokes and movement are read with every tick instead. */
 private padPress(button:PadButton):void{
  if(button==='start'){this.leaveCourt();return;}
  if(button==='y'){this.switchCamera();return;}
  if(!this.online.match&&this.flow.state==='interval')this.flow.skipInterval();
  if(button==='r3'&&!this.online.match&&!this.runtime.freeCam)this.cam.cycleAimHeight();
  const code=padCommand(button,{training:this.mode.kind==='training',doubles:Boolean(this.doubles),online:Boolean(this.online.match),mode:this.training.mode});
  if(code)this.courtKey(code);
 }
 /** The mouse takes over from a controller: a click on court gives it to the game. */
 private readonly onCourtClick=(e:PointerEvent):void=>{
  if(!this.padPutDown||e.pointerType!=='mouse'||(e.target instanceof Element&&e.target.closest('button,input')))return;
  this.padPutDown=false;
  if(this.view==='play'&&!this.online.covered&&!this.input.pointerLocked)this.lock();
 };
 /** With the mouse, leaving the window ends the lock and so pauses; a controller has no lock to lose. */
 private readonly onBlur=():void=>{if(this.gamepad.active&&this.view==='play'&&!this.online.match)this.doPause();};
 /** One drill command, from its key or from the touch button that stands for it. */
 private practiceCommand(code:string):void{
  if(this.view==='play'&&this.mode.kind==='training'&&!this.lessons.active){
   const old=this.training.mode,stagedService=this.directTouchServeDrill();
   this.training.command(code,this.kai.pos);
   if(old!==this.training.mode){
    if(stagedService&&!this.directTouchServeDrill())this.kai.restrictTo(null);
    else if(!stagedService&&this.directTouchServeDrill())this.placePracticeServer();
   }
   if(old!==this.training.mode||code==='KeyR'){
    this.shuttle.hold(new THREE.Vector3(0,1,0));this.resetPracticeServe();this.impact.update(null);
   }
  }
 }
 private assistCase(ranked=Boolean(this.online.match&&this.online.session.state.room?.ranked)):AssistCase{
  const {mode}=this,lesson=mode.kind==='training'&&Boolean(mode.academy||mode.movementLesson);
  return {setting:this.moveAssist,doubles:mode.kind==='match'&&Boolean(mode.doubles),ranked,lesson};
 }
 /** Move assist (C09) runs the local player now. */
 private get assisted():boolean{return !this.autopilot&&this.controlSide()!==null&&assistAllowed(this.assistCase());}
 /** Someone used to the assist would otherwise wait for a character that does not run. */
 private tellAssist(ranked?:boolean):void{const text=assistOffText(this.assistCase(ranked));if(text)this.hud.announce(text);}
 private buildIntent(dt:number):PlayerIntent{
  const demo=this.lessons.demo(this.intent);if(demo)return demo;
  const i=this.readIntent(dt);
  if(!this.assisted)return i;
  const side=this.controlSide()!,{phase}=this.getTouchFrame(),serving=phase==='serve',playing=serving||phase==='rally';
  // In the serve drill the server keeps the place between two services.
  const drill=this.mode.kind==='training'&&this.training.mode==='serve'&&!serving;
  const order=this.assist.apply(dt,{phase:drill&&playing?'waiting':phase,player:this.player(side),shuttle:this.online.match?.ownShuttle??this.shuttle,
   racketReady:this.figure[side]?.swing.state==='ready'},i);
  if(order&&playing)this.hud.notifyOrder(orderLabel(order,serving));
  return i;
 }
 /** What keyboard, mouse, controller or touch ask for. */
 private readIntent(dt:number):PlayerIntent{
  if(this.touchInput&&this.onTouch){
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

  delete i.autoStroke;
  if(this.gamepad.active)this.gamepad.input.apply(i);
  // This camera does not turn with the aim, so neither may the directions of the keys.
  if(this.fromHigh){const move=courtMove(i.moveX,i.moveY,this.controlSide()??'near',i.facingYaw);i.moveX=move.x;i.moveY=move.y;}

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
  const i=singlesBotIntent(this.singlesContext(),ai,sense,dt,side,serving);
  return this.mode.kind==='training'?this.lessons.pace(i):i;
 }
 private step(dt:number):void{
  if(this.view!=='play')return;
  const near=this.figure.near,far=this.figure.far;
  if(!near||(!far&&this.mode.kind==='match'))return;
  if(this.online.match){this.stepOnline(dt);return;}
  this.time+=dt;
  if(this.doubles){this.stepDoubles(dt,this.doubles);this.recorder?.step();return;}
  stepMatchTick(dt,{
   flow:this.flow,events:this.events,shuttle:this.shuttle,bodies:this.bodies,
   near:{player:this.kai,figure:near},far:far?{player:this.mai,figure:far}:undefined,
   practice:this.mode.kind==='training'?{update:(dt)=>this.training.update(dt,this.kai.pos),
    isServing:()=>this.training.mode==='serve',resetServe:()=>this.resetPracticeServe(),hasRival:()=>this.lessons.hasRival}:undefined,
   autopilot:this.autopilot,controlSide:()=>this.controlSide(),buildIntent:dt=>this.buildIntent(dt),
   usesBot:side=>{const seat=this.activeRoster?.seatsOnSide(side)[0];return !seat||seat.inputSource==='bot';},
   bot:(dt,side,serving)=>this.bot(dt,side,serving),
   constrainServeAim:human=>{this.constrainServeAim(this.courtAim);this.constrainServeAim(human.aim);},
   advanceFigure:(pl,f,i,dt,server,waiting)=>this.advanceFigure(pl,f,i,dt,server,waiting),
   afterPhysics:(ni,fi,local)=>{
    this.aimPoint.copy(local==='far'?fi.aim:ni.aim);this.aimValid=local!==null&&aimIsValid(this.aimPoint,local);
    this.reactionTime+=dt;this.lessons.stepMovement();
   },
  });
  this.recorder?.step();
  this.lessons.stepAcademy();
 }
 /** Online, a step only samples the controls; the match itself follows the server's clock. */
 private stepOnline(dt:number):void{
  const {client}=this.online.session,local=this.controlSide()!;
  if(this.localServes())this.constrainServeAim(this.courtAim);
  const i=this.buildIntent(dt);
  if(this.localServes())this.constrainServeAim(i.aim);
  if(client&&!this.online.covered)feedIntent(client,i);
  this.aimPoint.copy(i.aim);this.aimValid=aimIsValid(i.aim,local);
 }
 private stepDoubles(dt:number,d:DoublesGame):void{
  let local:PlayerIntent|null=null,sampled=false;
  stepDoublesTick(dt,{...d,events:this.events,bodies:this.bodies,isBot:id=>this.autopilot||id!==d.localId,
   intent:(seat,dt,serving)=>{
    const human=seat.id===d.localId&&!this.autopilot;
    if(human&&serving)this.constrainServeAim(this.courtAim);
    const intent=human?this.buildIntent(dt):doublesBotIntent(d,seat,dt,serving);
    sampled||=human;if(seat.id===d.localId)local=intent;
    return intent;
   },
   advanceFigure:(seat,i,dt,server,waiting)=>this.advanceFigure(seat.player,seat.figure as Figure,i,dt,server,waiting),
  });
  // Between points nobody is asked for a command; drop what was pressed so it cannot act on the next serve.
  if(!sampled)this.buildIntent(dt);
  const side=this.controlSide(),i=local as PlayerIntent|null;
  this.aimPoint.copy(i?.aim??this.courtAim);
  this.aimValid=side!==null&&inDoubles(this.aimPoint.x,this.aimPoint.z,other(side));
  this.reactionTime+=dt;
 }
 private advanceFigure(pl:PlayerController,f:Figure,i:PlayerIntent,dt:number,server:Side|null,waiting:boolean):void{
  const control=this.controlSide(),human=control!==null&&pl===this.player(control),bot=!human||this.autopilot;
  advanceSimulationFigure(pl,f,i,{
   dt,time:this.time,reactionTime:this.reactionTime,rallyWinner:this.flow.lastResult?.winner??null,
   server,waiting,bot,assist:!bot&&(this.mode.kind==='training'?config.training.assist:this.mode.difficulty==='easy')||Boolean(bot&&i.preferredShot),
   aimHeight:bot?undefined:this.cam.aimHeight,shuttle:this.shuttle,bodies:this.bodies,
   onGroundAction:human?()=>this.feedback.dust(pl.pos):undefined,
  });
  if(human){
   if(pl.landedThisStep)this.feedback.dust(pl.pos);
   const squeak=this.squeal.update(dt,pl.vel,pl.grounded);if(squeak!==null)this.feedback.squeak(squeak);
  }
 }
 private render(alpha:number,dt:number):void{
  if(this.watched){this.loop.timeScale=0;this.indicator.hide();this.renderReplay(dt);return;}
  const online=this.followOnline(dt),match=this.online.match;
  if(online!==null)alpha=online;
  // Behind these menus is the arena of NightShell.
  if(STAGES[this.view]){
   this.loop.timeScale=0;this.indicator.hide();return;
  }
  this.hitStop=Math.max(0,this.hitStop-dt);
  this.loop.timeScale=this.view==='play'?(match?1:this.hitStop>0?0:this.flow.requestTimeScale()):0;
  if(this.gamepad.active&&this.view==='play'&&!this.online.covered&&!this.runtime.freeCam){
   const {x,z}=this.gamepad.input.aimShift(Math.min(dt,config.physics.maxFrameDt));
   if(x||z)this.shiftAim(aim=>shiftCourtAim(aim,x,z,config.camera.invertY,this.doubles?COURT.doublesHalfWidth:undefined));
  }
  if(!this.touchInput&&this.view==='play'&&!this.runtime.freeCam){
   const m=this.input.consumeMouseDelta();
   if(m.dx||m.dy){
    const sensitivity=config.camera.sensitivity/config.camera.baseSensitivity;
    this.shiftAim(aim=>moveCourtAim(aim,m.dx*sensitivity,m.dy*sensitivity,config.camera.invertY,this.doubles?COURT.doublesHalfWidth:undefined));
   }
   this.cam.applyMouse(0,0,m.wheel);
  }
  // The match cannot stop for a hard hit, so the picture does.
  if(match&&this.hitStop>0)return;
  const players=this.doubles?this.doubles.seats.map(s=>[s.player,s.figure] as const)
   :(['near','far'] as const).map(side=>[this.player(side),this.figure[side]] as const);
  for(const [pl,f] of players){
   if(f){f.root.position.lerpVectors(f.prev,pl.pos,alpha);f.root.rotation.y=f.yaw+wrapAngle(pl.facingYaw-f.yaw)*alpha;}
  }
  const seat=match&&this.controlSide();
  if(seat)this.figure[seat]?.root.position.add(match.ownDrift);
  this.shuttleView.sync(alpha);
  const local=this.controlSide(),v=this.viewSide(),d=this.doubles,seen=d?.seats.find(s=>s.id===this.viewerSeatId),viewed=seen?.player??this.player(v);
  const controlled=this.player(local??v),a=local?this.figure[local]:undefined;
  if(!this.runtime.freeCam){
   this.pivot.copy((seen?.figure??this.figure[v])?.root.position??viewed.pos);this.pivot.y+=config.camera.targetHeight;
   const upright=this.onTouch&&this.assisted?portraitView(this.camera.aspect,v):null;
   const fixed=upright??(this.fromHigh?highView(this.camera.aspect,v,Math.abs(this.pivot.z)):null);
   // Runs behind a fixed view too: it settles the shaking and is in place when the view is switched.
   this.cam.update(dt,this.pivot,{sprinting:viewed.sprinting});
   if(fixed){placeCamera(this.camera,fixed);if(!upright)this.camera.position.add(this.cam.offset);}
   const high=fixed!==null&&!upright;
   this.aimRing.setBold(high);
   // The timing cue stays on the player, who is no longer in the middle of the picture.
   if(high)this.camera.updateMatrixWorld();
   this.hud.setHigh(high?this.cuePoint.copy(this.pivot).setY(0).project(this.camera):null);
   this.hud.view.hidden=upright!==null;
   this.pad?.setUpright(upright!==null);
  }
  const play=this.view==='play',practice=this.mode.kind==='training',live=play&&this.shuttle.inPlay,assisted=this.assisted;
  if(play){this.hud.setAssist(assisted);this.pad?.setAssist(assisted);}
  if(play&&this.pad)this.pad.update(this.getTouchFrame(),practice&&!this.lessons.active);
  const labels=this.rosterLabels();this.courtScene.updateScore(this.flow.rules.score,practice,labels);
  this.aimRing.update(this.aimPoint,this.aimValid);this.aimRing.setVisible(play&&local!==null);
  this.shuttle.renderPosition(alpha,this.shuttleRender);
  // Online the picture has its own clock, which runs on with the page's.
  this.presentPlayers(players,match?this.shown+dt:this.time+alpha*config.physics.fixedDt);
  // Only strokes of the player wearing it draw the wardrobe's trail.
  const ownFlight=local!==null&&this.shuttle.lastHitter===local&&(!d||this.shuttle.lastHitterSeat===d.localId);
  this.trail.update(this.shuttleRender,live&&config.fx.trail,ownFlight?this.camera.position:undefined);
  if(a)this.swoosh.update(a.swing.hitbox.curr,play&&a.swing.state==='swinging'&&smashShown(a.swing.shot));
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
  // Timing help needs the own clock; the drawn shuttle may still be catching up with it.
  const timed=match?.ownShuttle??this.shuttle;
  const swing=a?.swing.state, charging=a?.swing.chargeButton, buffered=a?.swing.bufferedButton;
  const canGuide=live&&Boolean(a?.swing.canAssistReceive(timed));
  const airSmash=Boolean(a?.swing.bufferedAirSmash||charging==='power'&&controlled.jump.jumped);
  const inReceiveZone=Boolean(receiveRadius&&this.landing&&Math.hypot(this.landing.x-controlled.pos.x,this.landing.z-controlled.pos.z)<=receiveRadius);
  const cue=live&&!this.shuttle.held&&this.shuttle.lastHitter===other(local??v)&&a?.action==='none'&&(swing==='ready'||swing==='charging')
   ?predictTimingCue({shuttle:timed.state,playerPos:controlled.pos,playerYaw:controlled.facingYaw,side:local??v,hand:controlled.motion.hand,button:buffered??charging??'auto',horizontalScale:canGuide?config.swing.receiveHorizontalScale:1,useForwardContact:true,
    receiveFootZone:canGuide,playerVy:controlled.airborne?controlled.vel.y:undefined,airSmash})
   :null;
  const keyQueued=a?.swing.bufferedKeyboardSmash;
  const keyMode=keyQueued??(controlled.airborne?'air':'ground');
  const keyCue=live&&!charging&&a?.action==='none'&&swing==='ready'&&a.swing.canKeyboardSmash(timed)
   ?predictTimingCue({shuttle:timed.state,playerPos:controlled.pos,playerYaw:controlled.facingYaw,side:local??v,
    keyboardSmash:keyMode,playerVy:controlled.airborne?controlled.vel.y:undefined,
    jumpStartsAfter:keyQueued==='air'&&controlled.grounded?config.jump.startup:undefined})
   :null;
  // The racket times itself for an assisted player; only a waiting order is worth telling.
  if(assisted)this.hud.updateTiming(null,'soft',live&&Boolean(buffered));
  else this.hud.updateTiming(keyCue??cue,keyCue?'smash':charging==='power'?'power':charging==='soft'?'rightRelease':cue?.button==='power'?'leftClick':'soft',
   live&&Boolean(buffered),inReceiveZone&&(swing==='ready'||swing==='charging'));
  if(d){
   const targets=[this.pivot,this.shuttleRender];if(live&&this.landing)targets.push(this.landing);
   this.seatMarkers.update(d.seats,seen?.id??d.seats[0]!.id,this.flow.state==='serving'?this.servingSeat(d):null,this.camera.position,targets);
   const taker=!live?null:match?match.scene.taker??null:d.tactics.responsible();
   this.teamCalls.update(play&&d.localId!==null,taker===null||d.seats.find(s=>s.id===taker)!.side!==local?null:taker===d.localId?'self':'partner',match?match.scene.called??null:d.localId&&d.tactics.called(d.localId));
  }
  this.hud.lock.hidden=!match||Boolean(this.touchInput)||this.gamepad.active||this.input.pointerLocked||this.online.covered;
  if(play)this.hud.update({points:this.mode.kind==='match'?this.mode.points:undefined,...(match&&local?{score:turnPair(local,this.flow.rules.score),labels:labels&&turnPair(local,labels),server:turnSide(local,this.flow.rules.server),pingMs:this.online.pingMs}
    :{score:this.flow.rules.score,labels,server:this.flow.rules.server}),stamina:controlled.stamina.value,
   flashT:controlled.stamina.flashT,aimHeight:match?undefined:this.cam.aimHeight,training:practice?this.training.stats.snapshot():undefined,
   interval:!practice&&this.flow.state==='interval',
   serveReady:!this.autopilot&&a?.serve.state==='holding'&&(practice?this.training.mode==='serve'
    :this.localServes()),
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
  if(play)this.perf.frame(dt*1000,this.renderer.info.render,config.graphics.preset+' · '+config.graphics.fps+' FPS · '+this.renderer.getPixelRatio()+'x · '+this.courtScene.id);
 }
}
