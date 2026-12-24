import {motionStyles} from '../player/MotionStyle';
import * as THREE from 'three';
import type { GameEvents } from './GameEvents';
import type { Side } from './types';
import type { ShuttleController } from '../shuttle/ShuttleController';
import type { PlayerController } from '../player/PlayerController';
import { loadCharacterTemplate } from '../player/CharacterLoader';
import { CHARACTERS, rosterTeamPalette } from '../player/CharacterCatalog';
import type { CourtPicks } from './DoublesLineup';
import { createSimulationFigure, type SimulationFigure } from '../simulation/SimulationFigure';
import type { CharacterLoadStage } from '../ui/CharacterLoadMenu';

export interface FigureHost {
 readonly scene:THREE.Scene;
 readonly shuttle:ShuttleController;
 readonly events:GameEvents;
 readonly rng:()=>number;
 player(side:Side):PlayerController;
 /** The second player of a side, on court in doubles only. */
 partner(side:Side):PlayerController;
 /** Practice hides the far figure. */
 farVisible():boolean;
 /** Release anything attached to a figure before its materials are disposed. */
 beforeDiscard(root:THREE.Object3D):void;
 onStage(stage:CharacterLoadStage):void;
}
const SIDES=['near','far'] as const;
/** `a` shows everything `b` asks for; partners left over from doubles do not matter in singles. */
const same=(a:CourtPicks|null,b:CourtPicks):boolean=>a?.near===b.near&&a?.far===b.far&&
 (!b.partners||a?.partners?.near===b.partners.near&&a?.partners?.far===b.partners.far);

/** Loads the character models and swaps them in together; stale or failed loads never replace a figure. */
export class FigureRoster {
 readonly figures:Partial<Record<Side,SimulationFigure>>={};
 readonly partners:Partial<Record<Side,SimulationFigure>>={};
 private currentStage:CharacterLoadStage='loading';
 private shown:CourtPicks|null=null;
 private loading:CourtPicks|null=null;
 private failed:CourtPicks|null=null;
 private version=0;
 private readonly templates=new Map<string,Promise<THREE.Group>>();
 constructor(private readonly host:FigureHost){}

 get stage():CharacterLoadStage{return this.currentStage;}
 /** The picks currently on court. */
 get picks():CourtPicks|null{return this.shown;}
 isReady(picks:CourtPicks):boolean{return this.currentStage==='ready'&&same(this.shown,picks);}
 /** Load unless this exact pair is already loading or has just failed and awaits a retry. */
 request(picks:CourtPicks):void{
  if(!same(this.loading,picks)&&!(this.currentStage==='failed'&&same(this.failed,picks)))void this.load(picks);
 }
 /** Shared, cached model template; a failed download can be tried again. */
 template(model:string):Promise<THREE.Group>{
  const cached=this.templates.get(model);if(cached)return cached;
  const request=loadCharacterTemplate(model).catch(e=>{this.templates.delete(model);throw e;});
  this.templates.set(model,request);return request;
 }
 async load(picks:CourtPicks):Promise<void>{
  const version=++this.version;
  this.loading=picks;this.setStage('loading');
  try{
   // Share loaded templates; no seat swaps until every replacement is valid.
   const jobs=[picks,picks.partners].flatMap((pair,partner)=>pair?SIDES.map(side=>({side,partner:partner===1,id:pair[side]})):[]);
   const templates=await Promise.all(jobs.map(job=>this.template(CHARACTERS[job.id].model)));
   if(version!==this.version)return;
   const made=await Promise.all(jobs.map((job,i)=>this.make(job.side,templates[i]!,job.id,job.partner)));
   if(version!==this.version){for(const figure of made)this.discard(figure);return;}
   for(const set of [this.figures,this.partners])for(const side of SIDES){
    if(set[side])this.discard(set[side]);
    delete set[side];
   }
   jobs.forEach((job,i)=>{
    (job.partner?this.host.partner(job.side):this.host.player(job.side)).motion=motionStyles[job.id];
    (job.partner?this.partners:this.figures)[job.side]=made[i]!;this.host.scene.add(made[i]!.root);});
   this.shown=picks;
  }catch(e){
   if(version!==this.version)return;
   console.error('Character load failed',e);
   this.failed=picks;this.loading=null;this.setStage('failed');return;
  }
  this.failed=null;this.loading=null;this.setStage('ready');
 }
 private setStage(stage:CharacterLoadStage):void{this.currentStage=stage;this.host.onStage(stage);}
 private async make(side:Side,template:THREE.Group,id:CourtPicks[Side],partner:boolean):Promise<SimulationFigure>{
  const {host}=this;
  const figure=await createSimulationFigure(template,partner?host.partner(side):host.player(side),host.shuttle,host.events,host.rng,rosterTeamPalette(side),motionStyles[id]);
  figure.root.userData.characterId=id;
  figure.root.visible=!partner&&(side==='near'||host.farVisible());
  return figure;
 }
 private discard(figure:SimulationFigure):void{
  this.host.beforeDiscard(figure.root);
  figure.serve.dispose();
  this.host.scene.remove(figure.root);
  const materials=new Set<THREE.Material>();
  figure.root.traverse(node=>{if(node instanceof THREE.Mesh){const m=node.material;
    if(Array.isArray(m))m.forEach(x=>materials.add(x));else materials.add(m);}});
  for(const material of materials)material.dispose();
 }
}
