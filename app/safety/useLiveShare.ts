import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Fix } from '@/lib/alerts';
import { LIVE_URL } from '@/lib/env';
import { supabase } from '@/lib/supabase';

const SEND_MS = 10_000;
/** Holds the account whose position may still be online, so it is removed even after the app was closed. */
const KEY = 'sentrics.live';

export type LiveShare = {
  /** False until the tracking page has an address. */
  available: boolean;
  url: string | null;
  busy: boolean;
  /** The last position didn't reach the internet. */
  behind: boolean;
  /** Returns the link, or throws with a message for the rider. */
  start: () => Promise<string>;
  stop: () => Promise<void>;
};

/** Puts the rider's position behind a private link while a ride is on. Every
 *  share gets a new link, and stopping deletes the position. */
export function useLiveShare(userId: string | undefined, riding: boolean, fix: Fix): LiveShare {
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [behind, setBehind] = useState(false);
  const live = useRef({ fix, riding });
  live.current = { fix, riding };
  const sharing = useRef(false);

  const clear = useCallback(async () => {
    const owner = await AsyncStorage.getItem(KEY);
    if (!userId || owner !== userId || sharing.current) return;
    const { error } = await supabase.from('live_locations').delete().eq('user_id', userId);
    if (!error && !sharing.current) await AsyncStorage.removeItem(KEY);
  }, [userId]);

  const stop = useCallback(async () => {
    sharing.current = false;
    setToken(null);
    setBehind(false);
    await clear().catch(() => undefined);
  }, [clear]);

  // Offline when it ended, or left over from a closed app: keep trying until it is gone.
  useEffect(() => {
    const tidy = () => void clear().catch(() => undefined);
    tidy();
    const t = setInterval(tidy, 30_000);
    return () => clearInterval(t);
  }, [clear]);

  const start = useCallback(async () => {
    const at = live.current.fix;
    if (!userId || !live.current.riding) throw new Error('Start a ride first.');
    if (!at) throw new Error('Still finding GPS. Try again in a moment.');
    setBusy(true);
    sharing.current = true;
    try {
      await AsyncStorage.setItem(KEY, userId);
      // The database makes a fresh random link only for a new row.
      const old = await supabase.from('live_locations').delete().eq('user_id', userId);
      if (old.error) throw old.error;
      const { data, error } = await supabase
        .from('live_locations')
        .insert({
          user_id: userId,
          lat: at.lat,
          lng: at.lng,
          speed_kmh: Math.round(at.speedKmh),
          sharing: true,
          updated_at: new Date(at.at).toISOString(),
        })
        .select('share_token')
        .single();
      if (error) throw error;
      if (!live.current.riding) throw new Error('The ride ended.');
      setToken(data.share_token);
      return `${LIVE_URL}#${data.share_token}`;
    } catch {
      await stop();
      throw new Error('Couldn’t start sharing. Check your internet and try again.');
    } finally {
      setBusy(false);
    }
  }, [userId, stop]);

  useEffect(() => {
    if (token && !riding) void stop();
  }, [token, riding, stop]);

  useEffect(() => {
    if (!token || !userId) return;
    let sending = false;
    let sentAt = 0;
    const t = setInterval(async () => {
      const at = live.current.fix;
      if (sending || !at || at.at === sentAt) return;
      sending = true;
      try {
        const { error } = await supabase
          .from('live_locations')
          // The time of the position, not of the upload: the page must not call an old one fresh.
          .update({ lat: at.lat, lng: at.lng, speed_kmh: Math.round(at.speedKmh), updated_at: new Date(at.at).toISOString() })
          .eq('user_id', userId)
          .eq('share_token', token);
        if (!error) sentAt = at.at;
        setBehind(!!error);
      } catch {
        setBehind(true);
      } finally {
        sending = false;
      }
    }, SEND_MS);
    return () => clearInterval(t);
  }, [token, userId]);

  return useMemo(
    () => ({ available: !!LIVE_URL, url: token ? `${LIVE_URL}#${token}` : null, busy, behind, start, stop }),
    [token, busy, behind, start, stop],
  );
}
