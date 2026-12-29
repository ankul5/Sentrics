import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@/hooks/useAuth';
import { newId } from '@/lib/id';
import { supabase } from '@/lib/supabase';

/** Times are milliseconds since 1970. */
export type Trip = {
  id: string;
  startedAt: number;
  endedAt: number;
  distanceKm: number;
  maxKmh: number;
  /** Bike lean estimated from GPS; missing when the ride had no real corner. */
  maxLeanDeg?: number | null;
  /** From the helmet's IMU; missing when no real helmet was linked. */
  helmetTiltDeg?: number | null;
};

/** Kept on the phone. `upload` and `remove` list trip ids the cloud hasn't heard about yet. */
type Store = { trips: Trip[]; upload: string[]; remove: string[] };

type TripsValue = {
  trips: Trip[];
  ready: boolean;
  /** Changes that are saved here but not in the cloud yet. */
  waiting: boolean;
  addTrip: (t: Omit<Trip, 'id'>) => void;
  removeTrip: (id: string) => void;
};

const EMPTY: Store = { trips: [], upload: [], remove: [] };
const RETRY_MS = 20_000;
const MAX_TRIPS = 200;

const TripsContext = createContext<TripsValue | null>(null);

export function TripsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [view, setView] = useState<Store>(EMPTY);
  const [ready, setReady] = useState(false);

  const store = useRef<Store>(EMPTY);
  const user = useRef<string | undefined>(undefined);
  const syncing = useRef(false);
  const again = useRef(false);

  const keep = useCallback(async (uid: string, next: Store) => {
    store.current = next;
    setView(next);
    await AsyncStorage.setItem(`sentrics.trips.${uid}`, JSON.stringify(next));
  }, []);

  const syncOnce = useCallback(
    async (uid: string, pull: boolean) => {
      const { upload, remove, trips } = store.current;
      if (upload.length) {
        const rows = trips
          .filter((t) => upload.includes(t.id))
          .map((t) => ({
            id: t.id,
            user_id: uid,
            started_at: new Date(t.startedAt).toISOString(),
            ended_at: new Date(t.endedAt).toISOString(),
            distance_km: Number(t.distanceKm.toFixed(2)),
            max_kmh: Math.round(t.maxKmh),
            max_lean_deg: t.maxLeanDeg ?? null,
            helmet_tilt_deg: t.helmetTiltDeg ?? null,
          }));
        let { error } = await supabase.from('rides').upsert(rows);
        // 003_ride_lean.sql not run yet: the trip still syncs, the angles stay on the phone.
        if (error && /max_lean_deg|helmet_tilt_deg/.test(error.message))
          ({ error } = await supabase
            .from('rides')
            .upsert(rows.map(({ max_lean_deg: _lean, helmet_tilt_deg: _tilt, ...row }) => row)));
        if (error) throw new Error(error.message);
        if (user.current !== uid) return;
        await keep(uid, { ...store.current, upload: store.current.upload.filter((id) => !upload.includes(id)) });
      }
      if (remove.length) {
        const { error } = await supabase.from('rides').delete().eq('user_id', uid).in('id', remove);
        if (error) throw new Error(error.message);
        if (user.current !== uid) return;
        await keep(uid, { ...store.current, remove: store.current.remove.filter((id) => !remove.includes(id)) });
      }
      if (!pull) return;
      const { data, error } = await supabase
        .from('rides')
        .select('*')
        .eq('user_id', uid)
        .order('started_at', { ascending: false })
        .limit(MAX_TRIPS);
      // An empty answer can also mean an expired login, so it never clears the phone.
      if (error || !data?.length || user.current !== uid) return;
      const now = store.current;
      const cloud: Trip[] = data
        .filter((r) => r.ended_at && !now.remove.includes(r.id) && !now.upload.includes(r.id))
        .map((r) => ({ r, here: now.trips.find((t) => t.id === r.id) }))
        .map(({ r, here }) => ({
          id: r.id,
          startedAt: Date.parse(r.started_at),
          endedAt: Date.parse(r.ended_at),
          distanceKm: Number(r.distance_km),
          maxKmh: r.max_kmh,
          maxLeanDeg: r.max_lean_deg ?? here?.maxLeanDeg ?? null,
          helmetTiltDeg: r.helmet_tilt_deg ?? here?.helmetTiltDeg ?? null,
        }));
      const mine = now.trips.filter((t) => now.upload.includes(t.id));
      await keep(uid, { ...now, trips: [...mine, ...cloud].sort((a, b) => b.startedAt - a.startedAt) });
    },
    [keep],
  );

  /** One sync at a time; a request during a sync runs one more round after it. */
  const sync = useCallback(
    async (pull = false) => {
      if (syncing.current) {
        again.current = true;
        return;
      }
      syncing.current = true;
      let first = pull;
      try {
        do {
          again.current = false;
          const uid = user.current;
          if (!uid) break;
          // Offline or refused: everything stays listed and is tried again.
          await syncOnce(uid, first).catch(() => undefined);
          first = false;
        } while (again.current);
      } finally {
        syncing.current = false;
      }
    },
    [syncOnce],
  );

  useEffect(() => {
    // Never show, or upload, one account's trips under another.
    user.current = undefined;
    store.current = EMPTY;
    setView(EMPTY);
    setReady(false);
    if (!userId) return;
    let alive = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(`sentrics.trips.${userId}`);
        if (!alive) return;
        if (raw) {
          store.current = { ...EMPTY, ...JSON.parse(raw) };
          setView(store.current);
        }
      } catch {
        // Unreadable cache: carry on with the cloud copy.
      }
      if (!alive) return;
      user.current = userId;
      setReady(true);
      void sync(true);
    })();
    const retry = () => {
      if (store.current.upload.length || store.current.remove.length) void sync();
    };
    const timer = setInterval(retry, RETRY_MS);
    const app = AppState.addEventListener('change', (s) => s === 'active' && retry());
    return () => {
      alive = false;
      clearInterval(timer);
      app.remove();
    };
  }, [userId, sync]);

  const addTrip = useCallback(
    (t: Omit<Trip, 'id'>) => {
      const uid = user.current;
      if (!uid) return;
      const trip = { ...t, id: newId() };
      const now = store.current;
      void keep(uid, { ...now, trips: [trip, ...now.trips], upload: [...now.upload, trip.id] }).then(() => sync());
    },
    [keep, sync],
  );

  const removeTrip = useCallback(
    (id: string) => {
      const uid = user.current;
      if (!uid) return;
      const now = store.current;
      // Always tell the cloud, even for a waiting trip: its upload may be under way.
      void keep(uid, {
        trips: now.trips.filter((t) => t.id !== id),
        upload: now.upload.filter((x) => x !== id),
        remove: [...now.remove, id],
      }).then(() => sync());
    },
    [keep, sync],
  );

  const value = useMemo<TripsValue>(
    () => ({ trips: view.trips, ready, waiting: view.upload.length + view.remove.length > 0, addTrip, removeTrip }),
    [view, ready, addTrip, removeTrip],
  );
  return <TripsContext.Provider value={value}>{children}</TripsContext.Provider>;
}

export function useTrips() {
  const ctx = useContext(TripsContext);
  if (!ctx) throw new Error('useTrips must be used inside TripsProvider');
  return ctx;
}
