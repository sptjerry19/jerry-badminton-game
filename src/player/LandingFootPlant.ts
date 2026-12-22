import { Quaternion, Vector3 } from 'three';
import { config } from '../game/GameConfig';
import { athlete } from './Athlete';
import type { Pose } from './Pose';
import { plantLeg } from './poses/Limbs';
import type { LocoCtx, LocoMode } from './poses/Locomotion';

const SIDES = ['L', 'R'] as const;
const SETTLE_LEAD = .135; // Begin opening the legs shortly before touching down.
const SETTLE_SPAN = .125;
const STATIONARY_SPEED = .001;
const NEUTRAL_HALF_STANCE = .072; // Match the existing idle stance in Locomotion.

/** Lower-body projection for vertical stationary landings, never for moving or diving. */
export class LandingFootPlant {
  private prepared = false;
  private readonly thigh = new Vector3();
  private readonly shin = new Vector3();
  private readonly upperRotation = new Quaternion();
  private readonly lowerRotation = new Quaternion();
  private readonly kneeRotation = new Quaternion();

  apply(pose: Pose, loco: LocoCtx, mode: LocoMode, upperActive: boolean): void {
    const height = loco.heightAboveCourt;
    const stationary = height !== undefined && Number.isFinite(height) &&
      loco.lunge === 'none' && loco.speed <= STATIONARY_SPEED && !loco.hasPlanarInput;
    const canKeepPlant = mode === 'land' || (mode === 'idle' && !upperActive);
    if (!stationary || (!loco.grounded && loco.vy >= 0) || (loco.grounded && !canKeepPlant)) {
      this.prepared = false;
      return;
    }

    let amount = 1;
    if (!loco.grounded) {
      const gravity = config.jump.gravity;
      const untilGround = (loco.vy + Math.sqrt(loco.vy ** 2 + 2 * gravity * Math.max(0, height))) / gravity;
      const t = Math.max(0, Math.min(1, (SETTLE_LEAD - untilGround) / SETTLE_SPAN));
      if (t === 0) return;
      this.prepared = true;
      amount = t * t * (3 - 2 * t);
    } else if (!this.prepared) return;

    // Invert the rig's horizontal squash so planted soles do not move as the hips absorb impact.
    const neutralXZ = Math.sqrt(pose.squash);
    for (const side of SIDES) {
      const sign = side === 'L' ? -1 : 1;
      const targetX = sign * (athlete.hipX + NEUTRAL_HALF_STANCE) * neutralXZ - pose.rootOffset.x;
      const targetZ = -pose.rootOffset.z;
      let x = targetX, z = targetZ, lift = 0;
      if (!loco.grounded) {
        const a = athlete;
        this.upperRotation.setFromEuler(pose.rot[`leg${side}`]);
        this.lowerRotation.copy(this.upperRotation).multiply(this.kneeRotation.setFromEuler(pose.rot[`knee${side}`]));
        this.thigh.set(sign * (a.kneeX - a.hipX), a.kneeY - a.hipY, -a.kneeZ).applyQuaternion(this.upperRotation);
        this.shin.set(sign * (a.ankleX - a.kneeX), a.ankleY - a.kneeY, a.kneeZ).applyQuaternion(this.lowerRotation);
        const ankleX = sign * a.hipX + this.thigh.x + this.shin.x;
        const ankleY = a.hipY + this.thigh.y + this.shin.y;
        const ankleZ = this.thigh.z + this.shin.z;
        x = ankleX + (targetX - ankleX) * amount;
        z = ankleZ + (targetZ - ankleZ) * amount;
        lift = Math.max(0, (ankleY - a.ankleY) * pose.squash + pose.rootOffset.y) * (1 - amount);
      }
      plantLeg(pose, side, -z, x - sign * athlete.hipX, lift);
    }
  }
}
