import { createHmac } from 'node:crypto';
import type { Gifts, WaitingGift } from './game/Gifts';
import { reportConfig } from './RewardReporter';

/** How often to look for new gifts, in milliseconds. Timeout and back-off are those of the match reports. */
export const giftConfig = { pollMs: 60_000 };
export interface GiftReporterOptions {
  /** Jbam's API, such as `http://api/api`. */
  apiUrl: string;
  /** Shared with Jbam (BADMINTON_SERVER_KEY); every gift is signed with it. */
  key: string;
  gifts: Gifts;
  log?(event: string, detail: Record<string, unknown>): void;
  request?: typeof fetch;
}

/**
 * Passes the waiting gifts on to Jbam, one at a time and until each is taken. The id of a gift never changes, so Jbam pays it once,
 * however often it hears of it. See `docs/jbam-gifts-api.md`: Jbam has not agreed to this yet.
 */
export class GiftReporter {
  private readonly url: string;
  private readonly log: NonNullable<GiftReporterOptions['log']>;
  private timer?: ReturnType<typeof setTimeout>;
  private failures = 0;
  private sending = false;
  private closed = false;

  constructor(private readonly options: GiftReporterOptions) {
    this.url = `${options.apiUrl.replace(/\/+$/, '')}/badminton/gifts`;
    this.log = options.log ?? (() => {});
    void this.send();
  }
  /** Stop sending; what is left goes out after the next start. */
  close(): void { this.closed = true; clearTimeout(this.timer); }

  /** Pass on what waits, then look again later. Never rejects. */
  async send(): Promise<void> {
    if (this.sending || this.closed) return;
    clearTimeout(this.timer);
    this.sending = true;
    let wait = giftConfig.pollMs;
    try {
      for (let gift = this.options.gifts.next(); gift; gift = this.options.gifts.next()) {
        const problem = await this.report(gift), id = this.idOf(gift);
        // The database may be shut by now; Jbam hears of this one again, and pays it once.
        if (this.closed) break;
        if (problem && problem !== 'HTTP 422') {
          this.options.gifts.mark(gift, 'failed');
          this.log('gift-failed', { gift: id, error: problem });
          wait = Math.min(reportConfig.maxRetryMs, reportConfig.retryMs * 2 ** this.failures++);
          break;
        }
        this.options.gifts.mark(gift, problem ? 'refused' : 'sent');
        if (problem) this.log('gift-refused', { gift: id });
        this.failures = 0;
      }
    } catch (error) { this.log('gift-queue-failed', { error: String(error) }); }
    this.sending = false;
    if (!this.closed) this.timer = setTimeout(() => void this.send(), wait);
  }
  private idOf({ account, key }: WaitingGift): string { return `${this.options.gifts.source}:${account}:${key}`; }
  /** What went wrong, or null when Jbam took it. */
  private async report(gift: WaitingGift): Promise<string | null> {
    const { account, title, text, coins, at, until } = gift;
    const body = JSON.stringify({ v: 1, id: this.idOf(gift), account, title, text, coins, at: new Date(at).toISOString(), until: new Date(until).toISOString() }), { key, request = fetch } = this.options;
    try {
      const response = await request(this.url, { method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(reportConfig.timeoutMs),
        headers: { accept: 'application/json', 'content-type': 'application/json', 'x-badminton-signature': createHmac('sha256', key).update(body).digest('hex') } });
      return response.ok ? null : `HTTP ${response.status}`;
    } catch (error) { return String(error); }
  }
}
