// Speech-to-text for Sentrics. Native speech recognition exists only in an
// installed app that was built with it; everywhere else the rider types instead.
import { requireOptionalNativeModule } from 'expo';
import { IS_EXPO_GO } from './env';
import { LISTEN_IN, type Lang } from './replies';

// Ask for the module itself: an older installed build may not contain it.
export const CAN_LISTEN = !IS_EXPO_GO && !!requireOptionalNativeModule('ExpoSpeechRecognition');

type Handlers = { onPartial: (t: string) => void; onFinal: (t: string) => void; onEnd: () => void; onError: (m: string) => void };

/** Starts listening and returns a cancel function that works straight away, even
 *  while the permission prompt is open. onEnd runs exactly once, whatever happens.
 *  Cancelling throws away what was heard, so a half-spoken "call…" never dials. */
export function listenOnce(lang: Lang, names: string[], h: Handlers): () => void {
  let done = false;
  let stopMic: (() => void) | null = null;
  const subs: { remove: () => void }[] = [];

  const finish = () => {
    if (done) return;
    done = true;
    subs.forEach((s) => s.remove());
    h.onEnd();
  };

  const run = async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { ExpoSpeechRecognitionModule: M } = require('expo-speech-recognition') as typeof import('expo-speech-recognition');
    const perm = await M.requestPermissionsAsync();
    if (done) return;
    if (!perm.granted) {
      h.onError('Microphone access is off for Sentrics. Allow it in Settings to talk to Sentrics.');
      finish();
      return;
    }
    // A session cancelled a moment ago can still report its end; ignore that.
    let begun = false;
    subs.push(
      M.addListener('start', () => {
        begun = true;
      }),
      M.addListener('result', (e) => {
        const text = e.results[0]?.transcript ?? '';
        if (e.isFinal) h.onFinal(text);
        else h.onPartial(text);
      }),
      M.addListener('error', (e) => {
        if (e.error === 'aborted') return;
        begun = true;
        if (e.error !== 'no-speech') h.onError(e.message || 'Sentrics could not hear that.');
      }),
      M.addListener('end', () => {
        if (begun) finish();
      }),
    );
    stopMic = () => M.abort();
    M.start({ lang: LISTEN_IN[lang], interimResults: true, continuous: false, contextualStrings: names });
  };

  run().catch(() => {
    if (done) return;
    h.onError('Voice input could not start. You can type instead.');
    finish();
  });

  return () => {
    if (done) return;
    finish();
    stopMic?.();
  };
}
