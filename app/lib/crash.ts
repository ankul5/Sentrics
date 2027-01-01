// Tells a crash from a dropped helmet, using the phone's speed around the hit.
// The helmet may report a hit late (Bluetooth often breaks in a crash), so this
// judges the moment of the hit, not the moment the news arrives.

export type SpeedPoint = { t: number; v: number };
export type Verdict = 'crash' | 'wait' | 'no';

/** The helmet resends hits up to 2 minutes old. Keep enough speed to judge the oldest. */
const KEEP_MS = 150_000;
/** Parked rule: slower than this before the hit is not a crash. 10 s back, because
 *  the helmet reports lying upside down only after a while. */
const RIDING_KMH = 15;
const BEFORE_MS = 10_000;
/** A sliding bike, or slow GPS, can take several seconds to read as stopped. */
const STOPPED_KMH = 5;
const SETTLE_MS = 3_000;
const WATCH_MS = 10_000;
/** GPS arrives every second. Silence this long after a hit means the phone took the hit too. */
const GPS_LOST_MS = 4_000;

export function addSpeed(history: SpeedPoint[], p: SpeedPoint): SpeedPoint[] {
  return [...history.filter((x) => p.t - x.t < KEEP_MS), p];
}

/** Speeds in force between two moments, including the one already in force at the start. */
function between(history: SpeedPoint[], from: number, to: number) {
  const inside = history.filter((p) => p.t > from && p.t <= to);
  const before = history.filter((p) => p.t <= from).pop();
  return (before ? [before, ...inside] : inside).map((p) => p.v);
}

/** @param gpsOn points should be arriving every second, so a gap means something. */
export function judgeHit(history: SpeedPoint[], hitAt: number, now: number, gpsOn: boolean): Verdict {
  if (Math.max(0, ...between(history, hitAt - BEFORE_MS, hitAt)) < RIDING_KMH) return 'no';
  if (now - hitAt < SETTLE_MS) return 'wait';

  const last = history[history.length - 1];
  const windowEnd = hitAt + WATCH_MS;
  if (gpsOn && last.t <= windowEnd && now - last.t > GPS_LOST_MS) return 'crash';

  // Riding again since then: a pothole and a red light, not a crash.
  if (last.v < RIDING_KMH) {
    const stopped = between(history, hitAt + SETTLE_MS, Math.min(now, windowEnd)).some((v) => v < STOPPED_KMH);
    const lostForAWhile =
      gpsOn &&
      history.some((p, i) => {
        const next = history[i + 1];
        return next && next.t > hitAt && p.t <= windowEnd && next.t - p.t > GPS_LOST_MS;
      });
    if (stopped || lostForAWhile) return 'crash';
  }
  return now - hitAt < WATCH_MS + GPS_LOST_MS ? 'wait' : 'no';
}
