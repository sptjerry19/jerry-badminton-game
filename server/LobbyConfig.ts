/** Every room, queue and connection tunable of the match server. Times are milliseconds. */
export const lobbyConfig = {
  /** A socket must say a valid `hello` within this time. */
  authMs: 10_000,
  /** Tokens being checked with Jbam at once; more are refused. */
  maxPendingAuth: 32,
  waitingRoomMs: 10 * 60_000,
  finishedRoomMs: 2 * 60_000,
  /** Time a dropped player has to return, during which play is paused. */
  graceMs: 30_000,
  /** All pauses one player may cause in one match, so dropping out is not a free time-out. */
  graceBudgetMs: 90_000,
  /** Play begins or resumes when both clients have spoken, or after this long. */
  readyMs: 5_000,
  /** A playing client sends about 30 packets a second; silence this long counts as a lost connection. */
  silentMs: 5_000,
  /** After the last point, wait at most this long for both clients to confirm the result. */
  settleMs: 3_000,
  /** A longer stall of the process is skipped, never replayed in a burst. */
  maxStallMs: 250,
  /** Longest wait between two ticks while nothing is being played. */
  idleTickMs: 100,
  roomCap: 20,
  queueCap: 40,
  /** Failed room codes per account: a burst, then one more each refill period. */
  joinBurst: 10,
  joinRefillMs: 6_000,
  /** Message budget per socket. An input costs 1, anything else `requestCost`. */
  messagesPerSecond: 200,
  messageBurst: 400,
  requestCost: 10,
  /** A socket this far over its budget is closed. */
  maxOverBudget: 1_000,
  /** Unsent bytes above which snapshots are skipped, and above which the socket is given up. */
  snapshotBufferBytes: 32 * 1024,
  maxBufferBytes: 1024 * 1024,
};
export type LobbyConfig = typeof lobbyConfig;
