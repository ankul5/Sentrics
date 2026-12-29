import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@/hooks/useAuth';
import { newId } from '@/lib/id';
import { supabase } from '@/lib/supabase';

export type Rider = { name: string; bloodGroup: string; phone: string };
export type Bike = { model: string; plate: string; color: string };
export type Contact = { id: string; name: string; phone: string };
type Settings = { speedLimit: number; overspeedSms: boolean; crashDetection: boolean };

type Snapshot = { rider: Rider; bike: Bike; contacts: Contact[]; settings: Settings };

const EMPTY: Snapshot = {
  rider: { name: '', bloodGroup: '', phone: '' },
  bike: { model: '', plate: '', color: '' },
  contacts: [],
  settings: { speedLimit: 60, overspeedSms: true, crashDetection: true },
};

export const MAX_CONTACTS = 5;
const WAITING = 'Saved on this phone. It will sync when you are back online.';

type ProfileValue = Snapshot & {
  ready: boolean;
  syncError: string | null;
  saveProfile: (r: Rider, b: Bike) => Promise<void>;
  saveSettings: (s: Settings) => Promise<void>;
  addContact: (c: Omit<Contact, 'id'>) => Promise<void>;
  removeContact: (id: string) => Promise<void>;
};

const ProfileContext = createContext<ProfileValue | null>(null);

/** Uploads each part separately, so one failed part never blocks or hides another. */
type Part = keyof Snapshot;
const PARTS: Part[] = ['rider', 'bike', 'settings', 'contacts'];

/** What is kept on the phone. `dirty` lists parts the cloud doesn't have yet.
 *  `base` is true once this phone has seen the account's cloud copy; before that,
 *  the two are merged so neither side's contacts are lost. */
type Store = { snap: Snapshot; dirty: Partial<Record<Part, number>>; base: boolean };
type Remote = { snap: Snapshot; hasProfile: boolean; hasBike: boolean };

const freshStore = (): Store => ({ snap: EMPTY, dirty: {}, base: false });

const RETRY_MS = 20_000;
/** A save never keeps the button spinning longer than this on a bad connection. */
const SAVE_WAIT_MS = 6_000;

const isUuid = (id: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
const samePhone = (a: string, b: string) => a.replace(/\D/g, '').slice(-10) === b.replace(/\D/g, '').slice(-10);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

async function fetchRemote(userId: string): Promise<Remote> {
  const [p, b, c] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase.from('bikes').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('emergency_contacts').select('*').eq('user_id', userId).order('position'),
  ]);
  const error = p.error ?? b.error ?? c.error;
  if (error) throw new Error(error.message);
  return {
    hasProfile: !!p.data,
    hasBike: !!b.data,
    snap: {
      rider: { name: p.data?.full_name ?? '', bloodGroup: p.data?.blood_group ?? '', phone: p.data?.phone ?? '' },
      bike: { model: b.data?.model ?? '', plate: b.data?.plate ?? '', color: b.data?.color ?? '' },
      contacts: (c.data ?? []).map((row) => ({ id: row.id, name: row.name, phone: row.phone })),
      settings: {
        speedLimit: p.data?.speed_limit ?? EMPTY.settings.speedLimit,
        overspeedSms: p.data?.overspeed_sms ?? EMPTY.settings.overspeedSms,
        crashDetection: p.data?.crash_detection ?? EMPTY.settings.crashDetection,
      },
    },
  };
}

async function push(userId: string, part: Part, snap: Snapshot) {
  const check = (r: { error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message);
  };
  if (part === 'rider') {
    const { name, bloodGroup, phone } = snap.rider;
    check(await supabase.from('profiles').upsert({ id: userId, full_name: name, blood_group: bloodGroup, phone }));
  } else if (part === 'settings') {
    const { speedLimit, overspeedSms, crashDetection } = snap.settings;
    check(
      await supabase
        .from('profiles')
        .upsert({ id: userId, speed_limit: speedLimit, overspeed_sms: overspeedSms, crash_detection: crashDetection }),
    );
  } else if (part === 'bike') {
    check(await supabase.from('bikes').upsert({ user_id: userId, ...snap.bike, plate: snap.bike.plate.toUpperCase() }));
  } else {
    // Add first, then remove the rest: losing signal halfway never empties the list.
    const rows = snap.contacts.map((c, position) => ({ id: c.id, user_id: userId, name: c.name, phone: c.phone, position }));
    if (rows.length) check(await supabase.from('emergency_contacts').upsert(rows));
    const gone = supabase.from('emergency_contacts').delete().eq('user_id', userId);
    check(await (rows.length ? gone.not('id', 'in', `(${rows.map((r) => r.id).join(',')})`) : gone));
  }
}

/** First contact with the cloud copy: fill gaps from it, keep everything typed here. */
function firstMerge(st: Store, remote: Remote, stamp: () => number): Store {
  const { snap } = st;
  const rider = {
    name: snap.rider.name || remote.snap.rider.name,
    bloodGroup: snap.rider.bloodGroup || remote.snap.rider.bloodGroup,
    phone: snap.rider.phone || remote.snap.rider.phone,
  };
  const bike = {
    model: snap.bike.model || remote.snap.bike.model,
    plate: snap.bike.plate || remote.snap.bike.plate,
    color: snap.bike.color || remote.snap.bike.color,
  };
  const settings = st.dirty.settings || !remote.hasProfile ? snap.settings : remote.snap.settings;
  const contacts = [
    ...remote.snap.contacts,
    ...snap.contacts.filter((c) => !remote.snap.contacts.some((r) => samePhone(r.phone, c.phone))),
  ];
  const next: Snapshot = { rider, bike, settings, contacts };
  const dirty: Store['dirty'] = {};
  for (const part of PARTS) if (!same(next[part], remote.snap[part])) dirty[part] = stamp();
  return { snap: next, dirty, base: true };
}

/** Later refreshes: take the cloud copy only for parts with nothing waiting to upload. */
function refresh(st: Store, remote: Remote): Store {
  // Nothing at all came back (an expired login looks like this): keep what we have.
  if (!remote.hasProfile && !remote.hasBike && !remote.snap.contacts.length) return st;
  const next = { ...st.snap };
  const take = <K extends Part>(part: K) => {
    if (!st.dirty[part] && !same(next[part], remote.snap[part])) next[part] = remote.snap[part];
  };
  if (remote.hasProfile) {
    take('rider');
    take('settings');
  }
  if (remote.hasBike) take('bike');
  take('contacts');
  return { ...st, snap: next };
}

export function ProfileProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id;

  const [snap, setSnap] = useState<Snapshot>(EMPTY);
  const [ready, setReady] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  // The newest copy, so back-to-back saves build on each other instead of on
  // the copy from the last render.
  const store = useRef<Store>(freshStore());
  const user = useRef<string | undefined>(undefined);
  const edits = useRef(0);
  const syncing = useRef<Promise<void> | null>(null);
  const again = useRef(false);

  const keep = useCallback(async (uid: string, next: Store) => {
    store.current = next;
    setSnap(next.snap);
    const { snap: s, dirty, base } = next;
    await AsyncStorage.setItem(`sentrics.profile.${uid}`, JSON.stringify({ ...s, dirty, base }));
  }, []);

  const syncOnce = useCallback(
    async (uid: string, pull: boolean) => {
      const stillHere = () => user.current === uid;
      if (!store.current.base) {
        const remote = await fetchRemote(uid);
        if (!stillHere()) return;
        await keep(uid, firstMerge(store.current, remote, () => ++edits.current));
        pull = false;
      }
      let failed: unknown = null;
      for (const part of PARTS) {
        const stamp = store.current.dirty[part];
        if (!stamp) continue;
        try {
          await push(uid, part, store.current.snap);
          if (!stillHere()) return;
          // Edited again while uploading: leave it marked, it goes up next round.
          if (store.current.dirty[part] === stamp) {
            const dirty = { ...store.current.dirty };
            delete dirty[part];
            await keep(uid, { ...store.current, dirty });
          }
        } catch (e) {
          failed ??= e;
        }
      }
      if (failed) throw failed;
      if (pull) {
        const remote = await fetchRemote(uid);
        if (stillHere()) await keep(uid, refresh(store.current, remote));
      }
    },
    [keep],
  );

  /** One sync at a time; a request during a sync runs one more round after it. */
  const sync = useCallback(
    (pull = false): Promise<void> => {
      if (syncing.current) {
        again.current = true;
        return syncing.current;
      }
      const run = async () => {
        let first = pull;
        do {
          again.current = false;
          const uid = user.current;
          if (!uid) return;
          try {
            await syncOnce(uid, first);
            if (user.current === uid) setSyncError(null);
          } catch (e) {
            if (user.current !== uid) continue;
            const message = e instanceof Error ? e.message : String(e);
            const waiting = Object.keys(store.current.dirty).length > 0;
            const offline = /network|fetch|timeout|timed out/i.test(message);
            setSyncError(
              !waiting ? null : offline ? WAITING : `Saved on this phone. Cloud sync failed, trying again soon: ${message}`,
            );
          }
          first = false;
        } while (again.current);
      };
      syncing.current = run().finally(() => {
        syncing.current = null;
      });
      return syncing.current;
    },
    [syncOnce],
  );

  // Offline first: the cache must be enough to send an SOS with no internet.
  useEffect(() => {
    // Never show, or upload, one account's details under another.
    user.current = undefined;
    store.current = freshStore();
    setSnap(EMPTY);
    setReady(false);
    setSyncError(null);
    if (!userId) return;
    let alive = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(`sentrics.profile.${userId}`);
        if (!alive) return;
        if (raw) {
          const { dirty = {}, base = false, ...saved } = JSON.parse(raw);
          const cached: Snapshot = { ...EMPTY, ...saved };
          cached.contacts = cached.contacts.map((c) => (isUuid(c.id) ? c : { ...c, id: newId() }));
          edits.current = Math.max(edits.current, 0, ...Object.values(dirty as Store['dirty']));
          store.current = { snap: cached, dirty, base };
          setSnap(cached);
        }
      } catch {
        // Unreadable cache: carry on with the cloud copy.
      }
      if (!alive) return;
      user.current = userId;
      setReady(true);
      void sync(true);
    })();

    // Retry when the app comes back to the front, and now and then while open.
    const retry = () => {
      if (!store.current.base || Object.keys(store.current.dirty).length) void sync();
    };
    const timer = setInterval(retry, RETRY_MS);
    const app = AppState.addEventListener('change', (s) => s === 'active' && retry());
    return () => {
      alive = false;
      clearInterval(timer);
      app.remove();
    };
  }, [userId, sync]);

  /** Saves on the phone first, then uploads. Resolves once uploaded or clearly waiting. */
  const commit = useCallback(
    async (change: Partial<Snapshot>) => {
      const uid = user.current;
      if (!uid) return;
      const dirty = { ...store.current.dirty };
      for (const part of Object.keys(change) as Part[]) dirty[part] = ++edits.current;
      await keep(uid, { ...store.current, snap: { ...store.current.snap, ...change }, dirty });
      let timer: ReturnType<typeof setTimeout> | undefined;
      const slow = new Promise<void>((done) => {
        timer = setTimeout(() => {
          if (user.current === uid && Object.keys(store.current.dirty).length) setSyncError(WAITING);
          done();
        }, SAVE_WAIT_MS);
      });
      await Promise.race([sync(), slow]);
      clearTimeout(timer);
    },
    [keep, sync],
  );

  const value = useMemo<ProfileValue>(
    () => ({
      ...snap,
      ready,
      syncError,
      saveProfile: (rider, bike) => commit({ rider, bike }),
      saveSettings: (settings) => commit({ settings }),
      addContact: (c) => {
        const { contacts } = store.current.snap;
        if (contacts.length >= MAX_CONTACTS) return Promise.resolve();
        return commit({ contacts: [...contacts, { ...c, id: newId() }] });
      },
      removeContact: (id) => commit({ contacts: store.current.snap.contacts.filter((c) => c.id !== id) }),
    }),
    [snap, ready, syncError, commit],
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile() {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error('useProfile must be used inside ProfileProvider');
  return ctx;
}
