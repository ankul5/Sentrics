// Emergency messaging and calling.
// Installed APK: the local SentricsNative module sends SMS straight from the
// rider's SIM (no tap) and places calls directly.
// Expo Go: falls back to opening the SMS composer and the dialer.
import * as SMS from 'expo-sms';
import { AppState, Linking, PermissionsAndroid, Platform } from 'react-native';
import type { Bike, Rider } from '@/data/ProfileProvider';
import { Native } from './native';

/** True when SMS go out automatically (installed APK with the native module). */
export const CAN_AUTO_SMS = Native != null && Platform.OS === 'android';

export type Delivery = 'pending' | 'sent' | 'failed' | 'opened';

export type AlertKind = 'sos' | 'crash' | 'overspeed';

export type Fix = { lat: number; lng: number; speedKmh: number; at: number; heading?: number | null; accuracy?: number | null } | null;

export async function ensureEmergencyPermissions(): Promise<boolean> {
  if (!CAN_AUTO_SMS) return true;
  const { SEND_SMS, CALL_PHONE } = PermissionsAndroid.PERMISSIONS;
  const has = await Promise.all([SEND_SMS, CALL_PHONE].map((p) => PermissionsAndroid.check(p)));
  if (has.every(Boolean)) return true;
  // In the rider's pocket nobody can answer a prompt, and waiting for one would
  // hold up the SOS. Send with whatever is allowed.
  if (AppState.currentState !== 'active') return false;
  const res = await PermissionsAndroid.requestMultiple([SEND_SMS, CALL_PHONE]);
  return Object.values(res).every((v) => v === PermissionsAndroid.RESULTS.GRANTED);
}

export function buildMessage(kind: AlertKind, rider: Rider, bike: Bike, fix: Fix, liveUrl?: string) {
  const who = rider.name || 'A Sentrics rider';
  const head =
    kind === 'sos'
      ? `SOS from ${who}. They pressed the helmet emergency button.`
      : kind === 'crash'
        ? `Possible crash: ${who}'s helmet detected a fall and they did not respond.`
        : `${who} has been riding over the speed limit${fix ? ` (${Math.round(fix.speedKmh)} km/h)` : ''}.`;
  const lines = [head];
  if (fix) {
    lines.push(`Location: https://maps.google.com/?q=${fix.lat.toFixed(5)},${fix.lng.toFixed(5)}`);
    const minutes = Math.round((Date.now() - fix.at) / 60_000);
    if (minutes >= 2) lines.push(`This position is ${minutes} min old.`);
  }
  else lines.push('Location: not available (no GPS fix).');
  if (liveUrl) lines.push(`Live: ${liveUrl}`);
  const extra = [rider.bloodGroup && `Blood ${rider.bloodGroup}`, bike.plate && `Bike ${bike.plate}`]
    .filter(Boolean)
    .join(', ');
  if (extra) lines.push(extra);
  return lines.join('\n');
}

const TRIES = 3;
const RETRY_MS = 5_000;

/** Tries again after a refusal, which on the road usually means no signal for a moment. */
async function sendOne(phone: string, text: string): Promise<Delivery> {
  for (let n = 1; ; n++) {
    const res = await Native!.sendSms(phone, text, null).catch(() => 'failed');
    if (res === 'sent') return 'sent';
    // A timeout may still go out later, so sending again could text them twice.
    if (n === TRIES || res === 'timeout' || res === 'failed:permission') return 'failed';
    await new Promise((r) => setTimeout(r, RETRY_MS));
  }
}

/** Sends one message to every number. Calls onEach as each result lands. */
export async function sendToAll(
  numbers: string[],
  text: string,
  onEach: (phone: string, d: Delivery) => void,
): Promise<void> {
  if (CAN_AUTO_SMS && Native) {
    // All at once: one contact with a bad number must not hold up the others.
    await Promise.all(numbers.map(async (phone) => onEach(phone, await sendOne(phone, text))));
    return;
  }
  // Expo Go fallback: the composer opens with everything filled in.
  if (await SMS.isAvailableAsync()) {
    await SMS.sendSMSAsync(numbers, text);
    numbers.forEach((p) => onEach(p, 'opened'));
  } else {
    numbers.forEach((p) => onEach(p, 'failed'));
  }
}

export function placeCall(phone: string) {
  if (CAN_AUTO_SMS && Native) {
    if (Native.call(phone)) return;
  }
  void Linking.openURL(`tel:${phone}`);
}
