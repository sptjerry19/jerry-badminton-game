import { CHARACTERS, ROSTER, type RosterPicks } from '../player/CharacterCatalog';
import { MatchRoster, type MatchSeat } from './MatchRoster';
import type { SeatId, Side } from './types';

/** Characters on court; doubles adds one partner on each side. */
export type CourtPicks = RosterPicks & { readonly partners?: RosterPicks };

/** Give each side its chosen partner, or one from the characters nobody picked. */
export function withPartners({ near, far, partners }: RosterPicks & { readonly partners?: Partial<RosterPicks> }): CourtPicks {
  const free = ROSTER.map(c => c.id).filter(id => ![near, far, partners?.near, partners?.far].includes(id));
  return { near, far, partners: { near: partners?.near ?? free.shift()!, far: partners?.far ?? free.shift()! } };
}

/** The lobby lineup: the player and a bot partner (s1, s2) against two bots (s3, s4). */
export function lobbyDoublesRoster(picks: CourtPicks): MatchRoster {
  const seat = (id: SeatId, side: Side, characterId: MatchSeat['characterId']): MatchSeat => ({
    id, side, teamId: side === 'near' ? 'A' : 'B', characterId, displayName: CHARACTERS[characterId].label,
    inputSource: id === 's1' ? 'keyboard' : 'bot',
  });
  const partners = picks.partners!;
  return new MatchRoster({ localControllerSeatId: 's1', viewerSeatId: 's1', seats: [
    seat('s1', 'near', picks.near), seat('s2', 'near', partners.near), seat('s3', 'far', picks.far), seat('s4', 'far', partners.far)] });
}

/** Seats of one side with the locally controlled one first: that one uses the side's main figure, the other its partner figure. */
export function mainAndPartner(roster: MatchRoster, side: Side): readonly [MatchSeat, MatchSeat] {
  const [a, b] = roster.seatsOnSide(side);
  return b!.id === roster.localControllerSeatId ? [b!, a!] : [a!, b!];
}
