import type * as THREE from 'three';
import type { MatchFlowEvents } from '../match/MatchFlow';
import type { Grade, SeatId, ShotType, Side } from './types';

export type NetHitPart = 'mesh' | 'tape' | 'post';

/** Bản đồ sự kiện; được mở rộng ở các task sau. */
export interface GameEventMap extends MatchFlowEvents {
  /** Chạm sàn lần đầu; sau đó inPlay = false. */
  shuttleLanded: { pos: THREE.Vector3; lastHitter: Side | null; academyAttemptId?:number };
  shuttleNet: { pos: THREE.Vector3; part: NetHitPart; speed: number };
  /** The shuttle crossed the centre plane below the physical net. */
  shuttleUnderNet: { pos: THREE.Vector3; lastHitter: Side };
  shuttleBody: { pos: THREE.Vector3; owner: Side; seatId?: SeatId };
  shuttleOutOfHall: { pos: THREE.Vector3 };
  /** Phát ở Task 9. */
  shuttleHit: { owner: Side; seatId?: SeatId; pos: THREE.Vector3; speed: number; shot: ShotType; grade: Grade; errorMs: number; academyAttemptId?:number };
  /** Phát ở Task 9. */
  swingMissed: { owner: Side; seatId?: SeatId; academyAttemptId?:number };
}

type Listener<K extends keyof GameEventMap> = (e: GameEventMap[K]) => void;

/** Events are queued during the fixed tick and delivered at flush(), so listeners never run mid-simulation. */
export class GameEvents {
  private listeners = new Map<string, Array<(e: never) => void>>();
  private queue: Array<{ type: keyof GameEventMap; data: unknown }> = [];
  readonly recent: Array<{ seq: number; type: string; data: unknown }> = [];
  private seq = 0;
  private academyAttempt:number|null=null;
  /** Tag only relevant events when emitted; the queued payload retains its attempt identity. */
  tagAcademyAttempt(id:number|null):void{this.academyAttempt=id;}
  get lastSeq(): number { return this.seq; }

  /** Listen until the returned function is called. */
  on<K extends keyof GameEventMap>(k: K, cb: Listener<K>): () => void {
    this.listeners.set(k, [...this.listeners.get(k) ?? [], cb as (e: never) => void]);
    return () => { this.listeners.set(k, this.listeners.get(k)!.filter(l => l !== cb)); };
  }
  emit<K extends keyof GameEventMap>(k: K, e: GameEventMap[K]): void {
    if(this.academyAttempt!==null&&(k==='shuttleHit'||k==='shuttleLanded'||k==='swingMissed')&&
      !Object.hasOwn(e as object,'academyAttemptId')){
      this.queue.push({type:k,data:{...e,academyAttemptId:this.academyAttempt}});return;
    }
    this.queue.push({ type:k, data:e });
  }
  flush(): void {
    const q = this.queue; this.queue = [];
    for (const ev of q) {
      this.recent.push({ seq: ++this.seq, type: ev.type, data: ev.data }); if (this.recent.length > 200) this.recent.shift();
      this.listeners.get(ev.type)?.forEach((cb) => cb(ev.data as never));
    }
  }
}
