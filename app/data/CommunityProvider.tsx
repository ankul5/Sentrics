import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { useDevice } from '@/device/DeviceProvider';
import { useAuth } from '@/hooks/useAuth';
import type { Fix } from '@/lib/alerts';
import { currentFix } from '@/lib/location';
import { supabase } from '@/lib/supabase';
import { useSafety } from '@/safety/SafetyProvider';

/** All that is ever known about another rider. */
export type NearbyRider = { lat: number; lng: number; riding: boolean; helmet: boolean; heading: number; km: number };

type CommunityValue = {
  /** The rider's own switch. Off: nobody sees them, and they see nobody. */
  visible: boolean;
  me: Fix;
  /** Null until the first answer. */
  riders: NearbyRider[] | null;
  problem: string | null;
  /** Returns a message when it can't be switched on. */
  setVisible: (on: boolean) => Promise<string | null>;
  /** Keeps the list fresh while the tab is open. Returns a function that stops it. */
  watch: () => () => void;
};

const SHOW_MS = 30_000;
const LOOK_MS = 15_000;
/** About 250 m. The exact position never leaves the phone. */
const GRID = 0.0025;
const blur = (deg: number) => Math.round(deg / GRID) * GRID;
const keyFor = (uid: string) => `sentrics.community.${uid}`;

const explain = (e: { code?: string } | null) =>
  e?.code === 'PGRST202' ? 'Community isn’t set up on the server yet.' : 'No internet. Trying again…';

const CommunityContext = createContext<CommunityValue | null>(null);

export function CommunityProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const uid = session?.user.id;
  const safety = useSafety();
  const device = useDevice();
  const [visible, setOn] = useState(false);
  const [me, setMe] = useState<Fix>(null);
  const [riders, setRiders] = useState<NearbyRider[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [watching, setWatching] = useState(0);

  const live = useRef({ safety, device, me });
  live.current = { safety, device, me };
  const heading = useRef(0);
  /** The switch right now, for work that was already under way when it was flipped. */
  const on = useRef(false);

  useEffect(() => {
    on.current = false;
    setOn(false);
    setMe(null);
    setRiders(null);
    setProblem(null);
    if (!uid) return;
    let alive = true;
    AsyncStorage.getItem(keyFor(uid))
      .then((v) => {
        if (!alive || v !== '1') return;
        on.current = true;
        setOn(true);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [uid]);

  const hide = useCallback(async () => {
    // If this never arrives, the server drops a silent phone after 5 minutes.
    await supabase.rpc('community_hide').then(undefined, () => undefined);
  }, []);

  const show = useCallback(async () => {
    const now = live.current;
    const known = now.safety.fix ?? now.me;
    // Android gives no position to an app in the background, so there the last one stands.
    const at = AppState.currentState === 'active' ? await currentFix(known) : known;
    if (!on.current) return;
    if (!at) return setProblem('Finding your position…');
    // GPS only knows a direction while moving, so a stopped rider keeps the last one.
    if (at.heading != null && at.heading >= 0 && at.speedKmh >= 5) heading.current = at.heading;
    setMe(at);
    const { error } = await supabase.rpc('community_show', {
      p_lat: blur(at.lat),
      p_lng: blur(at.lng),
      p_riding: now.safety.tracking && now.safety.speedKmh >= 8,
      p_heading: heading.current,
      p_helmet: now.device.mode === 'helmet' && now.device.status === 'connected',
    });
    // Switched off while this was on its way: take it back.
    if (!on.current) return void hide();
    setProblem(error ? explain(error) : null);
  }, [hide]);

  const look = useCallback(async () => {
    const { data, error } = await supabase.rpc('community_nearby');
    if (!on.current) return;
    if (error) return setProblem(explain(error));
    setRiders(data as NearbyRider[]);
  }, []);

  const open = watching > 0;
  useEffect(() => {
    if (!visible || !uid) return;
    let alive = true;
    let busy = false;
    let shownAt = 0;
    const tick = async () => {
      if (busy) return;
      busy = true;
      try {
        if (Date.now() - shownAt >= SHOW_MS) {
          shownAt = Date.now();
          await show();
        }
        if (alive && open && AppState.currentState === 'active') await look();
      } catch {
        if (alive) setProblem(explain(null));
      } finally {
        busy = false;
      }
    };
    void tick();
    const t = setInterval(tick, LOOK_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [visible, uid, open, show, look]);

  const setVisible = useCallback(
    async (next: boolean) => {
      if (!uid) return null;
      if (next) {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return 'Allow Location for Sentrics to use Community.';
        if (!(await Location.hasServicesEnabledAsync().catch(() => true))) return 'Turn on Location on this phone first.';
      }
      on.current = next;
      setOn(next);
      setProblem(null);
      setRiders(null);
      if (!next) setMe(null);
      await AsyncStorage.setItem(keyFor(uid), next ? '1' : '0').catch(() => undefined);
      if (!next) await hide();
      return null;
    },
    [uid, hide],
  );

  const watch = useCallback(() => {
    setWatching((n) => n + 1);
    return () => setWatching((n) => n - 1);
  }, []);

  const value = useMemo(
    () => ({ visible, me, riders, problem, setVisible, watch }),
    [visible, me, riders, problem, setVisible, watch],
  );
  return <CommunityContext.Provider value={value}>{children}</CommunityContext.Provider>;
}

export function useCommunity() {
  const ctx = useContext(CommunityContext);
  if (!ctx) throw new Error('useCommunity must be used inside CommunityProvider');
  return ctx;
}
