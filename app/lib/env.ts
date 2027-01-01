import Constants, { ExecutionEnvironment } from 'expo-constants';

/** True inside the Expo Go app, where custom native code (auto-SMS, BLE,
 *  direct calls, speech recognition) is not available. */
export const IS_EXPO_GO =
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
/** Web address of the live tracking page (web/). Empty until it is online. */
export const LIVE_URL = process.env.EXPO_PUBLIC_LIVE_URL ?? '';
export const HAS_MAPS_KEY = !!process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY;
