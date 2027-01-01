// Follows a rider along a route and decides what to say, and when. No app imports,
// so it can be tested alone. Distances are in metres, speeds in metres per second.
export type Turn = 'left' | 'right' | 'straight' | 'uturn' | 'roundabout';
export type Step = { lat: number; lng: number; text: string; turn: Turn; metres: number };
export type Route = {
  /** Points along the road: lat, lng, lat, lng… times 100,000. */
  line: number[];
  steps: Step[];
  metres: number;
  seconds: number;
};
export type Spot = { lat: number; lng: number; speed: number; accuracy?: number | null; /** False when this position was already used. */ fresh?: boolean };

export type Cue =
  | { kind: 'start'; text: string }
  /** In so many metres, do this. */
  | { kind: 'soon'; metres: number; text: string }
  /** Do this now. `then` is another turn right behind it. */
  | { kind: 'now'; text: string; then: string | null }
  | { kind: 'ahead'; metres: number }
  | { kind: 'arriving'; metres: number }
  | { kind: 'arrived' };

export type Progress = {
  /** What to say now, if anything. Call `said(cue)` once it was really spoken. */
  cue: Cue | null;
  /** The rider has left the route. */
  lost: boolean;
  /** The turn coming up. Null when only the destination is left. */
  next: { text: string; turn: Turn; metres: number } | null;
  left: number;
  secondsLeft: number;
};

const OFF_M = 45;
/** Before joining the route: car parks and house drives aren't on any map. */
const START_OFF_M = 150;
const LOST_AFTER = 5;
const ARRIVE_M = 30;
/** Below this GPS wanders by itself. */
const MOVING = 1.5;

const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));

export function createGuide(route: Route) {
  const n = route.line.length / 2;
  const squeeze = Math.cos((route.line[0] / 1e5) * (Math.PI / 180));
  // One 100,000th of a degree is 1.1132 m going north, and less going east.
  const xs = Array.from({ length: n }, (_, i) => route.line[i * 2 + 1] * squeeze * 1.1132);
  const ys = Array.from({ length: n }, (_, i) => route.line[i * 2] * 1.1132);
  const far: number[] = [0];
  for (let i = 1; i < n; i++) far.push(far[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]));
  const total = far[n - 1];

  /** The closest point on the route between two distances along it. */
  const closest = (lat: number, lng: number, from: number, to: number) => {
    const x = lng * 1e5 * squeeze * 1.1132;
    const y = lat * 1e5 * 1.1132;
    let best = { off: Infinity, along: from };
    for (let i = 1; i < n; i++) {
      if (far[i] < from || far[i - 1] > to) continue;
      const dx = xs[i] - xs[i - 1];
      const dy = ys[i] - ys[i - 1];
      const long = far[i] - far[i - 1];
      const t = long ? clamp(((x - xs[i - 1]) * dx + (y - ys[i - 1]) * dy) / (long * long), 0, 1) : 0;
      const along = clamp(far[i - 1] + t * long, from, to);
      const u = long ? (along - far[i - 1]) / long : 0;
      const off = Math.hypot(x - xs[i - 1] - u * dx, y - ys[i - 1] - u * dy);
      if (off < best.off) best = { off, along };
    }
    return best;
  };

  // Where each turn is along the line. The steps' own lengths say roughly where to look,
  // so a road the route uses twice isn't mixed up.
  const sum = route.steps.reduce((a, s) => a + s.metres, 0);
  const scale = sum > 0 ? total / sum : 1;
  let told = 0;
  let last = 0;
  const turns = route.steps.map((s, i) => {
    const guess = told * scale;
    told += s.metres;
    if (i === 0) return { ...s, at: 0 };
    const room = 150 + total * 0.02;
    let hit = closest(s.lat, s.lng, Math.max(last, guess - room), Math.max(last, guess + room));
    if (hit.off > 60) hit = closest(s.lat, s.lng, last, total);
    last = hit.along;
    return { ...s, at: hit.along };
  });

  let along = 0;
  let joined = false;
  let strikes = 0;
  let next = 1;
  let started = false;
  let arrived = false;
  let arriving = false;
  /** How much was said about each turn: 1 for the early warning, 2 for the turn itself. */
  const level: number[] = turns.map(() => 0);
  let ahead = 0;

  return {
    move(at: Spot): Progress {
      const v = Math.max(0, at.speed);
      let hit = closest(at.lat, at.lng, Math.max(0, along - 60), Math.min(total, along + Math.max(400, v * 15)));
      const limit = joined ? Math.max(OFF_M, Math.min(at.accuracy ?? 0, 60) * 1.5) : START_OFF_M;
      // A short cut, or GPS that was gone for a while: look further along the route.
      if (hit.off > limit && (strikes >= 2 || !joined)) {
        const rest = closest(at.lat, at.lng, along, total);
        if (rest.off < 30) hit = rest;
      }
      if (hit.off > limit) {
        if (v > MOVING && at.fresh !== false) strikes++;
      } else {
        strikes = 0;
        if (hit.off <= OFF_M) joined = true;
        // Never backwards: GPS wobble must not bring a turn back, and a rider who
        // turned around drifts away from this point and counts as lost.
        along = Math.max(along, hit.along);
      }

      while (next < turns.length && turns[next].at < along - 12) next++;
      const turn = turns[next];
      const gap = turn ? Math.max(0, turn.at - along) : 0;
      const left = Math.max(0, total - along);
      const lost = strikes >= LOST_AFTER;

      let cue: Cue | null = null;
      const nowAt = clamp(v * 6, 35, 160);
      const soonAt = clamp(v * 22, 250, 900);
      if (arrived || strikes > 0) cue = null;
      else if (!started) cue = { kind: 'start', text: turns[0].text };
      else if (left <= Math.max(ARRIVE_M, v * 3)) cue = { kind: 'arrived' };
      else if (turn && gap <= nowAt && level[next] < 2) {
        const after = turns[next + 1];
        const close = after && after.at - turn.at <= Math.max(70, v * 7);
        cue = { kind: 'now', text: turn.text, then: close ? after.text : null };
      } else if (turn && gap <= soonAt && gap > nowAt * 1.5 && level[next] < 1)
        cue = { kind: 'soon', metres: gap, text: turn.text };
      else if (!turn && !arriving && left <= soonAt && left > nowAt * 1.5) cue = { kind: 'arriving', metres: left };
      else if (ahead < next && (turn ? gap : left) > 2_000) cue = { kind: 'ahead', metres: turn ? gap : left };

      return {
        cue,
        lost,
        next: turn ? { text: turn.text, turn: turn.turn, metres: gap } : null,
        left,
        secondsLeft: route.metres > 0 ? (route.seconds * left) / total : 0,
      };
    },

    said(cue: Cue) {
      if (cue.kind === 'start') started = true;
      else if (cue.kind === 'soon') level[next] = Math.max(level[next], 1);
      else if (cue.kind === 'now') {
        level[next] = 2;
        // Its early warning was just given.
        if (cue.then !== null) level[next + 1] = 1;
      } else if (cue.kind === 'ahead') ahead = next;
      else if (cue.kind === 'arriving') arriving = true;
      else arrived = true;
    },
  };
}
export type Guide = ReturnType<typeof createGuide>;

/** Rounded the way people say it: 80 m, 350 m, 1.2 km, 48 km. */
export function rounded(metres: number): { value: number; unit: 'm' | 'km' } {
  if (metres < 95) return { value: Math.max(10, Math.round(metres / 10) * 10), unit: 'm' };
  if (metres < 975) return { value: Math.round(metres / 50) * 50, unit: 'm' };
  if (metres < 9_950) return { value: Math.round(metres / 100) / 10, unit: 'km' };
  return { value: Math.round(metres / 1000), unit: 'km' };
}
