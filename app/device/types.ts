// Shared contract between the helmet firmware (firmware/Sentrics_Helmet) and the app.
// One BLE service; all payloads are short ASCII strings.
//
// Owner-only handshake:
//   1. Read INFO → "id=SX-0001,fw=1.0.0,n=<16 hex nonce>" (new nonce every connection)
//   2. Subscribe to EVENT, then write COMMAND "AUTH:<proof>"
//      proof = first 16 hex chars of HMAC-SHA256(pairing code, "SENTRICS-AUTH:<id>:<nonce>")
//   3. Helmet notifies EVENT "AUTH:OK" and starts streaming, or "AUTH:FAIL" and hangs up.
import { hmacSha256, toHex } from '@/lib/hmac';

export const SENTRICS_SERVICE = '5e1a0001-7c3b-4b8e-9a2f-5e7e1a0c0de1';
export const CHAR_TELEMETRY = '5e1a0002-7c3b-4b8e-9a2f-5e7e1a0c0de1'; // notify, 5 Hz: "bat,tempC,tiltDeg,gPeak"
export const CHAR_EVENT = '5e1a0003-7c3b-4b8e-9a2f-5e7e1a0c0de1'; // notify: "SOS" | "CANCEL" | "AI" | "IMPACT:6.2" | "FLIP"
export const CHAR_COMMAND = '5e1a0004-7c3b-4b8e-9a2f-5e7e1a0c0de1'; // write: "AUTH:…" | "ALARM:1" | "ALARM:0" | "BEEP:3" | "LISTEN:1"
export const CHAR_INFO = '5e1a0005-7c3b-4b8e-9a2f-5e7e1a0c0de1'; // read: "id=SX-0001,fw=1.0.0,n=9f3a12c4d5e6f708"

/** What the rider typed from the helmet sticker. */
export type Pairing = { id: string; secret: string };

/** The helmet advertises under this name (scan response). */
export const advertisedName = (id: string) => `Sentrics ${id}`;

export function parseInfo(raw: string): { id: string; fw: string; nonce: string } | null {
  const get = (k: string) => new RegExp(`(?:^|,)${k}=([^,]+)`).exec(raw)?.[1];
  const id = get('id');
  const nonce = get('n');
  return id && nonce ? { id, fw: get('fw') ?? '?', nonce } : null;
}

export function authProof(secret: string, id: string, nonce: string) {
  return toHex(hmacSha256(secret, `SENTRICS-AUTH:${id}:${nonce}`)).slice(0, 16);
}

/** "sx 0001" → "SX-0001" */
export function normalizeId(raw: string) {
  const t = raw.trim().toUpperCase().replace(/\s+/g, '');
  const m = /^SX-?(\w+)$/.exec(t);
  return m ? `SX-${m[1]}` : t;
}

export type LinkStatus = 'off' | 'scanning' | 'connecting' | 'connected';

export type Telemetry = {
  battery: number; // percent
  tempC: number;
  tiltDeg: number; // 0 = upright, 180 = upside down
  gPeak: number; // peak acceleration in the last window
  at: number;
};

export type DeviceEvent =
  | { type: 'sos' }
  | { type: 'cancel' }
  | { type: 'assistant' }
  | { type: 'impact'; g: number }
  | { type: 'flip' };

export function parseTelemetry(raw: string): Telemetry | null {
  const [bat, temp, tilt, g] = raw.split(',').map(Number);
  if ([bat, temp, tilt, g].some((n) => Number.isNaN(n))) return null;
  return { battery: bat, tempC: temp, tiltDeg: tilt, gPeak: g, at: Date.now() };
}

export function parseEvent(raw: string): DeviceEvent | null {
  const [name, arg] = raw.trim().split(':');
  switch (name) {
    case 'SOS':
      return { type: 'sos' };
    case 'CANCEL':
      return { type: 'cancel' };
    case 'AI':
      return { type: 'assistant' };
    case 'FLIP':
      return { type: 'flip' };
    case 'IMPACT':
      return { type: 'impact', g: Number(arg) || 0 };
    default:
      return null;
  }
}
