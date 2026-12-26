import { Vector3, type Group } from 'three';
import { GameEvents } from '../../src/game/GameEvents';
import type { Side } from '../../src/game/types';
import type { NetClient } from '../../src/net/NetClient';
import { OnlineMatch } from '../../src/online/OnlineMatch';
import type { OnlineSession } from '../../src/online/OnlineSession';
import { motionStyles } from '../../src/player/MotionStyle';
import { PlayerController } from '../../src/player/PlayerController';
import { ShuttleController } from '../../src/shuttle/ShuttleController';
import { createSimulationFigure, type SimulationFigure } from '../../src/simulation/SimulationFigure';

export const SIDES = ['near', 'far'] as const;

/** One player's screen: Game's figures and shuttle without a renderer. */
export class Screen {
  readonly players = { near: new PlayerController('kai', 'near'), far: new PlayerController('mai', 'far') };
  readonly events = new GameEvents();
  readonly shuttle = new ShuttleController(this.events);
  readonly figures = {} as Record<Side, SimulationFigure>;
  readonly struck: { own: boolean; gap: number; swing: string }[] = [];
  readonly calls: string[] = [];
  readonly jumps: number[] = [];
  sounds = 0; missed = 0; match!: OnlineMatch;
  private last: Vector3 | null = null;
  constructor(readonly side: Side, readonly client: NetClient) {}
  async open(template: Group): Promise<void> {
    this.players.near.motion = motionStyles.kai; this.players.far.motion = motionStyles.mai;
    for (const side of SIDES) this.figures[side] = await createSimulationFigure(template, this.players[side], this.shuttle, this.events, () => .5);
    const session = { pump() {}, client: this.client, alpha: 1 } as unknown as OnlineSession;
    this.match = new OnlineMatch(session, this.side, {
      player: s => this.players[s as Side], figure: s => this.figures[s as Side], shuttle: this.shuttle,
      effects: { audio: { racketHit: () => { this.sounds++; }, softTap: () => { this.sounds++; } } },
      placed: () => { this.last = null; }, missed: () => { this.missed++; }, landed() {},
      called: call => { this.calls.push(call); },
      struck: ({ own }) => {
        const f = this.figures[own ? this.side : this.side === 'near' ? 'far' : 'near'];
        this.struck.push({ own, swing: f.swing.state + f.action, gap: f.rig.racketFaceWorld(new Vector3()).distanceTo(this.shuttle.state.pos) });
      },
    });
  }
  frame(seconds: number): void {
    this.match.frame(seconds);
    if (this.last && this.shuttle.inPlay) this.jumps.push(this.last.distanceTo(this.shuttle.state.pos) / seconds);
    this.last = this.shuttle.state.pos.clone();
  }
}
