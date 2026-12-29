import * as Location from 'expo-location';
import * as Speech from 'expo-speech';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, Vibration } from 'react-native';
import { useProfile } from '@/data/ProfileProvider';
import { useTrips } from '@/data/TripsProvider';
import { useDevice } from '@/device/DeviceProvider';
import type { DeviceEvent } from '@/device/types';
import { useAuth } from '@/hooks/useAuth';
import {
  buildMessage,
  ensureEmergencyPermissions,
  placeCall,
  sendToAll,
  type AlertKind,
  type Delivery,
  type Fix,
} from '@/lib/alerts';
import { currentFix } from '@/lib/location';
import { CAN_RUN_IN_BACKGROUND, runInBackground, stopBackground, type BackgroundMode } from '@/lib/background';
import { createLeanMeter, createTiltMeter } from '@/lib/lean';
import { Native, type RideFix } from '@/lib/native';
import { supabase } from '@/lib/supabase';

const SOS_COUNTDOWN_S = 5;
const CRASH_COUNTDOWN_S = 15;
const OVERSPEED_WARN_AFTER_MS = 5_000;
const OVERSPEED_SMS_AFTER_MS = 30_000;
const OVERSPEED_SMS_GAP_MS = 10 * 60_000;
const OVERHEAT_C = 60;
/** The call doesn't wait longer than this for texts that struggle to go out. */
const CALL_AFTER_MS = 8_000;
/** After a hard knock: how long to watch for the bike coming to a stop. */
const CRASH_WATCH_S = 10;
/** GPS arrives every second. Silence this long after a knock means the phone took the hit too. */
const GPS_LOST_MS = 4_000;
/** After an alert, long enough for the call to start. */
const LINGER_MS = 8_000;
/** How long to stay awake for a helmet that dropped out. It switches itself off after the same time. */
const HELMET_GONE_MS = 10 * 60_000;

export type ActiveAlert = {
  id: string;
  kind: AlertKind;
  phase: 'countdown' | 'sending' | 'done' | 'cancelled';
  endsAt: number;
  deliveries: Record<string, Delivery>;
  calling: string | null;
  note: string | null;
};

export type Ride = {
  active: boolean;
  startedAt: number | null;
  distanceKm: number;
  maxKmh: number;
  /** Biggest bike lean so far, estimated from GPS. Shown only in Saved trips, by choice. */
  maxLeanDeg: number | null;
};

type SafetyValue = {
  speedKmh: number;
  fix: Fix;
  ride: Ride;
  alert: ActiveAlert | null;
  warning: string | null;
  locationError: string | null;
  simSpeed: number | null;
  simLean: number | null;
  startRide: () => Promise<void>;
  stopRide: () => void;
  triggerSos: () => void;
  cancelAlert: () => void;
  dismissAlert: () => void;
  dismissWarning: () => void;
  setSimSpeed: (v: number | null) => void;
  setSimLean: (v: number | null) => void;
  simulateCrash: () => void;
};

const SafetyContext = createContext<SafetyValue | null>(null);

const maxOf = (a: number | null, b: number | null) => (a == null ? b : b == null ? a : Math.max(a, b));

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function SafetyProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const profile = useProfile();
  const { addTrip } = useTrips();
  const device = useDevice();

  const [gpsSpeed, setGpsSpeed] = useState(0);
  const [simSpeed, setSimSpeed] = useState<number | null>(null);
  const [simLean, setSimLean] = useState<number | null>(null);
  const [fix, setFix] = useState<Fix>(null);
  const [ride, setRide] = useState<Ride>({
    active: false,
    startedAt: null,
    distanceKm: 0,
    maxKmh: 0,
    maxLeanDeg: null,
  });
  const [alert, setAlert] = useState<ActiveAlert | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);

  const speedKmh = simSpeed ?? gpsSpeed;

  // Latest values for timers and event handlers.
  const live = useRef({ speedKmh, fix, alert, profile, ride, simSpeed });
  live.current = { speedKmh, fix, alert, profile, ride, simSpeed };
  const history = useRef<{ t: number; v: number }[]>([]);
  const watcher = useRef<Location.LocationSubscription | null>(null);
  /** Plain GPS, used when the background service isn't available. */
  const plainGps = useRef<(() => Promise<void>) | null>(null);
  const rideFix = useRef<((f: RideFix) => void) | null>(null);
  /** Android refused the background service for this ride. */
  const refused = useRef(false);
  const checkingCrash = useRef(false);
  const over = useRef({ since: 0, warnings: 0, lastWarn: 0, lastSms: 0 });
  const hot = useRef(false);
  const lean = useRef(createLeanMeter());
  const tilt = useRef(createTiltMeter());

  // Speed history for crash confirmation (last 15 s).
  useEffect(() => {
    const now = Date.now();
    history.current = [...history.current.filter((p) => now - p.t < 15_000), { t: now, v: speedKmh }];
  }, [speedKmh]);

  const recentMax = (ms: number) =>
    // The current speed counts too: a steady speed adds no new points.
    history.current.filter((p) => Date.now() - p.t < ms).reduce((m, p) => Math.max(m, p.v), live.current.speedKmh);

  // ---- Alerts ---------------------------------------------------------------

  const dispatch = useCallback(
    async (id: string, kind: AlertKind) => {
      const { profile: p } = live.current;
      const contacts = p.contacts;
      setAlert((a) => (a && a.id === id ? { ...a, phase: 'sending' } : a));
      if (kind !== 'overspeed') {
        device.command('ALARM:0');
        Vibration.cancel();
      }

      if (contacts.length === 0) {
        setAlert((a) =>
          a && a.id === id ? { ...a, phase: 'done', note: 'No emergency contacts are saved. Add one in Contacts.' } : a,
        );
        return;
      }

      const [current] = await Promise.all([currentFix(live.current.fix), ensureEmergencyPermissions()]);
      const text = buildMessage(kind, p.rider, p.bike, current);
      const sending = sendToAll(
        contacts.map((c) => c.phone),
        text,
        (phone, d) =>
          setAlert((a) => (a && a.id === id ? { ...a, deliveries: { ...a.deliveries, [phone]: d } } : a)),
      );

      if (kind !== 'overspeed') {
        await Promise.race([sending, new Promise((r) => setTimeout(r, CALL_AFTER_MS))]);
        const first = contacts[0];
        setAlert((a) => (a && a.id === id ? { ...a, calling: first.name } : a));
        setTimeout(() => placeCall(first.phone), 1500);
      }
      await sending;
      setAlert((a) => (a && a.id === id && a.phase === 'sending' ? { ...a, phase: 'done' } : a));

      if (session) {
        // A record only. Supabase sends nothing until .then() is called.
        supabase
          .from('alerts')
          .insert({
            user_id: session.user.id,
            kind,
            lat: current?.lat ?? null,
            lng: current?.lng ?? null,
            speed_kmh: Math.round(live.current.speedKmh),
            message: text,
          })
          .then(undefined, () => undefined);
      }
    },
    [device, session],
  );

  const startAlert = useCallback(
    (kind: AlertKind, seconds: number) => {
      const existing = live.current.alert;
      // A speeding text on its way must never block an SOS.
      if (existing && existing.kind !== 'overspeed' && (existing.phase === 'countdown' || existing.phase === 'sending')) return;
      const id = `${kind}-${Date.now()}`;
      const deliveries = Object.fromEntries(
        live.current.profile.contacts.map((c) => [c.phone, 'pending' as Delivery]),
      );
      setAlert({ id, kind, phase: 'countdown', endsAt: Date.now() + seconds * 1000, deliveries, calling: null, note: null });
      device.command('ALARM:1');
      Vibration.vibrate([0, 600, 400], true);
    },
    [device],
  );

  // Countdown → send.
  useEffect(() => {
    if (!alert || alert.phase !== 'countdown') return;
    const t = setTimeout(() => void dispatch(alert.id, alert.kind), Math.max(0, alert.endsAt - Date.now()));
    return () => clearTimeout(t);
  }, [alert, dispatch]);

  const cancelAlert = useCallback(() => {
    setAlert((a) => (a && a.phase === 'countdown' ? { ...a, phase: 'cancelled' } : a));
    device.command('ALARM:0');
    Vibration.cancel();
  }, [device]);

  // ---- Helmet events --------------------------------------------------------

  const onCrashCandidate = useCallback(() => {
    if (!live.current.profile.settings.crashDetection) return;
    // Parked rule: a helmet dropped while standing still is not a crash.
    // 10 s back, because the helmet reports lying upside down only after a while.
    if (checkingCrash.current || recentMax(10_000) < 15) return;
    checkingCrash.current = true;
    const from = Date.now();
    // A sliding bike, or slow GPS, can take several seconds to read as stopped.
    const check = () => {
      const now = live.current;
      const gpsLost = now.ride.active && now.simSpeed == null && Date.now() - (now.fix?.at ?? 0) > GPS_LOST_MS;
      if (now.speedKmh < 5 || gpsLost) {
        checkingCrash.current = false;
        startAlert('crash', CRASH_COUNTDOWN_S);
      } else if (Date.now() - from < CRASH_WATCH_S * 1000) setTimeout(check, 1_000);
      else checkingCrash.current = false;
    };
    setTimeout(check, 3_000);
  }, [startAlert]);

  useEffect(
    () =>
      device.subscribe((e: DeviceEvent) => {
        switch (e.type) {
          case 'sos':
            startAlert('sos', SOS_COUNTDOWN_S);
            break;
          case 'cancel':
            if (live.current.alert?.phase === 'countdown') cancelAlert();
            else setWarning(null);
            break;
          case 'impact':
            if (e.g >= 5) onCrashCandidate();
            break;
          case 'flip':
            onCrashCandidate();
            break;
        }
      }),
    [device, startAlert, cancelAlert, onCrashCandidate],
  );

  // ---- Overspeed ------------------------------------------------------------

  useEffect(() => {
    const limit = profile.settings.speedLimit;
    const o = over.current;
    const now = Date.now();
    if (!ride.active || speedKmh <= limit) {
      o.since = 0;
      return;
    }
    if (!o.since) o.since = now;
    const overFor = now - o.since;
    if (overFor >= OVERSPEED_WARN_AFTER_MS && now - o.lastWarn > 10_000) {
      o.lastWarn = now;
      o.warnings += 1;
      setWarning(`Slow down. You are ${Math.round(speedKmh - limit)} km/h over your ${limit} limit.`);
      device.command('BEEP:3');
      Speech.speak('Slow down.');
    }
    if (
      profile.settings.overspeedSms &&
      (overFor >= OVERSPEED_SMS_AFTER_MS || o.warnings >= 3) &&
      now - o.lastSms > OVERSPEED_SMS_GAP_MS &&
      // Never replace an SOS or crash countdown.
      live.current.alert?.phase !== 'countdown' &&
      live.current.alert?.phase !== 'sending'
    ) {
      o.lastSms = now;
      o.warnings = 0;
      const id = `overspeed-${now}`;
      setAlert({ id, kind: 'overspeed', phase: 'sending', endsAt: now, deliveries: {}, calling: null, note: null });
      void dispatch(id, 'overspeed');
      setWarning('Your emergency contacts were told you are speeding.');
    }
    // `fix` is here so a perfectly steady speed is still checked every second.
  }, [speedKmh, fix, ride.active, profile.settings, device, dispatch]);

  // ---- Overheat -------------------------------------------------------------

  const tempC = device.telemetry?.tempC;
  useEffect(() => {
    if (tempC == null) return;
    if (!hot.current && tempC >= OVERHEAT_C) {
      hot.current = true;
      setWarning(`Helmet unit is at ${Math.round(tempC)}°C. Stop and let it cool before riding on.`);
      device.command('BEEP:2');
    } else if (hot.current && tempC < OVERHEAT_C - 5) {
      hot.current = false;
    }
  }, [tempC, device]);

  // ---- Ride / GPS -----------------------------------------------------------

  const startRide = useCallback(async () => {
    setLocationError(null);
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      setLocationError('Location is off for Sentrics. Allow it in Settings to see speed and share your position.');
      return;
    }
    if (!(await Location.hasServicesEnabledAsync().catch(() => true))) {
      setLocationError('Location is switched off on this phone. Turn it on, then start the ride.');
      return;
    }
    refused.current = false;
    over.current = { since: 0, warnings: 0, lastWarn: 0, lastSms: over.current.lastSms };
    const startedAt = Date.now();
    setRide({ active: true, startedAt, distanceKm: 0, maxKmh: 0, maxLeanDeg: null });
    lean.current = createLeanMeter();
    tilt.current = createTiltMeter();
    watcher.current?.remove();
    watcher.current = null;
    let prev: { lat: number; lng: number } | null = null;
    const onFix = (f: RideFix) => {
      const v = Math.max(0, (f.speed ?? 0) * 3.6);
      const here = { lat: f.lat, lng: f.lng };
      setGpsSpeed(v);
      lean.current.add({ t: f.time, speedMs: f.speed, headingDeg: f.heading, accuracyM: f.accuracy });
      setFix({ ...here, speedKmh: v, at: f.time });
      const leanMax = lean.current.max();
      const step = prev ? haversineKm(prev, here) : 0;
      prev = here;
      setRide((r) => ({
        ...r,
        // Ignore GPS jitter while standing still.
        distanceKm: r.distanceKm + (v > 3 && step < 0.2 ? step : 0),
        maxKmh: Math.max(r.maxKmh, v),
        maxLeanDeg: maxOf(r.maxLeanDeg, leanMax),
      }));
    };
    rideFix.current = onFix;
    // Used when the background service can't run: in Expo Go, or if Android refuses.
    plainGps.current = async () => {
      watcher.current = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 },
        (pos) =>
          onFix({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            speed: pos.coords.speed,
            heading: pos.coords.heading,
            accuracy: pos.coords.accuracy,
            time: pos.timestamp,
          }),
      );
    };
  }, []);

  // Real helmet only, and only while moving: putting it on or off is not riding.
  useEffect(() => {
    const now = live.current;
    if (device.mode === 'helmet' && device.telemetry && now.ride.active && now.speedKmh > 15)
      tilt.current.add(device.telemetry.tiltDeg);
  }, [device.mode, device.telemetry]);

  const stopRide = useCallback(() => {
    rideFix.current = null;
    watcher.current?.remove();
    watcher.current = null;
    setGpsSpeed(0);
    const r = live.current.ride;
    if (r.active && r.startedAt) {
      addTrip({
        startedAt: r.startedAt,
        endedAt: Date.now(),
        distanceKm: r.distanceKm,
        maxKmh: r.maxKmh,
        maxLeanDeg: r.maxLeanDeg,
        helmetTiltDeg: tilt.current.max(),
      });
      // Marked straight away, so a double tap can't save the trip twice.
      live.current.ride = { ...r, active: false };
    }
    setRide((x) => ({ ...x, active: false }));
  }, [addTrip]);

  // Swiping the app away unmounts it. End the ride properly, so the trip is saved.
  const endRide = useRef(stopRide);
  endRide.current = stopRide;
  useEffect(
    () => () => {
      endRide.current();
      stopBackground();
    },
    [],
  );

  // ---- Running with the phone locked ----------------------------------------

  const [gaveUp, setGaveUp] = useState(false);
  const [lingering, setLingering] = useState(false);
  const alerting = alert?.phase === 'countdown' || alert?.phase === 'sending';
  const linked = device.status === 'connected';
  const mode: BackgroundMode | null = ride.active
    ? 'ride'
    : alerting || lingering
      ? 'alert'
      : session && device.held && !gaveUp
        ? 'ready'
        : null;

  useEffect(() => {
    if (alerting) return setLingering(true);
    if (!lingering) return;
    const t = setTimeout(() => setLingering(false), LINGER_MS);
    return () => clearTimeout(t);
  }, [alerting, lingering]);

  // A helmet switched off for the day must not keep the phone awake all night.
  useEffect(() => {
    if (linked) return setGaveUp(false);
    if (mode !== 'ready') return;
    const t = setTimeout(() => {
      setGaveUp(true);
      if (AppState.currentState !== 'active')
        Native?.notice?.('Helmet SOS is off', 'Your helmet has been away for 10 minutes. Open Sentrics to link it again.');
    }, HELMET_GONE_MS);
    return () => clearTimeout(t);
  }, [linked, mode]);

  let title = '';
  let text = '';
  if (mode === 'ride') {
    title = 'Ride in progress';
    const found = fix && fix.at >= (ride.startedAt ?? 0) - 2_000;
    text = found ? `${Math.round(speedKmh)} km/h · ${ride.distanceKm.toFixed(1)} km` : 'Finding GPS…';
    if (device.held && !linked) text += ' · helmet disconnected';
  } else if (mode === 'alert') {
    title = alert?.kind === 'crash' ? 'Crash alert' : 'SOS';
    text = 'Getting your location and contacting your emergency contacts.';
  } else if (mode === 'ready' && linked) {
    title = 'Helmet connected, SOS ready';
    const battery = device.telemetry ? `Helmet battery ${device.telemetry.battery}%. ` : '';
    text = device.mode === 'simulator' ? 'Practice helmet from the test tools.' : `${battery}Start a ride for crash detection.`;
  } else if (mode === 'ready') {
    title = 'Helmet disconnected';
    text = 'Its SOS button is off. Looking for your helmet…';
  }

  const trackOnScreenOnly = useCallback(() => {
    if (refused.current) return;
    refused.current = true;
    if (CAN_RUN_IN_BACKGROUND)
      setLocationError('Android refused to run in the background. Keep Sentrics open while you ride.');
    plainGps.current?.().catch(() => setLocationError('GPS did not start. End the ride and try again.'));
  }, []);

  // Android starts this only with the app on screen, so try again whenever it returns.
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setOnScreen(s === 'active'));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!mode) return stopBackground();
    if (mode === 'ride' && refused.current) return;
    if (!runInBackground({ mode, since: ride.startedAt ?? 0, title, text }) && mode === 'ride') trackOnScreenOnly();
  }, [mode, title, text, ride.startedAt, onScreen, trackOnScreenOnly]);

  useEffect(() => {
    if (!CAN_RUN_IN_BACKGROUND || !Native) return;
    const subs = [
      Native.addListener('onRideFix', (f) => {
        if (rideFix.current) rideFix.current(f);
        else setFix({ lat: f.lat, lng: f.lng, speedKmh: Math.max(0, (f.speed ?? 0) * 3.6), at: f.time });
      }),
      Native.addListener('onRideAction', (e) => {
        if (e.name === 'end') stopRide();
        else if (e.name === 'cancel') cancelAlert();
        else {
          stopBackground();
          if (live.current.ride.active) trackOnScreenOnly();
        }
      }),
    ];
    return () => subs.forEach((x) => x.remove());
  }, [stopRide, cancelAlert, trackOnScreenOnly]);

  // A countdown must be seen, and stopped, without opening the app first.
  const counting = alert?.phase === 'countdown' ? alert.kind : null;
  useEffect(() => {
    if (!counting) return;
    if (AppState.currentState !== 'active')
      Native?.showAlert?.(
        counting === 'crash' ? 'Crash detected' : 'SOS starting',
        `Your emergency contacts will be texted in ${counting === 'crash' ? CRASH_COUNTDOWN_S : SOS_COUNTDOWN_S} seconds.`,
      );
    return () => Native?.clearAlert?.();
  }, [counting]);

  // Simulated speed still feeds the ride stats so the dashboard can be demoed indoors.
  useEffect(() => {
    if (simSpeed == null || !ride.active) return;
    setRide((r) => ({ ...r, maxKmh: Math.max(r.maxKmh, simSpeed) }));
  }, [simSpeed, ride.active]);

  // Same for a pretend lean, picked by hand in the test tools.
  useEffect(() => {
    if (simLean == null || !ride.active) return;
    setRide((r) => ({ ...r, maxLeanDeg: maxOf(r.maxLeanDeg, simLean) }));
  }, [simLean, ride.active]);

  const value = useMemo<SafetyValue>(
    () => ({
      speedKmh,
      fix,
      ride,
      alert,
      warning,
      locationError,
      simSpeed,
      simLean,
      startRide,
      stopRide,
      triggerSos: () => startAlert('sos', SOS_COUNTDOWN_S),
      cancelAlert,
      dismissAlert: () => setAlert(null),
      dismissWarning: () => setWarning(null),
      setSimSpeed,
      setSimLean,
      simulateCrash: () => {
        setSimSpeed(42);
        setTimeout(() => {
          device.simulate({ type: 'flip' });
          setSimSpeed(0);
        }, 1200);
      },
    }),
    [speedKmh, fix, ride, alert, warning, locationError, simSpeed, simLean, startRide, stopRide, startAlert, cancelAlert, device],
  );

  return <SafetyContext.Provider value={value}>{children}</SafetyContext.Provider>;
}

export function useSafety() {
  const ctx = useContext(SafetyContext);
  if (!ctx) throw new Error('useSafety must be used inside SafetyProvider');
  return ctx;
}
