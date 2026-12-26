import type { CharacterId, Side } from '../game/types';

export interface RosterCharacter {
  readonly id: CharacterId;
  readonly label: string;
  readonly avatar: string;
  readonly model: string;
  /** Presentation only; not used by the fixed-step player, swing or racket. */
  readonly expression: { readonly readyTilt: number; readonly successTilt: number };
}

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;
const portrait = (id: CharacterId) => asset(`models/roster/${id}.webp`);
const model = (id: Exclude<CharacterId, 'kai'>) => asset(`models/roster/${id}.glb`);

export const CHARACTERS: Readonly<Record<CharacterId, RosterCharacter>> = {
  kai: { id: 'kai', label: 'Kai', model: asset('models/athlete.glb'), avatar: portrait('kai'),
    expression: { readyTilt: 0, successTilt: 0 } },
  mai: { id: 'mai', label: 'Mai', model: model('mai'), avatar: portrait('mai'),
    expression: { readyTilt: -.08, successTilt: -.19 } },
  jerry: { id: 'jerry', label: 'Jerry', model: model('jerry'), avatar: portrait('jerry'),
    expression: { readyTilt: .04, successTilt: .14 } },
  bona: { id: 'bona', label: 'Bona', model: model('bona'), avatar: portrait('bona'),
    expression: { readyTilt: .10, successTilt: .22 } },
  so10: { id: 'so10', label: 'MessBa', model: model('so10'), avatar: portrait('so10'),
    expression: { readyTilt: -.03, successTilt: -.12 } },
  so9: { id: 'so9', label: 'RoNalđộ', model: model('so9'), avatar: portrait('so9'),
    expression: { readyTilt: .05, successTilt: .16 } },
  pewpew: { id: 'pewpew', label: 'PewPew', model: model('pewpew'), avatar: portrait('pewpew'),
    expression: { readyTilt: -.05, successTilt: -.16 } },
  xemesis: { id: 'xemesis', label: 'Xemesis', model: model('xemesis'), avatar: portrait('xemesis'),
    expression: { readyTilt: .06, successTilt: .18 } },
};
export const ROSTER = Object.values(CHARACTERS);
export type RosterPicks = Readonly<Record<Side, CharacterId>>;
export const DEFAULT_ROSTER_PICKS: RosterPicks = { near: 'kai', far: 'mai' };
export function rosterCharacterId(value: unknown, fallback: CharacterId): CharacterId {
  return typeof value === 'string' && Object.hasOwn(CHARACTERS, value) ? value as CharacterId : fallback;
}

/** Team colour comes from the seat, not the character. Duplicate roster picks stay legible. */
export function rosterTeamPalette(side: Side): Record<string, number> | undefined {
  return side === 'far' ? { Jacket: 0xff6824 } : undefined;
}
