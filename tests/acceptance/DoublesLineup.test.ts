import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { blocksView } from '../../src/fx/SeatMarkers';
import { lobbyDoublesRoster, mainAndPartner, withPartners } from '../../src/game/DoublesLineup';
import { MatchRoster } from '../../src/game/MatchRoster';
import { ROSTER } from '../../src/player/CharacterCatalog';

describe('E03-01 · Đội hình đôi từ sảnh', () => {
  it('gives every pick two unused partners and one local seat', () => {
    for (const { id: near } of ROSTER) for (const { id: far } of ROSTER) {
      const { partners } = withPartners({ near, far });
      expect(new Set([near, far, partners!.near, partners!.far]).size).toBe(near === far ? 3 : 4);
    }
    const roster = lobbyDoublesRoster(withPartners({ near: 'kai', far: 'mai' }));
    expect(roster.seats.map(s => s.inputSource)).toEqual(['keyboard', 'bot', 'bot', 'bot']);
  });
  it('puts the local seat first on its side, whatever its number', () => {
    const base = lobbyDoublesRoster(withPartners({ near: 'kai', far: 'mai' }));
    const roster = new MatchRoster({ localControllerSeatId: 's4', viewerSeatId: 's4',
      seats: base.seats.map(s => ({ ...s, inputSource: s.id === 's4' ? 'keyboard' : 'bot' })) });
    expect(mainAndPartner(roster, 'far').map(s => s.id)).toEqual(['s4', 's3']);
    expect(mainAndPartner(roster, 'near').map(s => s.id)).toEqual(['s1', 's2']);
  });
});

describe('E02-05 · Đồng đội che camera', () => {
  const camera = new Vector3(0, 2, 8), target = new Vector3(0, 1, 2);
  it('fades only a player between the camera and a target', () => {
    expect(blocksView(camera, [target], new Vector3(0, 0, 5))).toBe(true);
    expect(blocksView(camera, [target], new Vector3(1.5, 0, 5))).toBe(false);
    expect(blocksView(camera, [target], new Vector3(0, 0, 0))).toBe(false);
  });
});
