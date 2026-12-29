// The local Kotlin module (modules/sentrics-native). Null in Expo Go.
import { requireOptionalNativeModule } from 'expo';

export type RideFix = {
  lat: number;
  lng: number;
  speed: number | null;
  heading: number | null;
  accuracy: number | null;
  time: number;
};

type Subscription = { remove: () => void };

type NativeSentrics = {
  sendSms(number: string, text: string, subscriptionId: number | null): Promise<string>;
  call(number: string): boolean;
  // Added with the ride service. An older installed build doesn't have these.
  runInBackground?(mode: string, since: number, title: string, text: string): boolean;
  stopBackground?(): void;
  notice?(title: string, text: string): void;
  showAlert?(title: string, text: string): void;
  clearAlert?(): void;
  canAppearOnTop?(): boolean;
  askAppearOnTop?(): boolean;
  isBatteryUnrestricted?(): boolean;
  askBatteryUnrestricted?(): boolean;
  addListener(name: 'onRideAction', fn: (e: { name: 'end' | 'cancel' | 'failed' }) => void): Subscription;
  addListener(name: 'onRideFix', fn: (e: RideFix) => void): Subscription;
};

export const Native = requireOptionalNativeModule<NativeSentrics>('SentricsNative');
