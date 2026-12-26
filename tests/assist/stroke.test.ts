import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { config } from '../../src/game/GameConfig';
import { GameEvents } from '../../src/game/GameEvents';
import { emptyIntent } from '../../src/game/types';
import { PlayerController } from '../../src/player/PlayerController';
import type { Button } from '../../src/shots/ShotTable';
import { SwingSystem } from '../../src/shots/SwingSystem';
import { ShuttleController } from '../../src/shuttle/ShuttleController';

/** One combined press and release with the cork at height `y`, aimed at depth `z`. */
function strokeWith(button: Button, y: number, z: number) {
  const events = new GameEvents(), owner = new PlayerController('kai', 'near'), shuttle = new ShuttleController(events);
  owner.pos.set(0, 0, 3);
  const swing = new SwingSystem(owner, { racketFaceWorld: out => out }, events, () => .5), i = emptyIntent();
  i.autoStroke = true;
  if (button === 'soft') i.softPressed = i.softReleased = true; else i.powerPressed = i.powerReleased = true;
  i.aim.set(1.6, 0, z);
  shuttle.launch(new Vector3(.55, y, 2.5), new Vector3(), 'far');
  swing.update(config.physics.fixedDt, i, shuttle);
  return swing.shot;
}

it.each([[2, -5.6, 'clear'], [1, -5.6, 'lift'], [.5, -5.6, 'lift'], [2, -1.2, 'drop'], [1, -1.2, 'drop'], [.5, -1.2, 'drop']] as const)(
  'C09-02 · cầu cao %s m, đích z=%s cho cú %s', (y, z, shot) => { expect(strokeWith('soft', y, z)).toBe(shot); });

it('nút Đánh cảm ứng hiện tại vẫn tạt cầu ngang vai', () => { expect(strokeWith('power', 1, -5.6)).toBe('drive'); });
