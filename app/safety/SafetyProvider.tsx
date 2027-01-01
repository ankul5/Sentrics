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
import { useMedical } from '@/data/MedicalProvider';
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
import { addSpeed, judgeHit, type SpeedPoint } from '@/lib/crash';
import { createLeanMeter, createTiltMeter } from '@/lib/lean';
import { medicalCard } from '@/lib/medical';
import { createMotionWatch, createPause } from '@/lib/motion';
import { Native, type RideFix } from '@/lib/native';
import { supabase } from '@/lib/supabase';
import { useLiveShare, type LiveShare } from './useLiveShare';

const SOS_COUNTDOWN_S = 5;
const CRASH_COUNTDOWN_S = 15;
const OVERSPEED_WARN_AFTER_MS = 5_000;
const OVERSPEED_SMS_AFTER_MS = 30_000;
const OVERSPEED_SMS_GAP_MS = 10 * 60_000;
/** With no ride started it might be a car: time to tap "Not riding" before anyone is texted. */
const OVERSPEED_CAR_GRACE_MS = 60_000;
const OVERHEAT_C = 60;
/** The call doesn't wait longer than this for texts that struggle to go out. */
const CALL_AFTER_MS = 8_000;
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

/** Crash and speed checks while the helmet is linked. asleep: the helmet is lying
 *  still, so GPS rests. blocked: Location is off, so only SOS works. */
export type Protection = 'off' | 'asleep' | 'on' | 'paused' | 'blocked';

type SafetyValue = {
  protection: Protection;
  /** Speed and position are being followed right now. */
  tracking: boolean;
  /** "Not riding": no crash or speed alerts until the car or bus stops. SOS stays on. */
  pauseProtection: () => void;
  resumeProtection: () => void;
  /** Directions need GPS even when the helmet lies still or drops out. */
  setGuiding: (on: boolean) => void;
  share: LiveShare;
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
  const medical = useMedical();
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

  const share = useLiveShare(session?.user.id, ride.active, fix);

  // Crash and speed checks run while the helmet is linked. A ride only records the trip.
  const linked = device.status === 'connected';
  const [gaveUp, setGaveUp] = useState(false);
  const [awake, setAwake] = useState(false);
  const [paused, setPaused] = useState(false);
  const [blocked, setBlocked] = useState<string | null>(null);
  const [guiding, setGuiding] = useState(false);
  const armed = !!session && device.held && !gaveUp;
  const protecting = ride.active || (armed && awake && !paused);
  const gpsOn = ride.active || guiding || (armed && (awake || paused));

  // Latest values for timers and event handlers.
  const live = useRef({ speedKmh, fix, alert, profile, ride, simSpeed, paused, gpsOn, share });
  live.current = { speedKmh, fix, alert, profile, ride, simSpeed, paused, gpsOn, share };
  const history = useRef<SpeedPoint[]>([]);
  const watcher = useRef<Location.LocationSubscription | null>(null);
  const prevFix = useRef<{ lat: number; lng: number } | null>(null);
  const motion = useRef(createMotionWatch());
  const pause = useRef(createPause());
  /** Android refused the background service. */
  const refused = useRef(false);
  /** When each hit still being judged happened. */
  const hits = useRef<number[]>([]);
  const judging = useRef(false);
  const over = useRef({ since: 0, warnings: 0, firstWarn: 0, lastWarn: 0, lastSms: 0 });
  const hot = useRef(false);
  const lean = useRef(createLeanMeter());
  const tilt = useRef(createTiltMeter());

  // Speed history for crash confirmation. `fix` is here so a steady speed still adds a point every second.
  useEffect(() => {
    history.current = addSpeed(history.current, { t: Date.now(), v: speedKmh });
  }, [speedKmh, fix]);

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
      const text = buildMessage(
        kind,
        p.rider,
        p.bike,
        current,
        kind === 'overspeed' ? undefined : (live.current.share.url ?? undefined),
      );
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

  const onCrashCandidate = useCallback((agoMs = 0) => {
    if (!live.current.profile.settings.crashDetection || live.current.paused) return;
    hits.current.push(Date.now() - agoMs);
    if (judging.current) return;
    judging.current = true;
    const check = () => {
      const now = Date.now();
      const gpsLive = live.current.gpsOn && live.current.simSpeed == null;
      const open = hits.current.map((at) => ({ at, verdict: judgeHit(history.current, at, now, gpsLive) }));
      const crash = open.some((h) => h.verdict === 'crash');
      // One crash can hit several times: they all belong to this alert.
      hits.current = crash ? [] : open.filter((h) => h.verdict === 'wait').map((h) => h.at);
      judging.current = hits.current.length > 0;
      if (crash) startAlert('crash', CRASH_COUNTDOWN_S);
      else if (judging.current) setTimeout(check, 1_000);
    };
    // The pause lets hits that were saved up arrive together.
    setTimeout(check, 500);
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
            if (e.g >= 5) onCrashCandidate(e.agoMs);
            break;
          case 'flip':
            onCrashCandidate(e.agoMs);
            break;
        }
      }),
    [device, startAlert, cancelAlert, onCrashCandidate],
  );

  // ---- Protection without a ride --------------------------------------------

  // Linking counts as moving, so GPS is already warm when the rider sets off.
  useEffect(() => {
    if (!linked) return;
    motion.current.touch(Date.now());
    setAwake(true);
  }, [linked]);

  useEffect(() => {
    if (linked && device.telemetry && motion.current.feel(device.telemetry, Date.now())) setAwake(true);
  }, [linked, device.telemetry]);

  useEffect(() => {
    if (speedKmh >= 8) motion.current.touch(Date.now());
  }, [speedKmh, fix]);

  useEffect(() => {
    if (!awake) return;
    const t = setInterval(() => {
      if (motion.current.still(Date.now())) setAwake(false);
    }, 15_000);
    return () => clearInterval(t);
  }, [awake]);

  const resumeProtection = useCallback(() => {
    motion.current.touch(Date.now());
    setAwake(true);
    setPaused(false);
  }, []);

  const pauseProtection = useCallback(() => {
    if (live.current.ride.active) return;
    pause.current.start(Date.now());
    hits.current = [];
    setWarning(null);
    setPaused(true);
  }, []);

  useEffect(() => {
    if (!paused) return;
    if (!armed) return setPaused(false);
    const t = setInterval(() => {
      const now = live.current;
      const fresh = now.simSpeed != null || Date.now() - (now.fix?.at ?? 0) < 10_000;
      if (pause.current.over(now.speedKmh, fresh, Date.now())) resumeProtection();
    }, 5_000);
    return () => clearInterval(t);
  }, [paused, armed, resumeProtection]);

  // ---- Overspeed ------------------------------------------------------------

  useEffect(() => {
    over.current = { since: 0, warnings: 0, firstWarn: 0, lastWarn: 0, lastSms: over.current.lastSms };
  }, [protecting]);

  useEffect(() => {
    const limit = profile.settings.speedLimit;
    const o = over.current;
    const now = Date.now();
    if (!protecting || speedKmh <= limit) {
      o.since = 0;
      return;
    }
    if (!o.since) o.since = now;
    const overFor = now - o.since;
    if (overFor >= OVERSPEED_WARN_AFTER_MS && now - o.lastWarn > 10_000) {
      o.lastWarn = now;
      o.firstWarn ||= now;
      o.warnings += 1;
      setWarning(`Slow down. You are ${Math.round(speedKmh - limit)} km/h over your ${limit} limit.`);
      device.command('BEEP:3');
      Speech.speak('Slow down.');
    }
    if (
      profile.settings.overspeedSms &&
      (overFor >= OVERSPEED_SMS_AFTER_MS || o.warnings >= 3) &&
      (ride.active || now - o.firstWarn >= OVERSPEED_CAR_GRACE_MS) &&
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
  }, [speedKmh, fix, protecting, ride.active, profile.settings, device, dispatch]);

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
    over.current = { since: 0, warnings: 0, firstWarn: 0, lastWarn: 0, lastSms: over.current.lastSms };
    lean.current = createLeanMeter();
    tilt.current = createTiltMeter();
    prevFix.current = null;
    setBlocked(null);
    setPaused(false);
    setRide({ active: true, startedAt: Date.now(), distanceKm: 0, maxKmh: 0, maxLeanDeg: null });
  }, []);

  const onFix = useCallback((f: RideFix) => {
    const v = Math.max(0, (f.speed ?? 0) * 3.6);
    const here = { lat: f.lat, lng: f.lng };
    setGpsSpeed(v);
    setFix({ ...here, speedKmh: v, at: f.time, heading: f.heading, accuracy: f.accuracy });
    if (!live.current.ride.active) return;
    lean.current.add({ t: f.time, speedMs: f.speed, headingDeg: f.heading, accuracyM: f.accuracy });
    const leanMax = lean.current.max();
    const step = prevFix.current ? haversineKm(prevFix.current, here) : 0;
    prevFix.current = here;
    setRide((r) => ({
      ...r,
      // Ignore GPS jitter while standing still.
      distanceKm: r.distanceKm + (v > 3 && step < 0.2 ? step : 0),
      maxKmh: Math.max(r.maxKmh, v),
      maxLeanDeg: maxOf(r.maxLeanDeg, leanMax),
    }));
  }, []);

  /** Used when the background service can't run: in Expo Go, or if Android refuses. */
  const watching = useRef(false);
  const startPlainGps = useCallback(async () => {
    if (watching.current) return;
    watching.current = true;
    try {
      const sub = await Location.watchPositionAsync(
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
      // Stopped while it was starting.
      if (watching.current) watcher.current = sub;
      else sub.remove();
    } catch (e) {
      watching.current = false;
      throw e;
    }
  }, [onFix]);
  const stopPlainGps = useCallback(() => {
    watching.current = false;
    watcher.current?.remove();
    watcher.current = null;
  }, []);

  // Real helmet only, and only while moving: putting it on or off is not riding.
  useEffect(() => {
    const now = live.current;
    if (device.mode === 'helmet' && device.telemetry && now.ride.active && now.speedKmh > 15)
      tilt.current.add(device.telemetry.tiltDeg);
  }, [device.mode, device.telemetry]);

  const stopRide = useCallback(() => {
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
      watcher.current?.remove();
      stopBackground();
    },
    [],
  );

  // ---- Running with the phone locked ----------------------------------------

  const [lingering, setLingering] = useState(false);
  const alerting = alert?.phase === 'countdown' || alert?.phase === 'sending';
  const mode: BackgroundMode | null = ride.active
    ? 'ride'
    : alerting || lingering
      ? 'alert'
      : armed && (paused || awake)
        ? paused
          ? 'paused'
          : 'guard'
        : guiding
          ? 'guide'
          : armed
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
    if (!armed || ride.active) return;
    const t = setTimeout(() => {
      setGaveUp(true);
      if (AppState.currentState !== 'active')
        Native?.notice?.('Helmet SOS is off', 'Your helmet has been away for 10 minutes. Open Sentrics to link it again.');
    }, HELMET_GONE_MS);
    return () => clearTimeout(t);
  }, [linked, armed, ride.active]);

  // Android starts the service only with the app on screen, so try again whenever it returns.
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && !live.current.ride.active) refused.current = false;
      setOnScreen(s === 'active');
    });
    return () => sub.remove();
  }, []);

  // Without Location there is no speed, and without speed no crash can be told from a drop. Say so.
  useEffect(() => {
    if (!armed) return setBlocked(null);
    let alive = true;
    const look = async () => {
      const [perm, on] = await Promise.all([Location.getForegroundPermissionsAsync(), Location.hasServicesEnabledAsync()]);
      if (!alive) return;
      setBlocked(
        !perm.granted
          ? 'Crash detection is off: Sentrics isn’t allowed to use Location. SOS still works.'
          : perm.android?.accuracy === 'coarse'
            ? 'Crash detection is off: allow precise Location for Sentrics. SOS still works.'
            : !on
              ? 'Crash detection is off: turn on Location on this phone. SOS still works.'
              : null,
      );
    };
    const run = () => void look().catch(() => undefined);
    run();
    const t = setInterval(run, 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [armed, onScreen]);

  const [gpsSince, setGpsSince] = useState(0);
  useEffect(() => {
    if (gpsOn) setGpsSince(Date.now());
  }, [gpsOn]);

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
  } else if (mode === 'guide') {
    title = 'Giving directions';
    text = device.held && !linked ? 'Helmet disconnected: its SOS button is off.' : 'Say “stop navigation” to end them.';
  } else if (mode && !linked) {
    title = 'Helmet disconnected';
    text = 'Its SOS button is off. Looking for your helmet…';
  } else if (mode === 'paused') {
    title = 'Not riding: crash and speed alerts are off';
    text = 'They come back on when you stop. The SOS button still works.';
  } else if (mode && blocked) {
    title = 'Helmet connected, SOS only';
    text = blocked;
  } else if (mode === 'guard') {
    title = 'Helmet connected, protection on';
    if (simSpeed == null && !(fix && fix.at >= gpsSince - 2_000)) text = 'Finding GPS for crash detection…';
    else text = profile.settings.crashDetection ? 'SOS, crash and speed alerts are on.' : 'Crash detection is switched off in Safety settings.';
  } else if (mode === 'ready') {
    title = 'Helmet connected, SOS ready';
    text = 'Crash detection starts when you move.';
  }

  const trackOnScreenOnly = useCallback(() => {
    if (refused.current) return;
    refused.current = true;
    if (CAN_RUN_IN_BACKGROUND)
      setLocationError('Android refused to run in the background. Keep Sentrics open while you ride.');
    startPlainGps().catch(() => {
      if (live.current.ride.active) setLocationError('GPS did not start. End the ride and try again.');
    });
  }, [startPlainGps]);

  useEffect(() => {
    if (!mode || mode === 'ready') {
      refused.current = false;
      stopPlainGps();
      setGpsSpeed(0);
    }
    if (!mode) return stopBackground();
    const needsGps = mode === 'ride' || mode === 'guard' || mode === 'paused' || mode === 'guide';
    if (needsGps && refused.current) return;
    if (runInBackground({ mode, since: ride.startedAt ?? 0, title, text })) stopPlainGps();
    else if (needsGps) trackOnScreenOnly();
  }, [mode, title, text, ride.startedAt, onScreen, trackOnScreenOnly, stopPlainGps]);

  useEffect(() => {
    if (!CAN_RUN_IN_BACKGROUND || !Native) return;
    const subs = [
      Native.addListener('onRideFix', onFix),
      Native.addListener('onRideAction', (e) => {
        if (e.name === 'end') stopRide();
        else if (e.name === 'cancel') cancelAlert();
        else if (e.name === 'notRiding') pauseProtection();
        else if (e.name === 'riding') resumeProtection();
        else {
          stopBackground();
          if (live.current.gpsOn) trackOnScreenOnly();
        }
      }),
    ];
    return () => subs.forEach((x) => x.remove());
  }, [onFix, stopRide, cancelAlert, pauseProtection, resumeProtection, trackOnScreenOnly]);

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

  // ---- Medical card ---------------------------------------------------------

  // Up while there is something to protect, and kept after an SOS or crash until the alert is closed.
  const emergency = !!alert && alert.kind !== 'overspeed' && (alert.phase === 'sending' || alert.phase === 'done');
  const card =
    medical.on && (mode || emergency) ? medicalCard(profile.rider, medical.notes, profile.contacts[0]) : null;
  const cardTitle = card?.title;
  const cardText = card?.text;
  useEffect(() => {
    if (cardTitle && cardText) Native?.showCard?.(cardTitle, cardText, emergency);
    else Native?.hideCard?.();
  }, [cardTitle, cardText, emergency]);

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

  const protection: Protection = !armed ? 'off' : paused ? 'paused' : blocked ? 'blocked' : awake ? 'on' : 'asleep';
  const tracking = simSpeed != null || ride.active || (gpsOn && !blocked);

  const value = useMemo<SafetyValue>(
    () => ({
      protection,
      tracking,
      pauseProtection,
      resumeProtection,
      setGuiding,
      share,
      speedKmh,
      fix,
      ride,
      alert,
      warning,
      locationError: locationError ?? blocked,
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
    [protection, tracking, pauseProtection, resumeProtection, share, blocked, speedKmh, fix, ride, alert, warning, locationError, simSpeed, simLean, startRide, stopRide, startAlert, cancelAlert, device],
  );

  return <SafetyContext.Provider value={value}>{children}</SafetyContext.Provider>;
}

export function useSafety() {
  const ctx = useContext(SafetyContext);
  if (!ctx) throw new Error('useSafety must be used inside SafetyProvider');
  return ctx;
}
