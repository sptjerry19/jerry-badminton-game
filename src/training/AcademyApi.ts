import { gameDown, gameErrorCode, type GameClient } from '../online/gameApi';

/** Pauses before a result whose answer was lost is sent again. */
const RETRY_MS = [2_000, 10_000, 60_000, 300_000];
/** Refusals that may be gone next time; every other one is final. */
const PASSING = ['server', 'busy', 'rate-limited', 'auth-unavailable'];
interface Run { account: number; lesson: number; id: Promise<string | null> }

/**
 * The server's record of official runs, beside the local one. Nothing here is waited for or shown: without an account,
 * a server or its table of lessons (`ACADEMY_BOARD`, the route is then unknown) the Academy goes on as before.
 * shortcut: one run at a time, as the server keeps one open session, and retries live in memory only, so a page closed
 * before the answer loses the public result; keep them in storage when the table carries prizes.
 */
export class AcademySessions {
  private run: Run | null = null;
  /** `account`: who is signed in now, null for nobody. */
  constructor(private readonly api: Pick<GameClient, 'post' | 'put'>, private readonly account: () => number | null,
    private readonly wait: (ms: number) => Promise<unknown> = ms => new Promise(done => setTimeout(done, ms))) {}
  /** An official run of this lesson begins: ask for its session. One that got none is never sent. */
  begin(lesson: number): void {
    const account = this.account();
    this.run = account === null ? null : { account, lesson, id: this.api.post<{ id: string }>('/academy/sessions', { lesson }).then(a => a.id, () => null) };
  }
  /** Ten attempts of this lesson are graded. Sent once; a lost answer is asked for again with the same session. */
  finish(lesson: number, correct: number): void {
    const run = this.run;
    if (run?.lesson !== lesson) return;
    this.run = null;
    void this.send(run, correct);
  }
  private async send({ account, id }: Run, correct: number): Promise<void> {
    const session = await id;
    for (let tries = 0; session !== null && this.account() === account; tries++) {
      try { await this.api.put('/academy/sessions/' + encodeURIComponent(session), { correct }); return; }
      catch (error) {
        if (tries >= RETRY_MS.length || !(gameDown(error) || PASSING.includes(gameErrorCode(error) ?? ''))) return;
        await this.wait(RETRY_MS[tries]);
      }
    }
  }
}
