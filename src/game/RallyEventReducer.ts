/** One unfiltered record from the GameEvents journal. */
export interface RallyLogEvent {
  readonly seq: number;
  readonly type: string;
  readonly data?: unknown;
}

/** A rally whose serve and end boundaries were both observed. */
export interface MeasuredRally {
  readonly hits: number;
  readonly start: RallyLogEvent;
  readonly shots: readonly RallyLogEvent[];
  readonly end: RallyLogEvent;
}

/** Immutable incremental state for one measured run. */
export interface RallyMeasure {
  readonly lastSeq: number;
  readonly pendingHits: number | null;
  readonly pendingStart: RallyLogEvent | null;
  readonly pendingShots: readonly RallyLogEvent[];
  readonly completed: readonly MeasuredRally[];
  readonly qualifying: number;
  readonly incomplete: boolean;
}

/** Start from the journal watermark obtained before simulation. */
export function createRallyMeasure(lastSeq = 0): RallyMeasure {
  return { lastSeq, pendingHits: null, pendingStart: null, pendingShots: [], completed: [], qualifying: 0, incomplete: false };
}

/** Deduplicate replays and invalidate a measurement on any journal gap. */
export function reduceRallyEvents(state: RallyMeasure, batch: readonly RallyLogEvent[]): RallyMeasure {
  let { lastSeq, pendingHits, pendingStart, qualifying, incomplete } = state; let pendingShots = [...state.pendingShots];
  const completed = [...state.completed];
  for (const event of batch) {
    if (event.seq <= lastSeq) continue;
    if (event.seq !== lastSeq + 1) {
      incomplete = true;
      pendingHits = null; pendingStart = null; pendingShots = [];
    }
    lastSeq = event.seq;
    if (event.type === 'serveReady') { pendingHits = 0; pendingStart = event; pendingShots = []; }
    else if (event.type === 'shuttleHit' && pendingHits !== null) { pendingHits++; pendingShots.push(event); }
    else if (event.type === 'rallyEnded' && pendingHits !== null && pendingStart) {
      completed.push({ hits: pendingHits, start: pendingStart, shots: pendingShots, end: event });
      if (pendingHits >= 4) qualifying++;
      pendingHits = null; pendingStart = null; pendingShots = [];
    }
  }
  return { lastSeq, pendingHits, pendingStart, pendingShots, completed, qualifying, incomplete };
}
