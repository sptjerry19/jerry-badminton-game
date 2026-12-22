import { doublesServiceBox, type Box } from '../court/CourtGeometry';
import type { MatchRoster } from '../game/MatchRoster';
import { other, type SeatId, type Side } from '../game/types';
import { MatchRules } from './MatchRules';

type Pair = Record<'right' | 'left', SeatId>;

/** Doubles service order and courts (roadmap E01); scoring is shared with singles. */
export class DoublesRules extends MatchRules {
  private readonly pairs: Record<Side, Pair>;

  /** The chosen first server and first receiver start in their right courts, partners in the left. */
  constructor(pointsToWin: 21 | 11, roster: MatchRoster, firstServer: SeatId, firstReceiver: SeatId) {
    const server = roster.seat(firstServer), receiver = roster.seat(firstReceiver);
    if (roster.seats.length !== 4 || !server || !receiver || server.side === receiver.side) {
      throw new Error('Doubles requires four seats and an opposing first server and receiver');
    }
    super(pointsToWin, server.side);
    const pair = (right: SeatId, side: Side): Pair =>
      ({ right, left: roster.seatsOnSide(side).find(seat => seat.id !== right)!.id });
    this.pairs = { [server.side]: pair(firstServer, server.side),
      [receiver.side]: pair(firstReceiver, receiver.side) } as Record<Side, Pair>;
  }

  /** Partners swap courts only after winning a rally on their own serve. */
  override awardRally(winner: Side): void {
    if (this.winner()) return;
    if (winner === this.server) {
      const { right, left } = this.pairs[winner];
      this.pairs[winner] = { right: left, left: right };
    }
    super.awardRally(winner);
  }

  /** The only player allowed to serve now. */
  serverSeat(): SeatId { return this.pairs[this.server][this.serviceCourt()]; }

  /** The only player allowed to return this serve. */
  override receiverSeat(): SeatId { return this.pairs[other(this.server)][this.serviceCourt()]; }

  /** Service court a seat stands in, from that player's own viewpoint. */
  courtOf(id: SeatId): 'right' | 'left' {
    return this.pairs.near.right === id || this.pairs.far.right === id ? 'right' : 'left';
  }

  /** The receiver's diagonally opposite doubles service box. */
  override receiverBox(): Box { return doublesServiceBox(other(this.server), this.serviceCourt()); }

  /** The server's own doubles service box. */
  override serverBox(): Box { return doublesServiceBox(this.server, this.serviceCourt()); }
}
