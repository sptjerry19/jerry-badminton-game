import * as THREE from 'three';

export type Side = 'near' | 'far';
export type PlayerId = 'kai' | 'mai';
/** Stable match-local position in the lineup, independent of character and account. */
export type SeatId = 's1'|'s2'|'s3'|'s4';
/** Scoring team identity, independent of court side. */
export type TeamId = 'A'|'B';
/** Selectable character and motion profile, independent of input ownership and scoring. */
export type CharacterId = 'kai'|'mai'|'jerry'|'bona'|'so10'|'so9'|'pewpew'|'xemesis';
/** Where seat commands come from; an unsigned guest may have no account ID. */
export type InputSource = 'keyboard'|'bot'|'remote';
export const other = (s: Side): Side => (s === 'near' ? 'far' : 'near');
export type ShotType = 'jumpSmash' | 'halfSmash' | 'attackClear' | 'clear' | 'fastDrop' | 'drop' | 'drive' | 'lift'
  | 'block' | 'netShot' | 'serveLong' | 'serveShort';
export type Grade = 'perfect' | 'good' | 'poor';
export interface PlayerIntent {
  moveX: number; moveY: number;          // −1..1, theo hệ của facingYaw (moveY>0 = tiến)
  sprint: boolean; jumpPressed: boolean; lungePressed: boolean;
  powerHeld: boolean; powerPressed: boolean; powerReleased: boolean;  // chuột trái
  softPressed: boolean; softHeld: boolean; softReleased: boolean;  // chuột phải (nhả dùng cho giao ngắn)
  /** Press E without affecting either mouse button. */
  smashPressed?: boolean;
  /** Combined touch release. Choose the stroke on the predicted contact side. */
  autoStroke?: boolean;
  /** Optional intentional shot family for an opted-in bot return. */
  preferredShot?:ShotType;
  backHeld: boolean;                     // phím S
  facingYaw: number;                     // người: yaw camera; bot: hướng về phía người chơi/lưới
  aim: THREE.Vector3;                    // điểm ngắm trên sàn (y = 0)
  cancel: boolean;                       // mất focus / pointer lock
}
export const emptyIntent = (): PlayerIntent => ({
  moveX: 0, moveY: 0,
  sprint: false, jumpPressed: false, lungePressed: false,
  powerHeld: false, powerPressed: false, powerReleased: false,
  softPressed: false, softHeld: false, softReleased: false,
  backHeld: false,
  facingYaw: 0,
  aim: new THREE.Vector3(0, 0, 0),
  cancel: false,
});
