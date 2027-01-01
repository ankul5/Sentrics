// Decides when the phone's GPS is worth running, from what the helmet feels.
// GPS is what drains the battery, and a helmet on a shelf needs none.

/** Riding, or picking the helmet up, shakes it harder than this. Lying still reads 1 g. */
const SHAKE_G = 1.25;
const TURN_DEG = 10;
/** Red lights and fuel stops are shorter than this. */
const STILL_MS = 10 * 60_000;

export function createMotionWatch() {
  let last = 0;
  let tilt: number | null = null;
  return {
    touch(now: number) {
      last = now;
    },
    /** True when the helmet moved. */
    feel(t: { gPeak: number; tiltDeg: number }, now: number) {
      const moved = t.gPeak > SHAKE_G || (tilt != null && Math.abs(t.tiltDeg - tilt) > TURN_DEG);
      if (moved) last = now;
      if (moved || tilt == null) tilt = t.tiltDeg;
      return moved;
    },
    still: (now: number) => now - last > STILL_MS,
  };
}

/** Slower than this counts as stopped for "Not riding": walking away from a car, or parked. */
const TRAVELLING_KMH = 8;
const STOPPED_MS = 3 * 60_000;

/** "Not riding" lasts until the car or bus stops. No GPS counts as stopped, so
 *  protection comes back rather than staying off by mistake. */
export function createPause() {
  let lastTravelling = 0;
  return {
    start(now: number) {
      lastTravelling = now;
    },
    /** True once it is time to switch protection back on. */
    over(speedKmh: number, fresh: boolean, now: number) {
      if (fresh && speedKmh >= TRAVELLING_KMH) lastTravelling = now;
      return now - lastTravelling >= STOPPED_MS;
    },
  };
}
