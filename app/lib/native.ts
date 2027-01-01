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

/** silenced: Android allowed the recording but muted it, because the app wasn't open when the service started. */
export type Recording = {
  status: 'ok' | 'cancelled' | 'permission' | 'in-call' | 'silenced' | 'failed';
  path?: string | null;
  mic?: 'phone' | 'bluetooth' | 'wired';
  micName?: string | null;
  speech?: boolean;
  ms?: number;
};

type NativeSentrics = {
  sendSms(number: string, text: string, subscriptionId: number | null): Promise<string>;
  call(number: string): boolean;
  // Added with the ride service. An older installed build doesn't have these.
  runInBackground?(mode: string, since: number, title: string, text: string): boolean;
  stopBackground?(): void;
  notice?(title: string, text: string): void;
  showAlert?(title: string, text: string): void;
  clearAlert?(): void;
  /** keep: leave it up even if Sentrics closes, because this is an emergency. */
  showCard?(title: string, text: string, keep: boolean): void;
  hideCard?(): void;
  canAppearOnTop?(): boolean;
  askAppearOnTop?(): boolean;
  isBatteryUnrestricted?(): boolean;
  askBatteryUnrestricted?(): boolean;
  // Added with hands-free commands.
  canListenHandsFree?(): boolean;
  listenHandsFree?(): Promise<Recording>;
  readRecording?(): Promise<string | null>;
  stopListening?(): void;
  /** Lets music play again and deletes the recording. */
  releaseEar?(): void;
  /** Turns music down for a spoken direction. False during a call: say nothing. */
  musicDown?(): boolean;
  musicUp?(): void;
  addListener(name: 'onRideAction', fn: (e: { name: 'end' | 'cancel' | 'failed' | 'notRiding' | 'riding' }) => void): Subscription;
  addListener(name: 'onRideFix', fn: (e: RideFix) => void): Subscription;
};

export const Native = requireOptionalNativeModule<NativeSentrics>('SentricsNative');
