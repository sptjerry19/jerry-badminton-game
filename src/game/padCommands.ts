import type { PadButton } from '../core/GamepadInput';
import type { TrainingMode } from './GameConfig';

/** Drills in the order of the keys 1 to 5. */
const DRILLS: readonly TrainingMode[] = ['smash', 'defense', 'net', 'serve', 'free'];
export interface PadPlace { readonly training: boolean; readonly doubles: boolean; readonly online: boolean; readonly mode: TrainingMode }

/**
 * The key a button stands for on court, beside strokes and movement: drills in training, calls to the partner in doubles,
 * phrases for the opponent online. Null when it means nothing there.
 */
export function padCommand(button: PadButton, { training, doubles, online, mode }: PadPlace): string | null {
  if (training) {
    const next = (step: number) => 'Digit' + ((DRILLS.indexOf(mode) + step + DRILLS.length) % DRILLS.length + 1);
    return { up: 'KeyT', down: 'KeyB', select: 'KeyR', left: next(-1), right: next(1) }[button as string] ?? null;
  }
  // The three calls take the first digits, so the first phrase is the fourth.
  if (doubles) return { up: 'Digit1', left: 'Digit2', right: 'Digit3', down: online ? 'Digit4' : null }[button as string] ?? null;
  return online ? { up: 'Digit1', right: 'Digit2', down: 'Digit3', left: 'Digit4' }[button as string] ?? null : null;
}
