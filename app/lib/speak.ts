// Spoken replies. They play like music, so they come out of whatever the rider hears music through.
import * as Speech from 'expo-speech';
import { Native } from './native';
import type { Lang } from './replies';

const voices: Partial<Record<Lang, string>> = {};
let looked: Promise<void> | null = null;

/** An Indian voice stored on the phone, so replies work with no signal. */
function findVoices(): Promise<void> {
  looked ??= Speech.getAvailableVoicesAsync()
    .then((all) => {
      for (const lang of ['en', 'hi'] as const) {
        const indian = all.filter((v) => /[-_]IND?\b/i.test(v.language) && v.language.toLowerCase().startsWith(lang));
        const pick = indian.find((v) => /local/i.test(v.identifier)) ?? indian.find((v) => !/network/i.test(v.identifier));
        if (pick) voices[lang] = pick.identifier;
      }
    })
    .catch(() => undefined);
  return looked;
}

/** Resolves when it has been said, or was cut off. Never hangs if the phone has no voice. */
export async function speak(text: string, lang: Lang): Promise<void> {
  await Promise.race([findVoices(), new Promise((r) => setTimeout(r, 1_500))]);
  await new Promise<void>((resolve) => {
    const late = setTimeout(resolve, 3_000 + text.length * 120);
    const done = () => {
      clearTimeout(late);
      resolve();
    };
    // Only the bare language: expo-speech refuses "en-IN" and falls back to the phone's own.
    Speech.speak(text, { language: lang, voice: voices[lang], onDone: done, onStopped: done, onError: done });
  });
}

/** Room to speak over music. Null during a call, when Sentrics stays quiet. */
export function overMusic(): ((text: string, lang: Lang) => Promise<void>) | null {
  if (Native?.musicDown && !Native.musicDown()) return null;
  return (text, lang) => speak(text, lang).finally(() => Native?.musicUp?.());
}

/** Loads the voice early, so the first reply isn't late. */
export const prepareVoice = () => void findVoices();

export const hush = () => void Speech.stop();
