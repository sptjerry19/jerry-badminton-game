import type { RankedSwitch } from '../../src/operator/OperatorApi';
import { ApiError, type GameApi } from './GameApi';
import type { GameStore } from './GameStore';

/** Every change stays, so it can be seen who did what; the last one holds. */
const TABLES = `
  CREATE TABLE switch_changes (id INTEGER PRIMARY KEY, name TEXT NOT NULL, open INTEGER NOT NULL, operator INTEGER NOT NULL REFERENCES members(id), at INTEGER NOT NULL) STRICT;`;

/** What an operator can open and close while the server runs. Casual play does not depend on any of it. */
export class Switches {
  private readonly heard: ((open: boolean) => void)[] = [];
  /** `ranked`: the value until an operator sets one. False holds ranked play closed, also against what was set before. */
  constructor(private readonly store: GameStore, api: GameApi, private readonly options: { ranked: boolean }) {
    store.migrate('switches', [TABLES]);
    const operator = (user: { id: number }) => { if (!api.operator(user)) throw new ApiError(404, 'not-found'); };
    api.route('GET', '/operator/switches', ({ user }) => { operator(user); return this.state(); })
      .route('PUT', '/operator/switches/ranked', ({ user, body: { open }, now }) => {
        operator(user);
        if (typeof open !== 'boolean') throw new ApiError(400, 'bad-request');
        this.set(open, user.id, now);
        return this.state();
      });
  }
  /** Whether ranked play is open now. */
  get ranked(): boolean { return this.options.ranked && (this.last()?.open ?? 1) === 1; }
  /** Be told after ranked play was opened or closed. Not called for the value at the start: read `ranked` for that. */
  onChange(listener: (open: boolean) => void): void { this.heard.push(listener); }

  private set(open: boolean, operator: number, now: number): void {
    if (open && !this.options.ranked) throw new ApiError(409, 'ranked-locked');
    if (open === this.ranked) return;
    this.store.sql("INSERT INTO switch_changes (name, open, operator, at) VALUES ('ranked', ?, ?, ?)").run(Number(open), operator, now);
    for (const listener of this.heard) listener(open);
  }
  private last(): { open: number; by: string; at: number } | undefined {
    return this.store.sql<{ open: number; by: string; at: number }>("SELECT open, name AS by, at FROM (SELECT open, operator, at FROM switch_changes WHERE name = 'ranked' ORDER BY id DESC LIMIT 1) JOIN members ON members.id = operator").get();
  }
  private state(): RankedSwitch {
    const last = this.last();
    return { open: this.ranked, locked: !this.options.ranked, changed: last ? { by: last.by, at: last.at } : null };
  }
}
