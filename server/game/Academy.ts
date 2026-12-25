import { randomUUID } from 'node:crypto';
import { ApiError, type GameApi } from './GameApi';
import type { GameStore } from './GameStore';

/** Tunables of Academy sessions. */
export const academyConfig = {
  lessons: 12,
  /** Attempts of one official run. */
  attempts: 10,
  /** Nobody plays ten attempts faster than this; a session left open longer than this is over. */
  minMs: 30_000,
  maxMs: 2 * 3600_000,
};
const TABLES = `CREATE TABLE lesson_sessions (id TEXT PRIMARY KEY, account INTEGER NOT NULL REFERENCES members(id), lesson INTEGER NOT NULL,
  started INTEGER NOT NULL, correct INTEGER, finished INTEGER) STRICT;
  CREATE INDEX lesson_results ON lesson_sessions (lesson, account);`;
const whole = (value: unknown, from: number, to: number): value is number => Number.isInteger(value) && (value as number) >= from && (value as number) <= to;

/**
 * Lessons done with a session of this server: one result each, for the account that began it, in a possible time.
 * That is all it proves. The lesson runs in the player's browser, so a changed client can report any number; do not
 * switch this on for prizes before the server plays the attempts itself. Records without a session never get here.
 */
export class Academy {
  constructor(private readonly store: GameStore, api: GameApi) {
    store.migrate('academy', [TABLES]);
    api.route('POST', '/academy/sessions', ({ user, body: { lesson }, now }) => {
      if (!whole(lesson, 1, academyConfig.lessons)) throw new ApiError(400, 'bad-request');
      const id = randomUUID();
      store.transaction(() => {
        // One at a time, so that sessions nobody finishes do not pile up.
        store.sql('DELETE FROM lesson_sessions WHERE account = ? AND correct IS NULL').run(user.id);
        store.sql('INSERT INTO lesson_sessions (id, account, lesson, started) VALUES (?, ?, ?, ?)').run(id, user.id, lesson, now);
      });
      return { id };
    }).route('PUT', '/academy/sessions/:id', ({ user, params, body, now }) => this.finish(user.id, params.id, body.correct, now));
  }
  /** The first result stands; sending another returns it. */
  private finish(account: number, id: string, correct: unknown, now: number): { lesson: number; correct: number } {
    if (!whole(correct, 0, academyConfig.attempts)) throw new ApiError(400, 'bad-request');
    return this.store.transaction(() => {
      const session = this.store.sql<{ lesson: number; started: number; correct: number | null }>('SELECT lesson, started, correct FROM lesson_sessions WHERE id = ? AND account = ?').get(id, account);
      if (!session) throw new ApiError(404, 'not-found');
      if (session.correct !== null) return { lesson: session.lesson, correct: session.correct };
      const took = now - session.started;
      if (took < academyConfig.minMs) throw new ApiError(409, 'too-fast');
      if (took > academyConfig.maxMs) throw new ApiError(409, 'session-expired');
      this.store.sql('UPDATE lesson_sessions SET correct = ?, finished = ? WHERE id = ?').run(correct, now, id);
      return { lesson: session.lesson, correct };
    });
  }
}
