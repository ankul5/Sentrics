import * as Location from 'expo-location';
import type { Fix } from './alerts';

const FRESH_MS = 30_000;
const WAIT_MS = 5_000;

const toFix = (p: Location.LocationObject): Fix => ({
  lat: p.coords.latitude,
  lng: p.coords.longitude,
  speedKmh: Math.max(0, (p.coords.speed ?? 0) * 3.6),
  at: p.timestamp,
  heading: p.coords.heading,
  accuracy: p.coords.accuracy,
});

/** The best position for a message to other people. Never holds one up for more than a few seconds. */
export async function currentFix(known: Fix): Promise<Fix> {
  if (known && Date.now() - known.at < FRESH_MS) return known;
  const now = await Promise.race([
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).then(toFix, () => null),
    new Promise<null>((r) => setTimeout(() => r(null), WAIT_MS)),
  ]);
  if (now) return now;
  const last = await Location.getLastKnownPositionAsync().then((p) => p && toFix(p), () => null);
  return last && (!known || last.at > known.at) ? last : known;
}
