import type { CharacterId } from '../game/types';

/** Pose curves use a racket-relative frame. The rig converts it to the
 * anatomical side once, including grip and shoe targets. */
export interface MotionStyle {
  readonly hand: 1 | -1;
  readonly splitTime: number;
  readonly splitWidth: number;
  readonly guard: number;
  readonly stride: number;
  readonly retreatTurn: number;
  readonly kneeSwitch: number;
  readonly lungePlant: number;
  readonly shoulderLoad: number;
  readonly finishTurn: number;
  readonly netBrush: number;
  readonly freeArm: number;
}

/** Original timing for characters without a specialist profile. */
export const neutralMotion: MotionStyle = {
  hand: 1, splitTime: .3, splitWidth: .063, guard: .93, stride: 1,
  retreatTurn: .46, kneeSwitch: .55, lungePlant: .72,
  shoulderLoad: .32, finishTurn: .32, netBrush: .42, freeArm: 1.52,
};

/** Kai uses a quick split and a compact right-handed recovery.
 * Mai waits longer over a wider base and unwinds through her left shoulder. */
export const motionStyles: Readonly<Record<CharacterId, MotionStyle>> = {
  kai: {
    hand: 1, splitTime: .255, splitWidth: .054, guard: 1.06, stride: .91,
    retreatTurn: .37, kneeSwitch: .44, lungePlant: .63,
    shoulderLoad: .25, finishTurn: .24, netBrush: .33, freeArm: 1.39,
  },
  mai: {
    hand: -1, splitTime: .345, splitWidth: .081, guard: .76, stride: 1.09,
    retreatTurn: .65, kneeSwitch: .64, lungePlant: .79,
    shoulderLoad: .5, finishTurn: .51, netBrush: .56, freeArm: 1.72,
  },
  jerry: neutralMotion,
  bona: neutralMotion,
  so10: neutralMotion,
  so9: neutralMotion,
  pewpew: neutralMotion,
  xemesis: neutralMotion,
};
