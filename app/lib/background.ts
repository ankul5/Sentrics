// Keeps Sentrics running with the phone locked, and shows why in the notification
// panel. See RideService.kt for why this is a headless task.
import { AppRegistry } from 'react-native';
import { Native } from './native';

/** ride: records a trip. guard: helmet linked and moving, crash and speed checks on.
 *  paused: the rider said "Not riding". alert: an SOS is going out.
 *  guide: only giving directions.
 *  ready: only listening for the helmet, the one mode without GPS. */
export type BackgroundMode = 'ride' | 'guard' | 'paused' | 'alert' | 'guide' | 'ready';

export const CAN_RUN_IN_BACKGROUND = !!Native?.runInBackground;

let running = false;
const waiting = new Set<() => void>();

// While this promise is open, React Native keeps JS timers running in the background.
AppRegistry.registerHeadlessTask(
  'SentricsRide',
  () => () =>
    new Promise<void>((resolve) => {
      if (running) waiting.add(resolve);
      else resolve();
    }),
);

/** Starts it, or changes what it is doing. Android only allows starting with the app on screen. */
export function runInBackground(s: { mode: BackgroundMode; since: number; title: string; text: string }): boolean {
  if (!Native?.runInBackground) return false;
  running = true;
  if (Native.runInBackground(s.mode, s.since, s.title, s.text)) return true;
  stopBackground();
  return false;
}

export function stopBackground() {
  if (!running) return;
  running = false;
  waiting.forEach((done) => done());
  waiting.clear();
  Native?.stopBackground?.();
}
