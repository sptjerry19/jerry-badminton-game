import { createHmac } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { MatchResult } from '../src/net/MatchResult';

/** Report tunables, in milliseconds. The wait after a failure doubles each time, up to the largest. */
export const reportConfig = { timeoutMs: 5_000, retryMs: 1_000, maxRetryMs: 5 * 60_000 };
export interface RewardReporterOptions {
  /** Jbam's API, such as `http://api/api`. */
  apiUrl: string;
  /** Shared with Jbam (BADMINTON_SERVER_KEY); every report is signed with it. */
  key: string;
  /** Holds the reports Jbam has not taken yet, so they survive a restart; null keeps them in memory only. */
  file: string | null;
  /** Whether Jbam reads version 2 (docs/jbam-gifts-api.md): the whole record, doubles included. Otherwise it gets version 1, for singles only. */
  v2?: boolean;
  log?(event: string, detail: Record<string, unknown>): void;
  request?: typeof fetch;
}

/** Tells Jbam about each finished match, one at a time and until it is taken, so the players get their XP and coins. Jbam pays a match once, however often it hears of it. */
export class RewardReporter {
  private readonly waiting: MatchResult[] = [];
  /** Failures of each waiting report since the start, so one that always fails never holds up the others. */
  private readonly tries = new WeakMap<MatchResult, number>();
  private readonly url: string;
  private readonly log: NonNullable<RewardReporterOptions['log']>;
  private timer?: ReturnType<typeof setTimeout>;
  private failures = 0;
  private sending = false;
  private closed = false;

  constructor(private readonly options: RewardReporterOptions) {
    this.url = `${options.apiUrl.replace(/\/+$/, '')}/badminton/match-reports`;
    this.log = options.log ?? (() => {});
    try { if (options.file) this.waiting.push(...JSON.parse(readFileSync(options.file, 'utf8')) as MatchResult[]); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') this.log('report-queue-failed', { error: String(error) }); }
    void this.send();
  }
  /** Report a match. One the server had to stop pays nothing, so it is left out. Never throws. */
  add(result: MatchResult): void {
    if (result.end === 'service') return;
    // Version 1 knows two players and one winner, so doubles pay nothing until Jbam reads version 2.
    if (!this.options.v2 && result.players.length !== 2) return this.log('report-left-out', { match: result.match });
    this.waiting.push(result);
    this.save();
    void this.send();
  }
  /** Stop sending; what is left goes out after the next start. */
  close(): void { this.closed = true; clearTimeout(this.timer); }

  private async send(): Promise<void> {
    if (this.sending) return;
    clearTimeout(this.timer);
    this.sending = true;
    while (this.waiting.length && !this.closed) {
      const next = this.next(), { match } = next, problem = await this.report(next);
      if (problem === 'HTTP 422') this.log('report-refused', { match });
      else if (problem) {
        this.tries.set(next, this.failed(next) + 1);
        this.log('report-failed', { match, waiting: this.waiting.length, error: problem });
        if (!this.closed) this.timer = setTimeout(() => void this.send(), Math.min(reportConfig.maxRetryMs, reportConfig.retryMs * 2 ** this.failures++));
        break;
      }
      this.failures = 0;
      this.waiting.splice(this.waiting.indexOf(next), 1);
      this.save();
    }
    this.sending = false;
  }
  private failed(result: MatchResult): number { return this.tries.get(result) ?? 0; }
  /** The one to send now: the fewest failures, then the oldest. */
  private next(): MatchResult { return this.waiting.reduce((best, result) => this.failed(result) < this.failed(best) ? result : best); }
  /** What went wrong, or null when Jbam took it. */
  private async report(result: MatchResult): Promise<string | null> {
    // Version 1 had no seats and named the winner only by account.
    // It knows only `private` and `quick`, so ranked singles, also found through a queue between strangers, goes as `quick`.
    // Club friendlies and tournament matches go as `private`, people who arranged to meet: left out, those who played would get no XP for a real match.
    const { won: _, event: __, ...rest } = result, kind = result.kind === 'ranked' ? 'quick' : result.kind === 'club' || result.kind === 'tournament' ? 'private' : result.kind;
    const body = JSON.stringify(this.options.v2 ? result : { ...rest, v: 1, kind, players: result.players.map(({ seat: _, ...player }) => player) }), { key, request = fetch } = this.options;
    try {
      const response = await request(this.url, { method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(reportConfig.timeoutMs),
        headers: { accept: 'application/json', 'content-type': 'application/json', 'x-badminton-signature': createHmac('sha256', key).update(body).digest('hex') } });
      return response.ok ? null : `HTTP ${response.status}`;
    } catch (error) { return String(error); }
  }
  private save(): void {
    const { file } = this.options;
    if (!file) return;
    try {
      mkdirSync(dirname(file), { recursive: true });
      // Written beside it first, so a crash leaves the old list or the new one.
      writeFileSync(`${file}.new`, JSON.stringify(this.waiting), { mode: 0o600 });
      renameSync(`${file}.new`, file);
    } catch (error) { this.log('report-queue-failed', { error: String(error) }); }
  }
}
