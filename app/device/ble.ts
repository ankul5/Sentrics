// Real helmet link over Bluetooth LE. Loaded only in the installed APK:
// react-native-ble-plx is native code that Expo Go does not include.
import { askBlePermissions } from './permissions';
import {
  CHAR_COMMAND,
  CHAR_EVENT,
  CHAR_INFO,
  CHAR_TELEMETRY,
  SENTRICS_SERVICE,
  advertisedName,
  authProof,
  createRepeatFilter,
  parseEvent,
  parseInfo,
  parseTelemetry,
  type DeviceEvent,
  type LinkStatus,
  type Pairing,
  type Telemetry,
} from './types';

type Handlers = {
  onStatus: (s: LinkStatus) => void;
  onTelemetry: (t: Telemetry) => void;
  onEvent: (e: DeviceEvent) => void;
  onError: (message: string) => void;
  /** The helmet refused this phone, so it won't be looked for any more. */
  onRefused: () => void;
};

export type BleLink = {
  connect: (pairing: Pairing) => Promise<void>;
  disconnect: () => Promise<void>;
  send: (command: string) => Promise<void>;
  destroy: () => void;
};

const SCAN_TIMEOUT_MS = 20_000;
const RESCAN_REST_MS = 15_000;
const AUTH_TIMEOUT_MS = 6_000;

/** silent: the link broke or timed out, which says nothing about the code. */
type AuthAnswer = 'ok' | 'wrong' | 'silent';

class LinkFailure extends Error {
  constructor(
    message: string,
    readonly retry: boolean,
  ) {
    super(message);
  }
}

export function createBleLink(h: Handlers): BleLink {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { BleManager } = require('react-native-ble-plx') as typeof import('react-native-ble-plx');
  type Device = import('react-native-ble-plx').Device;
  const manager = new BleManager();
  let device: Device | null = null;
  let target: Pairing | null = null;
  let knownMac: string | null = null; // remembered after the first good link: faster rescans
  let wantConnected = false;
  let scanTimer: ReturnType<typeof setTimeout> | null = null;
  let authWaiter: ((answer: AuthAnswer) => void) | null = null;
  const isRepeat = createRepeatFilter();
  const subs: { remove: () => void }[] = [];

  const clearSubs = () => subs.splice(0).forEach((s) => s.remove());

  async function attach(d: Device, pairing: Pairing) {
    h.onStatus('connecting');
    const c = await d.connect({ requestMTU: 185, timeout: 10_000 });
    await c.discoverAllServicesAndCharacteristics();
    device = c;

    const info = parseInfo(atob((await c.readCharacteristicForService(SENTRICS_SERVICE, CHAR_INFO)).value ?? ''));
    if (!info) throw new LinkFailure('The helmet answered with something unexpected. Update its firmware.', false);
    if (info.id !== pairing.id) throw new LinkFailure(`Found helmet ${info.id}, not ${pairing.id}.`, true);

    // Listen before proving the code, so "AUTH:OK" can't be missed.
    const authed = new Promise<AuthAnswer>((resolve) => {
      const t = setTimeout(() => resolve('silent'), AUTH_TIMEOUT_MS);
      authWaiter = (answer) => {
        clearTimeout(t);
        authWaiter = null;
        resolve(answer);
      };
    });

    let linked = false;
    subs.push(
      c.monitorCharacteristicForService(SENTRICS_SERVICE, CHAR_EVENT, (_e, ch) => {
        if (!ch?.value) return;
        const raw = atob(ch.value);
        if (raw.startsWith('AUTH:')) {
          authWaiter?.(raw === 'AUTH:OK' ? 'ok' : 'wrong');
          return;
        }
        const ev = parseEvent(raw);
        if (ev && !isRepeat(raw)) h.onEvent(ev);
      }),
      c.monitorCharacteristicForService(SENTRICS_SERVICE, CHAR_TELEMETRY, (_e, ch) => {
        const t = ch?.value ? parseTelemetry(atob(ch.value)) : null;
        if (t) h.onTelemetry(t);
      }),
      c.onDisconnected(() => {
        // Still linking: attach() fails and its caller looks again.
        if (!linked) return authWaiter?.('silent');
        clearSubs();
        device = null;
        h.onStatus('off');
        // Auto-reconnect while the rider still wants the helmet linked.
        if (wantConnected && target) setTimeout(() => scan(target as Pairing), 1500);
      }),
    );

    await c.writeCharacteristicWithResponseForService(
      SENTRICS_SERVICE,
      CHAR_COMMAND,
      btoa(`AUTH:${authProof(pairing.secret, info.id, info.nonce)}`),
    );
    const answer = await authed;
    if (answer === 'silent') throw new LinkFailure('The helmet didn’t answer.', true);
    if (answer === 'wrong') {
      throw new LinkFailure('The helmet rejected the pairing code. Check the code on the sticker and link again.', false);
    }
    linked = true;
    knownMac = c.id;
    h.onStatus('connected');
  }

  function stopScan() {
    manager.stopDeviceScan();
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = null;
  }

  /** It was linked before and dropped out: keep looking, with rests in between. */
  function lookAgainLater(pairing: Pairing) {
    if (wantConnected && knownMac) scanTimer = setTimeout(() => scan(pairing), RESCAN_REST_MS);
  }

  function scan(pairing: Pairing) {
    stopScan();
    h.onStatus('scanning');
    const name = advertisedName(pairing.id);
    manager.startDeviceScan([SENTRICS_SERVICE], null, (err, found) => {
      if (err) {
        stopScan();
        h.onStatus('off');
        h.onError(err.message.includes('powered off') ? 'Turn on Bluetooth, then link again.' : 'Bluetooth scan failed.');
        lookAgainLater(pairing);
        return;
      }
      // Only ever connect to *this* rider's helmet.
      if (!found || (found.id !== knownMac && found.localName !== name && found.name !== name)) return;
      stopScan();
      attach(found, pairing).catch(async (e: unknown) => {
        const failure = e instanceof LinkFailure ? e : null;
        authWaiter = null;
        clearSubs();
        await device?.cancelConnection().catch(() => undefined);
        device = null;
        h.onStatus('off');
        if (failure && !failure.retry) {
          wantConnected = false;
          h.onError(failure.message);
          h.onRefused();
        } else if (wantConnected) {
          setTimeout(() => scan(pairing), 3000);
        }
      });
    });
    // Give up after a while so the battery isn't drained by an endless scan.
    scanTimer = setTimeout(() => {
      if (!device) {
        manager.stopDeviceScan();
        h.onStatus('off');
        h.onError(`Couldn't find helmet ${pairing.id}. Switch it on and keep it near the phone.`);
        lookAgainLater(pairing);
      }
    }, SCAN_TIMEOUT_MS);
  }

  return {
    async connect(pairing) {
      if (!(await askBlePermissions())) throw new Error('Bluetooth permission was denied.');
      wantConnected = true;
      if (target?.id !== pairing.id) knownMac = null;
      target = pairing;
      scan(pairing);
    },
    async disconnect() {
      wantConnected = false;
      stopScan();
      clearSubs();
      if (device) await device.cancelConnection().catch(() => undefined);
      device = null;
      h.onStatus('off');
    },
    async send(command) {
      if (!device) return;
      await device.writeCharacteristicWithResponseForService(SENTRICS_SERVICE, CHAR_COMMAND, btoa(command)).catch(() => undefined);
    },
    destroy() {
      wantConnected = false;
      stopScan();
      clearSubs();
      manager.destroy();
    },
  };
}
