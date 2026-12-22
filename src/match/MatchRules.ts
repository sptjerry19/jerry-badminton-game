import { serviceBox, type Box } from '../court/CourtGeometry';
import { other, type SeatId, type Side } from '../game/types';

/** Singles game scoring and service court selection. */
export class MatchRules {
  readonly score: Record<Side, number> = { near: 0, far: 0 };
  server: Side;
  private intervalPending = false;
  private intervalAnnounced = false;

  /** Start an 11- or 21-point game with the specified server. */
  constructor(readonly pointsToWin: 21 | 11, firstServer: Side = 'near') {
    this.server = firstServer;
  }

  /** Give the rally winner one point and the next serve. */
  awardRally(winner: Side): void {
    if (this.winner()) return;
    this.score[winner]++;
    this.server = winner;
    if (this.pointsToWin === 21 && this.score[winner] === 11 && !this.intervalAnnounced) {
      this.intervalPending = true;
    }
  }

  /** Even server score serves right; odd server score serves left. */
  serviceCourt(): 'right' | 'left' {
    return this.score[this.server] % 2 === 0 ? 'right' : 'left';
  }

  /** The receiver's diagonally opposite singles service box. */
  receiverBox(): Box { return serviceBox(other(this.server), this.serviceCourt()); }

  /** The server's own singles service box. */
  serverBox(): Box { return serviceBox(this.server, this.serviceCourt()); }

  /** The one seat allowed to return the serve; undefined in singles. */
  receiverSeat(): SeatId | undefined { return undefined; }

  /** Win by two once at target, or win at the absolute point cap. */
  winner(): Side | null {
    const { near, far } = this.score;
    const cap = this.pointsToWin === 21 ? 30 : 15;
    if (near > far && (near >= cap || (near >= this.pointsToWin && near - far >= 2))) return 'near';
    if (far > near && (far >= cap || (far >= this.pointsToWin && far - near >= 2))) return 'far';
    return null;
  }

  /** Consume the single interval notification when either player first reaches 11. */
  intervalDue(): boolean {
    if (!this.intervalPending) return false;
    this.intervalPending = false;
    this.intervalAnnounced = true;
    return true;
  }
}
