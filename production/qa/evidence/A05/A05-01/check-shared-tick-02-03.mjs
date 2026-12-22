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
const {GameLoop}=await load('game/GameLoop'), {Feedback}=await load('game/Feedback');
const v=(x,y,z)=>emptyIntent().aim.set(x,y,z);
const glb=await readFile(root+'/public/models/athlete.glb'), template=await parseSimulationTemplate(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength));
async function run({fps=120,seconds=2,source='keyboard',initial=[0,2,.5],vel=[0,0,-20],hitter='near',stroke=false,fx=false,offCourt=false}){
 const events=new GameEvents(), shuttle=new ShuttleController(events), kai=new PlayerController('kai','near'), mai=new PlayerController('mai','far'), rng=mulberry32(314159);
 kai.pos.set(offCourt?4:0,0,3);mai.pos.set(-4,0,-3);
 const near=await createSimulationFigure(template,kai,shuttle,events,rng),far=await createSimulationFigure(template,mai,shuttle,events,rng);
 const flow=new MatchFlow(new MatchRules(21),new RallyReferee(),events);flow.beginServe();events.flush();flow.onServeOutcome('served');flow.referee.onHit('far');events.flush();
 const bodies=[];let tick=0,time=0,launches=0,fxCount=0,sourceCalls=0;const hits=[],lands=[],misses=[];
 const orig=shuttle.launch.bind(shuttle);shuttle.launch=(...args)=>{launches++;return orig(...args);};
 events.on('shuttleHit',e=>hits.push({tick,shot:e.shot,owner:e.owner,grade:e.grade,errorMs:e.errorMs,vel:shuttle.state.vel.toArray(),stamina:kai.stamina.value}));
 events.on('shuttleLanded',e=>lands.push({tick,pos:e.pos.toArray(),last:e.lastHitter}));
 events.on('swingMissed',e=>misses.push({tick,owner:e.owner})); 
 events.on('shuttleHit',e=>flow.onHit(e.owner,e.shot,e.speed,e.grade,e.errorMs));
 events.on('shuttleLanded',e=>flow.onLanded(e.pos,e.lastHitter));
 events.on('shuttleNet',()=>flow.onNet());
 events.on('shuttleBody',e=>flow.onBody(e.owner));
 events.on('shuttleOutOfHall',()=>flow.onOutOfHall());
 if(fx)new Feedback(events,{hitStop:()=>fxCount++,shake:()=>fxCount++,trail:()=>fxCount++,sparks:()=>fxCount++,audio:{floorTap:()=>fxCount++}});
 shuttle.launch(v(...initial),v(...vel),hitter);
 const intent=()=>({...emptyIntent(),softPressed:stroke&&tick===1,aim:v(0,0,-3)});
 const loop=new GameLoop({fixedDt:()=>config.physics.fixedDt,maxFrameDt:()=>config.physics.maxFrameDt,
  step:dt=>{
   ++tick;time+=dt;
   stepMatchTick(dt,{flow,events,shuttle,bodies,near:{player:kai,figure:near},far:{player:mai,figure:far},autopilot:false,
    controlSide:()=>source==='keyboard'?'near':null,
    buildIntent:()=>{if(source==='keyboard')sourceCalls++;return source==='keyboard'?intent():emptyIntent();},
    usesBot:side=>source==='bot'&&side==='near',bot:()=>{sourceCalls++;return intent();},constrainServeAim:()=>{},
    advanceFigure:(pl,f,i,dt,sv,w)=>advance.advanceSimulationFigure(pl,f,i,{dt,time,reactionTime:0,rallyWinner:null,server:sv,waiting:w,bot:true,assist:false,shuttle,bodies}),
    afterPhysics:()=>{},
   });
  },render:()=>{}});
 for(let f=0;f<fps*seconds;f++)loop.advance(1/fps);
 return {tick,launches,hits,misses,lands,fxCount,sourceCalls,score:flow.rules.score};
}
const fpsCases=[];
for(const fps of [30,60,144]){
 const r=await run({fps,offCourt:true});fpsCases.push([fps,r.tick,r.launches,r.lands]);
 if(r.tick!==240||r.launches!==1||r.lands.length!==1||r.lands[0].pos[2]>=0||r.lands[0].last!=='near')throw Error('A05-02 '+JSON.stringify(r));
}
strict(fpsCases[0].slice(1),fpsCases[1].slice(1),'A05-02 30/60',240);
strict(fpsCases[0].slice(1),fpsCases[2].slice(1),'A05-02 30/144',240);
let valid=null;
for(const xyz of [[.4,1.12,2.5],[.4,1.3,2.45],[.5,1.5,2.45],[.5,.9,2.45],[.44,1.1,2.3],[.6,1.2,2.4]]){
 const r=await run({initial:xyz,vel:[0,0,0],hitter:'far',stroke:true,seconds:1});
 if(r.hits.length===1){valid={initial:xyz,baseline:r};break;}
}
if(!valid)throw Error('A05-03 could not locate an actual successful test stroke');
const validBot=await run({source:'bot',initial:valid.initial,vel:[0,0,0],hitter:'far',stroke:true,seconds:1,fx:true});
strict(valid.baseline.hits,validBot.hits,'A05-03 valid keyboard/bot',0);
strict(valid.baseline.score,validBot.score,'A05-03 valid score',0); if(!valid.baseline.sourceCalls||!validBot.sourceCalls)throw Error('intent source not exercised');
const outOptions={initial:[3.3,1.2,2.45],vel:[0,0,0],hitter:'far',stroke:true,seconds:1};
const missKeyboard=await run(outOptions),missKeyboardFX=await run({...outOptions,fx:true});
const missBot=await run({...outOptions,source:'bot'}),missBotFX=await run({...outOptions,source:'bot',fx:true});
for(const r of [missKeyboard,missKeyboardFX,missBot,missBotFX]){
 if(r.hits.length||r.misses.length!==1||!r.sourceCalls||r.score.near+r.score.far!==1)throw Error('A05-03 invalid miss '+JSON.stringify(r));
 strict(r.misses,missKeyboard.misses,'A05-03 miss',0);strict(r.score,missKeyboard.score,'A05-03 miss score',0);
}
console.log(JSON.stringify({fpsCases,valid:{initial:valid.initial,keyboard:valid.baseline.hits,bot:validBot.hits,fxCount:validBot.fxCount},
miss:{initial:outOptions.initial,keyboard:missKeyboard.misses,bot:missBot.misses,score:missBot.score,fxOn:missBotFX.fxCount},maxNumericDelta}));
}finally{await server.close();}

