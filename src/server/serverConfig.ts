/** Limits of the online service. Deployment values come from the environment, see README.md. */
export const serverConfig = {
  /** Each room must get its first player within this time, and its second within the next. */
  firstPlayerMs: 20_000,
  secondPlayerMs: 5 * 60_000,
  /** A connection that has not joined a room by then is dropped. */
  joinMs: 5_000,
  /** A seat is kept this long for a player who lost the connection; the match runs on meanwhile. */
  holdMs: 30_000,
  /** Silence that counts as a lost connection even if it was never closed; a client sends 30 packets a second. */
  awayMs: 3_000,
  /** No match may hold a room longer than this, however slowly it is played. */
  matchMs: 45 * 60_000,
  /** The result stays on the wire this long after both players have it. */
  lingerMs: 2_000,
  /** A longer stall is dropped rather than replayed in a burst. */
  maxStallMs: 250,
  sweepMs: 1_000,
  /** The largest honest packet is about 6 KB. */
  maxMessageBytes: 16 * 1024,
  /** Snapshots are skipped for a connection with more than this unsent. */
  maxBacklogBytes: 256 * 1024,
  /** Create and join requests one address may make per minute. */
  requestsPerMinute: 60,
  restartMs: 1_000,
  openTimeoutMs: 2_000,
};
