import AsyncStorage from '@react-native-async-storage/async-storage';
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
import { AppState } from 'react-native';
import { IS_EXPO_GO } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import type { BleLink } from './ble';
import { hasBlePermissions } from './permissions';
import { normalizeId, type DeviceEvent, type LinkStatus, type Pairing, type Telemetry } from './types';

type Mode = 'simulator' | 'helmet';

type DeviceValue = {
  mode: Mode;
  status: LinkStatus;
  telemetry: Telemetry | null;
  deviceId: string | null;
  error: string | null;
  canUseHelmet: boolean;
  /** True once a real helmet's ID + pairing code were accepted. */
  paired: boolean;
  /** Linked, or dropped out and being looked for. False once the rider unlinks it. */
  held: boolean;
  setMode: (m: Mode) => void;
  /** First link: checks ID + code with Supabase (needs internet), saves them, connects. Returns an error message or null. */
  pair: (id: string, code: string) => Promise<string | null>;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  forget: () => Promise<void>;
  command: (c: string) => void;
  subscribe: (fn: (e: DeviceEvent) => void) => () => void;
  /** Simulator only: pretend the helmet sent this. */
  simulate: (e: DeviceEvent) => void;
  simulateHeat: (on: boolean) => void;
};

const DeviceContext = createContext<DeviceValue | null>(null);
const PAIRING_KEY = 'sentrics.pairing';

// Answers from claim_device() in Supabase (002_helmet_pairing.sql).
const CLAIM_ERRORS: Record<string, string> = {
  WRONG_CODE: 'That ID and pairing code don’t match. Check the sticker inside the helmet.',
  CLAIMED_BY_OTHER: 'This helmet belongs to another account. Its owner must forget it in Helmet first.',
  LIMIT_REACHED: 'Your account already has a helmet. Forget it first in Helmet.',
  NOT_SIGNED_IN: 'Sign in again, then link the helmet.',
};

export function DeviceProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>('simulator');
  const [status, setStatus] = useState<LinkStatus>('off');
  const [telemetry, setTelemetry] = useState<Telemetry | null>(null);
  const [pairing, setPairing] = useState<Pairing | null>(null);
  const deviceId = mode === 'simulator' && status === 'connected' ? 'SX-SIM001' : (pairing?.id ?? null);
  const [error, setError] = useState<string | null>(null);
  const listeners = useRef(new Set<(e: DeviceEvent) => void>());
  const link = useRef<BleLink | null>(null);
  const [held, setHeld] = useState(false);
  /** The rider tapped Unlink, so don't link again by ourselves. */
  const unlinked = useRef(false);
  const simHot = useRef(false);

  const emit = useCallback((e: DeviceEvent) => listeners.current.forEach((fn) => fn(e)), []);

  useEffect(() => {
    AsyncStorage.getItem(PAIRING_KEY).then((raw) => {
      const saved = raw ? (JSON.parse(raw) as Pairing) : null;
      if (saved?.id && saved.secret) {
        setPairing(saved);
        if (!IS_EXPO_GO) setMode('helmet');
      }
    });
  }, []);

  // Simulator: a believable helmet so every flow can be built in Expo Go.
  useEffect(() => {
    if (mode !== 'simulator' || status !== 'connected') return;
    let battery = 86;
    let temp = 31;
    const t = setInterval(() => {
      battery = Math.max(5, battery - 0.01);
      temp += simHot.current ? 1.5 : temp > 31 ? -0.8 : 0;
      setTelemetry({
        battery: Math.round(battery),
        tempC: Math.round(temp * 10) / 10,
        tiltDeg: 4 + Math.random() * 6,
        gPeak: 1 + Math.random() * 0.3,
        at: Date.now(),
      });
    }, 1000);
    return () => clearInterval(t);
  }, [mode, status]);

  const ensureLink = useCallback(async () => {
    if (!link.current) {
      const { createBleLink } = await import('./ble');
      link.current = createBleLink({
        onStatus: (s) => {
          setStatus(s);
          if (s === 'connected') setHeld(true);
        },
        onTelemetry: setTelemetry,
        onEvent: emit,
        onError: setError,
        onRefused: () => {
          unlinked.current = true;
          setHeld(false);
        },
      });
    }
    return link.current;
  }, [emit]);

  const connectHelmet = useCallback(
    async (p: Pairing) => {
      unlinked.current = false;
      try {
        await (await ensureLink()).connect(p);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not start Bluetooth.');
        setStatus('off');
      }
    },
    [ensureLink],
  );

  // Links the helmet by itself when the app opens or comes back to the screen.
  const look = useRef(() => {});
  look.current = () => {
    if (IS_EXPO_GO || mode !== 'helmet' || !pairing || status !== 'off' || unlinked.current) return;
    // Only if already allowed: opening the app should not pop up a question.
    void hasBlePermissions().then((ok) => {
      if (ok && !unlinked.current) void connectHelmet(pairing);
    });
  };
  useEffect(() => look.current(), [mode, pairing]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && look.current());
    return () => sub.remove();
  }, []);

  const connect = useCallback(async () => {
    setError(null);
    if (mode === 'simulator') {
      setStatus('connecting');
      setTimeout(() => setStatus('connected'), 700);
      return;
    }
    if (IS_EXPO_GO) {
      setError('The real helmet needs the installed Sentrics app. Expo Go can only use the simulator.');
      return;
    }
    if (!pairing) {
      setError('Enter your helmet’s ID and pairing code first.');
      return;
    }
    await connectHelmet(pairing);
  }, [mode, pairing, connectHelmet]);

  const pair = useCallback(
    async (rawId: string, rawCode: string) => {
      setError(null);
      const id = normalizeId(rawId);
      const secret = rawCode.trim().toUpperCase();
      if (!/^SX-\w{2,}$/.test(id)) return 'The helmet ID looks like SX-0001.';
      if (secret.length < 6) return 'The pairing code has 8 characters.';
      // One owner per helmet, enforced by Supabase. Needs internet this once.
      const { data, error: rpcError } = await supabase.rpc('claim_device', { p_device_id: id, p_secret: secret });
      if (rpcError) return 'Linking a helmet the first time needs the internet. Try again when you’re online.';
      const code = typeof data === 'string' ? data : '';
      if (code !== 'CLAIMED' && code !== 'ALREADY_YOURS') return CLAIM_ERRORS[code] ?? `Couldn’t link the helmet (${code || 'no answer'}).`;
      const p = { id, secret };
      await AsyncStorage.setItem(PAIRING_KEY, JSON.stringify(p));
      setPairing(p);
      setMode('helmet');
      await connectHelmet(p);
      return null;
    },
    [connectHelmet],
  );

  const disconnect = useCallback(async () => {
    if (mode === 'simulator') {
      setStatus('off');
      setTelemetry(null);
      return;
    }
    unlinked.current = true;
    setHeld(false);
    await link.current?.disconnect();
  }, [mode]);

  const forget = useCallback(async () => {
    await disconnect();
    if (pairing) await supabase.rpc('release_device', { p_device_id: pairing.id });
    await AsyncStorage.removeItem(PAIRING_KEY);
    setPairing(null);
    setTelemetry(null);
  }, [pairing, disconnect]);

  useEffect(() => () => link.current?.destroy(), []);

  const value = useMemo<DeviceValue>(
    () => ({
      mode,
      status,
      telemetry,
      deviceId,
      error,
      canUseHelmet: !IS_EXPO_GO,
      paired: !!pairing,
      held: mode === 'simulator' ? status === 'connected' : held,
      pair,
      setMode: (m) => {
        if (m === mode) return;
        void disconnect();
        // Choosing the real helmet is asking for it to be linked.
        unlinked.current = false;
        setMode(m);
      },
      connect,
      disconnect,
      forget,
      command: (c) => {
        if (mode === 'helmet') void link.current?.send(c);
      },
      subscribe: (fn) => {
        listeners.current.add(fn);
        return () => listeners.current.delete(fn);
      },
      simulate: emit,
      simulateHeat: (on) => {
        simHot.current = on;
      },
    }),
    [mode, status, telemetry, deviceId, error, pairing, held, pair, connect, disconnect, forget, emit],
  );

  return <DeviceContext.Provider value={value}>{children}</DeviceContext.Provider>;
}

export function useDevice() {
  const ctx = useContext(DeviceContext);
  if (!ctx) throw new Error('useDevice must be used inside DeviceProvider');
  return ctx;
}
