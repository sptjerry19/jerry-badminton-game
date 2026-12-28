/** Every switch and every room, queue and connection tunable of the match server. Times are milliseconds. */
export const lobbyConfig = {
  /** Switches of the operator (ONLINE_PLAY, MATCHMAKING, QUICK_CHAT, ROOM_CHAT): all online play, the search for strangers, Quick Chat, free text in rooms. */
  online: true,
  matchmaking: true,
  chat: true,
  text: true,
  /** A socket must say a valid `hello` within this time. */
  authMs: 10_000,
  /** Tokens being checked with Jbam at once; more are refused. */
  maxPendingAuth: 32,
  /** A room without a match closes this long after its last change. */
  waitingRoomMs: 10 * 60_000,
  /** A party that searches holds a room as well: after this long without a match it stands in its waiting room again. */
  searchMs: 30 * 60_000,
  /** With an opponent in the waiting room, a player who lost the connection keeps the seat this long. */
  waitingGraceMs: 60_000,
  /** How long somebody may take to give up their seat, and how long a declined request cannot be repeated. */
  seatRequestMs: 20_000,
  /** Both must have loaded court and characters within this time. */
  loadMs: 60_000,
  inviteMs: 60_000,
  /** Invites of one room that are valid at once; the oldest goes first. */
  invitesPerRoom: 10,
  /** Time for everybody who was found to accept a match. */
  offerMs: 15_000,
  /** Strangers who have just begun to search may differ by this much ping at equal skill, or by this much skill at equal ping. */
  matchPingGapMs: 50,
  matchSkillGap: 100,
  /** The allowed difference grows with the wait (twice as much after half of this time); from here on anybody fits. */
  matchAnyoneMs: 30_000,
  /** Doubles: from the closest this many single people, and this many parties, a match is put together. Bounds the work, see `pickMatches`. */
  matchCandidates: 6,
  /** Those who wait are compared again after this long, for time alone makes more opponents acceptable. */
  matchEveryMs: 200,
  /** Bot accounts (only with ONLINE_BOTS) take the empty places of a search after a random wait between these two. */
  botWaitMs: [8_000, 20_000] as readonly [number, number],
  /** How long such a bot takes to accept a match, to load the court, and after a match to ask for another one or to go. */
  botAcceptMs: [1_000, 5_000] as readonly [number, number],
  botLoadMs: [1_000, 4_000] as readonly [number, number],
  botAfterMs: [2_000, 6_000] as readonly [number, number],
  /** How often it plays again, from 0 to 1. */
  botRematch: .6,
  /** Matches with bots begin only while at least this many rooms are free, so that they never keep people out. */
  botSpareRooms: 2,
  finishedRoomMs: 2 * 60_000,
  /** Time a dropped player has to return, during which play is paused. */
  graceMs: 30_000,
  /** All pauses one player may cause in one match, so dropping out is not a free time-out. */
  graceBudgetMs: 90_000,
  /** What coming back costs of that budget besides the pause: everybody starts afresh then, so it must not be free however short it is. */
  returnCostMs: 2_000,
  /** Play begins or resumes when both clients have spoken, or after this long. */
  readyMs: 5_000,
  /** A playing client sends about 30 packets a second; silence this long counts as a lost connection. */
  silentMs: 5_000,
  /** After the last point, wait at most this long for both clients to confirm the result. The match itself ends 2 s after that point (`config.match.resetDelay`). Keep it below `silentMs`. */
  settleMs: 4_000,
  /** A longer stall of the process is skipped, never replayed in a burst. */
  maxStallMs: 250,
  /** When the process stood still for longer than this, every deadline moves by the lost time: it was nobody's fault. */
  stallMs: 1_000,
  /** How long the result of a match is kept for a player who was away at its end, and for how many players. */
  missedResultMs: 10 * 60_000,
  missedResultCap: 500,
  /** Longest wait between two ticks while nothing is being played. */
  idleTickMs: 100,
  roomCap: 20,
  /** People in one queue; each of the four has its own. */
  queueCap: 40,
  /** Failed room codes per account: a burst, then one more each refill period. */
  joinBurst: 10,
  joinRefillMs: 6_000,
  /** Quick phrases and free text together: this many per account in any window of this length. */
  chatCount: 3,
  chatWindowMs: 10_000,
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
