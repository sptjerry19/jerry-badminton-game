import type { SeatId } from '../../src/game/types';
import type { MatchResult } from '../../src/net/MatchResult';
import type { RankedFormat } from '../../src/ranking/Ranking';

/** A room of the lobby for named accounts only, each in the named seat. Its match reaches the match hooks with this `kind` and with `event: key`. */
export interface ReservedRoom { key: string; kind: 'club' | 'tournament'; format: RankedFormat; points: 11 | 21; seats: Partial<Record<SeatId, number>> }
/** What the lobby does for tournaments and friendlies. */
export interface EventRooms {
  /** The room's code. The same key gives the same room while there is one; after a restart it is made again. Throws when there is no room free. */
  reserve(room: ReservedRoom): string;
  /** Close it, unless a match is running in it. */
  release(key: string): void;
}
/** Accounts of a team. */
export type Team = readonly number[];
const SEATS: Record<RankedFormat, readonly SeatId[]> = { singles: ['s1', 's2'], doubles: ['s1', 's2', 's3', 's4'] };

/** People of one team, as sent: whole numbers, all different, one for singles and two for doubles. Null for anything else. */
export function readTeam(value: unknown, format: RankedFormat): number[] | null {
  const size = SEATS[format].length / 2;
  return Array.isArray(value) && value.length === size && new Set(value).size === size && value.every(id => Number.isSafeInteger(id) && id > 0) ? value : null;
}
/** Code of the room for two teams, the first one on the near side; null when the lobby has none, which must not cost the page around it. */
export function roomCode(rooms: EventRooms, { teams, ...room }: Omit<ReservedRoom, 'seats'> & { teams: readonly [Team, Team] }, log: (event: string, detail: Record<string, unknown>) => void): string | null {
  try { return rooms.reserve({ ...room, seats: Object.fromEntries(teams.flat().map((id, n) => [SEATS[room.format][n], id])) }); }
  catch (error) { log('room-not-reserved', { key: room.key, error: String(error) }); return null; }
}
/** The key a finished match was reserved under. */
export const eventOf = (result: MatchResult & { event?: string }): string | null => result.event ?? null;
/** Which team won, and the points in the order of `teams`. Null for a cancelled match and for one between anybody else. */
export function teamOutcome({ won, players }: MatchResult, teams: readonly [Team, Team]): { winner: 0 | 1; score: [number, number] } | null {
  const same = (side: 'near' | 'far', team: Team) => { const ids = players.filter(p => p.side === side).map(p => p.id); return ids.length === team.length && team.every(id => ids.includes(id)); };
  const near = same('near', teams[0]) && same('far', teams[1]) ? 0 : same('near', teams[1]) && same('far', teams[0]) ? 1 : null;
  if (won === null || near === null) return null;
  const points = (side: 'near' | 'far') => players.find(p => p.side === side)!.score, score: [number, number] = [points('near'), points('far')];
  return { winner: won === 'near' ? near : near ? 0 : 1, score: near ? [score[1], score[0]] : score };
}
