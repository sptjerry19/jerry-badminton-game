/**
 * Every online-sync tunable. One tick is 1/120 s, the simulation's fixed step.
 * Sized for the D03 network table: RTT up to 180 ms, jitter 40 ms, loss 3%.
 */
export const netConfig = {
  tickRate: 120,
  /** Snapshots per second = tickRate / snapshotEveryTicks (20/s); hits and calls are also sent at once. */
  snapshotEveryTicks: 6,
  client: {
    /** Command packets per second = tickRate / sendEveryTicks (30/s); button edges are sent at once. */
    sendEveryTicks: 4,
    /** Commands should reach the server this many ticks before they are due. */
    leadSafetyTicks: 2,
    /** Share of packets the lead waits for; a later one is covered by the repeat in the next packet. */
    leadQuantile: 0.9,
    /** Recent samples kept for the upstream and downstream clock estimates. */
    clockSamples: 64,
    /** At most one tick is skipped or repeated per this many ticks while the clock settles. */
    clockSlewTicks: 8,
    /** A larger clock error is jumped rather than slewed. */
    clockJumpTicks: 60,
    /** The opponent is drawn this far in the past, between two received positions. */
    interpolationTicks: 16,
    /** An own-position jump above this, before smoothing, counts as a correction. */
    correctionMetres: 0.01,
    /** Visible errors fade with this time constant; larger ones than the snap limits are cut at once. */
    smoothingSeconds: 0.08,
    playerSnapMetres: 1.5,
    shuttleSnapMetres: 3,
    /** Older hit events are recorded without replaying their effect. */
    effectMaxAgeTicks: 72,
  },
  server: {
    maxLeadTicks: 90,
    maxPendingCommands: 64,
    commandsPerSecond: 125,
    commandBurst: 40,
    packetsPerSecond: 150,
    packetBurst: 60,
    /** Without any packet for this long a seat's held buttons are released. */
    inputTimeoutTicks: 60,
    /** A server who still holds the shuttle after this long (15 s) has it served for them, so nobody can stall a match. */
    serveLimitTicks: 1800,
    aimLimitMetres: 8,
    echoesPerSnapshot: 4,
  },
};

export type NetConfig = typeof netConfig;
