import type { Vector3 } from 'three';
import { inBox, inDoubles, inSingles, type Box } from '../court/CourtGeometry';
import { config } from '../game/GameConfig';
import { other, type SeatId, type Side } from '../game/types';

/** Terminal calls that a rally can receive. */
export type CallKind = 'in' | 'out' | 'net' | 'body' | 'serveFault' | 'outOfHall';

/** Rally winner, call, and (when applicable) cork landing location. */
export interface RallyResult { winner: Side; call: CallKind; pos?: Vector3; fault?: 'wrongReceiver' | 'doubleTouch' }

const crossed = (z: number, hitter: Side): boolean => hitter === 'near' ? z < 0 : z > 0;

/** Per-rally officiating state, independent from scoring and rendering. */
export class RallyReferee {
  private service: { server: Side; receiverBox: Box; receiver?: SeatId } | null = null;
  private doubles = false;
  private netTouched = false;

  /** Reset rally tracking and enable the service-box test. Naming a receiver selects doubles bounds. */
  beginRally(server: Side, box: Box, receiver?: SeatId): void {
    this.service = { server, receiverBox: { ...box }, receiver };
    this.doubles = receiver !== undefined;
    this.netTouched = false;
  }

  /** In doubles, a serve returned by anyone but the receiver is a fault; an unidentified seat counts as wrong. */
  judgeReceiver(owner: Side, seatId?: SeatId): RallyResult | null {
    if (!this.service?.receiver || owner === this.service.server || seatId === this.service.receiver) return null;
    return { winner: this.service.server, call: 'serveFault', fault: 'wrongReceiver' };
  }

  /** Doubles: a pair may touch the shuttle once per flight, whichever partner does it. */
  judgeDoubleTouch(owner: Side): RallyResult { return { winner: other(owner), call: 'body', fault: 'doubleTouch' }; }

  /** Start a fresh flight. The receiver's first hit ends serve-box enforcement. */
  onHit(owner: Side): void {
    if (this.service && owner !== this.service.server) this.service = null;
    this.netTouched = false;
  }

  /** Mark that this particular flight contacted the net. */
  onNet(): void { this.netTouched = true; }

  /** Judge the cork's landing, allowing its radius to overlap painted lines. */
  judgeLanded(pos: Vector3, lastHitter: Side): RallyResult {
    const margin = config.shuttle.corkRadius;
    const landing = pos.clone();
    if (this.service) {
      const { server, receiverBox } = this.service;
      const good = crossed(pos.z, server) && inBox(pos.x, pos.z, receiverBox, margin);
      return { winner: good ? server : other(server), call: good ? 'in' : 'serveFault', pos: landing };
    }
    if (!crossed(pos.z, lastHitter)) {
      return { winner: other(lastHitter), call: this.netTouched ? 'net' : 'out', pos: landing };
    }
    const good = (this.doubles ? inDoubles : inSingles)(pos.x, pos.z, other(lastHitter), margin);
    return { winner: good ? lastHitter : other(lastHitter), call: good ? 'in' : 'out', pos: landing };
  }

  /** Crossing underneath the net is a fault, even if the next landing is in court. */
  judgeUnderNet(lastHitter: Side, pos: Vector3): RallyResult {
    return { winner: other(lastHitter), call: this.service ? 'serveFault' : 'net', pos: pos.clone() };
  }

  /** A player struck by the shuttle loses the rally. */
  judgeBody(owner: Side): RallyResult { return { winner: other(owner), call: 'body' }; }

  /** A shuttle sent outside the hall costs the last hitter the rally. */
  judgeOutOfHall(lastHitter: Side): RallyResult { return { winner: other(lastHitter), call: 'outOfHall' }; }

  /** Missing a serve awards the point to the receiver. */
  judgeServeMiss(server: Side): RallyResult { return { winner: other(server), call: 'serveFault' }; }
}
