import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {isDeepStrictEqual} from 'node:util';
const root=resolve(process.argv[2]??process.cwd());
const require=createRequire(join(root,'package.json'));
const {createServer}=await import(pathToFileURL(require.resolve('vite')).href);
const baseline=JSON.parse(gunzipSync(await readFile(root+'/production/qa/evidence/A05/A05-01/browser-314159.json.gz')));
const server=await createServer({root,configFile:false,server:{middlewareMode:true,ws:false},appType:'custom'});
try{
const load=(p)=>server.ssrLoadModule('/src/'+p+'.ts');
const {config}=await load('game/GameConfig');
const {GameEvents}=await load('game/GameEvents');
const {PlayerController}=await load('player/PlayerController');
const {ShuttleController}=await load('shuttle/ShuttleController');
const {createSimulationFigure,parseSimulationTemplate}=await load('simulation/SimulationFigure');
const {MatchFlow}=await load('match/MatchFlow'),{MatchRules}=await load('match/MatchRules'),{RallyReferee}=await load('match/RallyReferee');
const {BotBrain}=await load('ai/BotBrain'),{BotPerception}=await load('ai/BotPerception'),{difficultyParams}=await load('ai/Difficulty');
const {COURT}=await load('court/CourtGeometry'),{emptyIntent,other}=await load('game/types'),{mulberry32}=await load('core/rng');
const advance=await load('simulation/AdvanceFigure'), {stepMatchTick}=await load('simulation/MatchTick');
const clone=x=>x===undefined?null:JSON.parse(JSON.stringify(x,(_k,v)=>v?.isVector3?[v.x,v.y,v.z]:v));
let maxNumericDelta=0,maxPositionDelta=0;
const strict=(a,b,path,tick)=>{
 if(isDeepStrictEqual(a,b))return;
 if(typeof a==='number'&&typeof b==='number'&&Number.isFinite(a)&&Number.isFinite(b)&&!path.includes('ordinal')&&!path.includes('.score.')&&!path.includes('.seq')&&!path.includes('random stream')){
  const d=Math.abs(a-b);maxNumericDelta=Math.max(maxNumericDelta,d);if(path.includes('.pos.'))maxPositionDelta=Math.max(maxPositionDelta,d);if(d<=1e-8)return;
 }
 if(a&&b&&typeof a==='object'&&typeof b==='object'&&isDeepStrictEqual(Object.keys(a),Object.keys(b))){for(const k of Object.keys(a))strict(a[k],b[k],path+'.'+k,tick);return;}
 throw Error('divergence tick '+tick+' '+path+' actual='+JSON.stringify(a)+' expected='+JSON.stringify(b));
};
strict(clone(config),baseline.config,'frozen config',0);
const rawRng=mulberry32(baseline.seed), draws=[], rng=()=>{const v=rawRng();draws.push(v);return v;};
const events=new GameEvents(), shuttle=new ShuttleController(events), kai=new PlayerController('kai','near'), mai=new PlayerController('mai','far');
const player=(s)=>s==='near'?kai:mai; for(const v of baseline.initial.preEnter.players)player(v.side).pos.fromArray(v.pos);
const model=await readFile(root+'/public/models/athlete.glb');
const template=await parseSimulationTemplate(model.buffer.slice(model.byteOffset,model.byteOffset+model.byteLength));
const figure={near:await createSimulationFigure(template,kai,shuttle,events,rng),far:await createSimulationFigure(template,mai,shuttle,events,rng,{Jacket:0xff6824})};
let actualSwing={};for(const side of ['near','far']){const swing=figure[side].swing,update=swing.update.bind(swing);swing.update=(...args)=>{actualSwing[side]={intent:clone(args[1]),opts:clone(args[3])};return update(...args);};} let flow=new MatchFlow(new MatchRules(21),new RallyReferee(),events), time=0,reactionTime=0,stage='main',tick=0, journal=[];
const bodies=[], mid=(a,b)=>(a+b)*0.5;
const zeroSwing=i=>({...i,powerPressed:false,powerReleased:false,powerHeld:false,softPressed:false,softReleased:false,softHeld:false,smashPressed:false});
const createFar=()=>new BotBrain('normal',rng,{rallyAssist:true}),createNear=()=>new BotBrain('normal',rng);
let brain={near:createNear(),far:createFar()};
const sense={near:new BotPerception(difficultyParams('normal'),rng),far:new BotPerception(difficultyParams('normal'),rng,config.bot.rallyAssist.coarseReaction)};
const flush=events.flush.bind(events);
events.flush=()=>{const checkpoint=events.lastSeq; flush();for(const e of events.recent.filter(e=>e.seq>checkpoint))journal.push(clone({...e,ordinal:journal.length}));};
const snapshot=()=>clone({flow:flow.state,server:flow.rules.server,score:flow.rules.score,stage,time,shuttle:{...shuttle.state,lastHitter:shuttle.lastHitter,inPlay:shuttle.inPlay,held:shuttle.held},
players:['near','far'].map(side=>{const p=player(side);return {side,pos:p.pos,vel:p.vel,stamina:p.stamina.value,facingYaw:p.facingYaw};})});
function setupServe(){
 const r=flow.rules;
 for(const [side,box] of [[r.server,r.serverBox()],[other(r.server),r.receiverBox()]]){
  const p=player(side),f=figure[side];
  p.facingYaw=side==='near'?0:Math.PI;p.restrictTo(box);
  p.pos.set(mid(box.minX,box.maxX),0,mid(box.minZ,box.maxZ)); p.vel.set(0,0,0); p.grounded=true;p.timeSinceLanding=Infinity;p.lungeDive.cancel();
  f.prev.copy(p.pos);f.yaw=p.facingYaw;f.distance=0;f.action='none';f.body.reset();
  f.serve.reset();f.swing.reset();
 }
 brain={far:createFar(),near:createNear()};
 const p=player(r.server);
 shuttle.hold(p.pos.clone().setY(p.pos.y+config.serve.tossHandY));
}
events.on('serveReady',setupServe);
events.on('shuttleHit',e=>{
 if(e.owner==='far')figure.near.swing.clearBufferedStroke();
 if(flow.state==='serving'&&e.owner===flow.rules.server&&(e.shot==='serveLong'||e.shot==='serveShort')){
  flow.onServeOutcome('served');kai.restrictTo(null);mai.restrictTo(null);
 }
 flow.onHit(e.owner,e.shot,e.speed,e.grade,e.errorMs);
 sense.near.onShuttleHit(shuttle.state,time);sense.far.onShuttleHit(shuttle.state,time);
});
events.on('shuttleNet',()=>flow.onNet());
events.on('shuttleLanded',e=>{figure.near.swing.clearBufferedStroke();flow.onLanded(e.pos,e.lastHitter);});
events.on('shuttleBody',e=>flow.onBody(e.owner));
events.on('shuttleOutOfHall',()=>flow.onOutOfHall());
events.on('rallyEnded',()=>{reactionTime=0;});
function bot(dt,side,serving){
 const pl=player(side),opp=player(other(side)),s=sense[side];
 s.update(dt,shuttle.state,pl.pos);
 const i=brain[side].think(dt,{self:pl,opponentPos:opp.pos,shuttle:shuttle.state,shuttleInPlay:shuttle.inPlay,lastHitter:shuttle.lastHitter,serving,racketReady:figure[side].swing.state==='ready'},s);
 if(serving){const b=flow.rules.receiverBox(),z=side==='near'?-1:1;
  i.aim.set(mid(b.minX,b.maxX),0,z*(i.softHeld||i.softPressed||i.softReleased?COURT.shortService+0.7:COURT.halfLength-0.55));i.facingYaw=side==='near'?0:Math.PI;}
 return i;
}
strict(snapshot(),baseline.initial.preEnter,'initial preEnter',0);
stage='play';flow.paused=false;flow.beginServe();events.flush();
strict(journal,baseline.initial.entryEvents,'initial entry events',0);
strict(snapshot(),baseline.initial.postEnter,'initial postEnter',0);
const dt=config.physics.fixedDt;
let actualServes=[]; for(const side of ['near','far']){ const serve=figure[side].serve, original=serve.update; serve.update=function(dt,input,human){actualServes.push({side,intent:clone(input),human});return original.call(this,dt,input,human);}; } for(const frame of baseline.frames){
 tick=frame.tick; journal=[];actualSwing={};const drawStart=draws.length; time+=dt;
 const recordedKeyboard={...frame.raw.keyboard,aim:kai.pos.clone().fromArray(frame.raw.keyboard.aim)};
 actualServes=[];
 stepMatchTick(dt,{flow,events,shuttle,bodies,near:{player:kai,figure:figure.near},far:{player:mai,figure:figure.far},
  autopilot:true,controlSide:()=> 'near',buildIntent:()=>recordedKeyboard,usesBot:()=>true,
  bot(dt,side,serving){const b=bot(dt,side,serving);strict({source:'bot',serve:serving,intent:clone(b)},frame.raw[side],'raw '+side,tick);
   const input=frame.raw[side].intent;return {...input,aim:kai.pos.clone().fromArray(input.aim)};},
  constrainServeAim:()=>{throw Error('unexpected human serve in fixture');},
  advanceFigure(pl,f,i,dt,server,waiting){
   const side=pl.side;strict(clone(i),frame.commands[side].playerIntent,'effective '+side,tick);
   advance.advanceSimulationFigure(pl,f,i,{dt,time,reactionTime,rallyWinner:flow.lastResult?.winner??null,server,waiting,bot:true,assist:Boolean(i.preferredShot),shuttle,bodies});
  },
  afterPhysics(){reactionTime+=dt;},
 });
 strict(actualServes,frame.serves,'service intent',tick);
 for(const side of ['near','far'])strict(actualSwing[side],{intent:frame.commands[side].swingIntent,opts:frame.commands[side].swingOpts},'swing input '+side,tick);
 strict(draws.slice(drawStart),frame.rng.filter(v=>v[0]===0).map(v=>v[1]),'authoritative random stream',tick);
 strict(journal,frame.events,'ordered game events',tick);
 strict(snapshot(),frame.post,'post state',tick);
}
console.log(JSON.stringify({ticks:tick,score:flow.rules.score,server:flow.rules.server,randomDraws:draws.length,dom:typeof document,webgl:typeof WebGLRenderingContext,maxNumericDelta,maxPositionDelta,exactDiscrete:true}));
}finally{await server.close();}

