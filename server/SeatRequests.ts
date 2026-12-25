import type { SeatRequest } from '../src/net/LobbyProtocol';

interface Open { readonly from: number; readonly to: number; until: number; declined: boolean }

/** Who asked whom for a seat in one room. One open request per person; a declined one stays until it runs out, whatever the asker does meanwhile, so nobody can be pestered. */
export class SeatRequests {
  private open: Open[] = [];

  /** Ask `to` for their seat. True when both want it: `to` had asked `from` already. */
  ask(from: number, to: number, until: number): boolean {
    if (this.open.some(r => r.from === to && r.to === from && !r.declined)) return true;
    if (this.open.some(r => r.from === from && r.declined && r.to === to)) return false;
    this.open = [...this.open.filter(r => r.from !== from || r.declined), { from, to, until, declined: false }];
    return false;
  }
  /** `to` answers `from`; true when the two may change places now. */
  answer(from: number, to: number, ok: boolean): boolean {
    const request = this.open.find(r => r.from === from && r.to === to && !r.declined);
    if (request && !ok) request.declined = true;
    return Boolean(request) && ok;
  }
  /** Somebody moved, left or lost the connection: nothing asked by or of them holds any more. A no they were given does. */
  forget(...ids: number[]): void { this.open = this.open.filter(r => !ids.includes(r.to) && (r.declined || !ids.includes(r.from))); }
  clear(): void { this.open = []; }
  /** Drop what has run out; true when that changed anything. */
  expire(now: number): boolean {
    const before = this.open.length;
    this.open = this.open.filter(r => now < r.until);
    return this.open.length !== before;
  }
  /** Give back time in which the server stood still. */
  forgive(lost: number): void { for (const r of this.open) r.until += lost; }
  list(now: number): SeatRequest[] {
    return this.open.map(({ from, to, until, declined }) => ({ from, to, ms: Math.max(0, until - now), ...(declined && { declined: true as const }) }));
  }
}
