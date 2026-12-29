import { PermissionsAndroid, Platform } from 'react-native';

const P = PermissionsAndroid.PERMISSIONS;

/** Before Android 12, scanning for Bluetooth devices needed location instead. */
const NEEDED = Number(Platform.Version) >= 31 ? [P.BLUETOOTH_SCAN, P.BLUETOOTH_CONNECT] : [P.ACCESS_FINE_LOCATION];

export async function hasBlePermissions() {
  return (await Promise.all(NEEDED.map((p) => PermissionsAndroid.check(p)))).every(Boolean);
}

export async function askBlePermissions() {
  if (await hasBlePermissions()) return true;
  const res = (await PermissionsAndroid.requestMultiple(NEEDED)) as Record<string, string>;
  return NEEDED.every((p) => res[p] === PermissionsAndroid.RESULTS.GRANTED);
}
