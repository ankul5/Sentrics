import * as Location from 'expo-location';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import type { Fix } from './alerts';

export type LivePosition = { lat: number; lng: number; at: number; accuracy: number; heading: number };

/** How long a sharp position beats a newer, rougher one. */
const HOLD_MS = 10_000;

/** GPS mixes in rough Wi-Fi and cell positions that can land on the next street. Skip those while a good one is recent. */
export const better = (now: LivePosition | null, next: LivePosition) =>
  !now || next.accuracy <= Math.max(now.accuracy, 20) || next.at - now.at > HOLD_MS;

/**
 * The rider's own position, followed while the screen is open.
 * `others` are positions already known elsewhere, used only until GPS answers or when it goes quiet.
 * Never asks for permission. `again` changes when permission may have been given.
 */
export function useLivePosition(others: Fix[], again: unknown) {
  const [live, setLive] = useState<LivePosition | null>(null);
  const [approximate, setApproximate] = useState(false);
  const heading = useRef(0);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      let sub: Location.LocationSubscription | null = null;
      const take = (p: Location.LocationObject) => {
        if (!alive) return;
        const { latitude, longitude, accuracy, speed, heading: way } = p.coords;
        // GPS only knows a direction while moving. Stopped, the bike keeps pointing the way it last went.
        if (way != null && way >= 0 && (speed ?? 0) > 1.4) heading.current = way;
        const next = { lat: latitude, lng: longitude, at: p.timestamp, accuracy: accuracy ?? 100, heading: heading.current };
        setLive((now) => (better(now, next) ? next : now));
      };
      void (async () => {
        const allowed = await Location.getForegroundPermissionsAsync();
        if (!alive || !allowed.granted) return;
        setApproximate(allowed.android?.accuracy === 'coarse');
        const started = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 2_000, distanceInterval: 0 },
          take,
        );
        if (alive) sub = started;
        else started.remove();
      })().catch(() => undefined);
      return () => {
        alive = false;
        sub?.remove();
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [again]),
  );

  const known = others.reduce<Fix>((a, b) => (b && (!a || b.at > a.at) ? b : a), null);
  const at: LivePosition | null =
    live && (!known || known.at - live.at < HOLD_MS)
      ? live
      : known && { lat: known.lat, lng: known.lng, at: known.at, accuracy: 0, heading: heading.current };
  return { at, approximate };
}
