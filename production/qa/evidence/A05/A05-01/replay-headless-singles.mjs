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
const {HeadlessSingles}=await load('simulation/HeadlessSingles');
const file=await readFile(root+'/public/models/athlete.glb');
const template=await parseSimulationTemplate(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));
let frame=null,journal=[],serves=[],swings={},moved={},count=0,draws=[];
const game=await HeadlessSingles.create(template,{...baseline.mode,seed:baseline.seed,autopilot:true,
 onRandomDraw:v=>draws.push(v),onBotIntent:(side,serving,intent)=>{
  strict({source:'bot',serve:serving,intent:clone(intent)},frame.raw[side],'bot '+side,frame.tick);
  const b=frame.raw[side].intent;return {...b,aim:intent.aim.clone().fromArray(b.aim)};
 }});
const {events,players,flow,shuttle}=game;
for(const side of ['near','far']){
 const f=game.figures[side], su=f.swing.update.bind(f.swing), sv=f.serve.update.bind(f.serve), p=players[side], pu=p.step.bind(p);
 f.swing.update=(...args)=>{swings[side]={intent:clone(args[1]),opts:clone(args[3])};return su(...args);};
 f.serve.update=(...args)=>{serves.push({side,intent:clone(args[1]),human:args[2]});return sv(...args);};
 p.step=(...args)=>{moved[side]=clone(args[1]);return pu(...args);};
}
const flush=events.flush.bind(events);
events.flush=()=>{const checkpoint=events.lastSeq; flush();for(const e of events.recent.filter(e=>e.seq>checkpoint))journal.push(clone({...e,ordinal:journal.length}));};
const snapshot=()=>clone({flow:flow.state,server:flow.rules.server,score:flow.rules.score,stage:game.stage,time:game.time,
 shuttle:{...shuttle.state,lastHitter:shuttle.lastHitter,inPlay:shuttle.inPlay,held:shuttle.held},
 players:['near','far'].map(side=>{const p=players[side];return {side,pos:p.pos,vel:p.vel,stamina:p.stamina.value,facingYaw:p.facingYaw};})});
strict(snapshot(),baseline.initial.preEnter,'initial preEnter',0);
game.start();strict(journal,baseline.initial.entryEvents,'entry events',0);
strict(snapshot(),baseline.initial.postEnter,'initial postEnter',0);
for(const item of baseline.frames){
 frame=item;const tick=item.tick,start=draws.length;
 journal=[];serves=[];swings={};moved={};
 const {aim,...human}=item.raw.keyboard;
 game.step(config.physics.fixedDt,{near:{...human,aim:players.near.pos.clone().fromArray(aim)}});
 strict(serves,item.serves,'service intent',tick);
 for(const side of ['near','far']){
  strict(swings[side],{intent:item.commands[side].swingIntent,opts:item.commands[side].swingOpts},'swing input '+side,tick);
  if(!swings[side].opts.bot)strict(moved[side],item.commands[side].playerIntent,'movement '+side,tick);
 }
 strict(draws.slice(start),item.rng.filter(v=>v[0]===0).map(v=>v[1]),'authoritative random stream',tick);
 strict(journal,item.events,'ordered game events',tick);
 strict(snapshot(),item.post,'post state',tick);
 count++;
}
console.log(JSON.stringify({ticks:count,score:flow.rules.score,server:flow.rules.server,randomDraws:draws.length,dom:typeof document,webgl:typeof WebGLRenderingContext,maxNumericDelta,maxPositionDelta,exactDiscrete:true,productionEntry:'HeadlessSingles'}));
}finally{await server.close();}
