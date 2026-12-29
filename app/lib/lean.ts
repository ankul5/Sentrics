// Bike lean from GPS. In a steady corner a bike must lean by atan(v * w / g),
// where v is speed and w is how fast the heading turns. The helmet can't measure
// this: a rider's head stays level, and nodding would look like a huge lean.
// It is an estimate; GPS gives one reading a second, so quick flicks read low.

export type LeanSample = { t: number; speedMs: number | null; headingDeg: number | null; accuracyM: number | null };

const G = 9.81;
const MIN_SPEED_MS = 20 / 3.6; // GPS heading wanders below this
const MAX_ACCURACY_M = 15;
const MAX_LEAN_DEG = 55; // beyond road tyres: a GPS glitch

const usable = (p: LeanSample) =>
  p.speedMs != null &&
  p.speedMs >= MIN_SPEED_MS &&
  p.headingDeg != null &&
  p.headingDeg >= 0 &&
  p.accuracyM != null &&
  p.accuracyM <= MAX_ACCURACY_M;

/** Heading change in degrees per second, the short way round. */
function turnRate(a: LeanSample, b: LeanSample) {
  const turn = ((b.headingDeg! - a.headingDeg! + 540) % 360) - 180;
  return turn / ((b.t - a.t) / 1000);
}

/** Tracks the biggest lean of a ride. */
export function createLeanMeter() {
  let last: LeanSample[] = [];
  let max = 0;
  return {
    add(p: LeanSample) {
      const prev = last[last.length - 1];
      const gap = prev ? p.t - prev.t : 1000;
      if (gap < 400) return; // duplicate fix
      if (!usable(p)) {
        last = [];
        return;
      }
      last = gap > 2500 ? [p] : [...last.slice(-2), p];
      if (last.length < 3) return;
      const r1 = turnRate(last[0], last[1]);
      const r2 = turnRate(last[1], last[2]);
      // Both seconds must turn the same way, and the gentler one counts, so a
      // single bad GPS heading can't set a record.
      if (r1 * r2 <= 0) return;
      const rate = (Math.min(Math.abs(r1), Math.abs(r2)) * Math.PI) / 180;
      const speed = Math.min(...last.map((x) => x.speedMs!));
      const lean = (Math.atan((speed * rate) / G) * 180) / Math.PI;
      if (lean <= MAX_LEAN_DEG) max = Math.max(max, lean);
    },
    /** Whole degrees, or null when the ride had no real corner. */
    max: () => (max >= 5 ? Math.round(max) : null),
  };
}

/** Biggest helmet tilt, using the middle of three readings so one bump doesn't count. */
export function createTiltMeter() {
  let last: number[] = [];
  let max: number | null = null;
  return {
    add(deg: number) {
      last = [...last.slice(-2), deg];
      if (last.length === 3) max = Math.max(max ?? 0, [...last].sort((a, b) => a - b)[1]);
    },
    max: () => (max == null ? null : Math.round(max)),
  };
}
