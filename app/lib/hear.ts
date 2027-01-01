// Hands-free listening: record through the earbuds (Ear.kt), then turn it into text.
// Android's own speech recognition is tried first. If it fails, the recording goes to
// the sentrics Edge Function (Groq Whisper), when that is set up.
import { cloud } from './cloud';
import { CAN_LISTEN } from './listen';
import { Native, type Recording } from './native';
import { LISTEN_IN, type Lang } from './replies';

export const CAN_HANDS_FREE = CAN_LISTEN && !!Native?.listenHandsFree && !!Native.canListenHandsFree?.();

/** The longest a recording can take: earbuds switching over, the beep and 10 s of speech. */
const RECORD_WAIT_MS = 22_000;
const ANDROID_WAIT_MS = 12_000;
const CLOUD_WAIT_MS = 12_000;

export type Heard = {
  status: Recording['status'] | 'no-speech' | 'no-text';
  text: string;
  /** For the voice test: which mic, and who turned it into text. */
  detail: string;
};

let abortText: (() => void) | null = null;

/** Drops whatever is being recorded or turned into text. */
export function stopHearing() {
  Native?.stopListening?.();
  abortText?.();
}

/** One spoken command. Beeps when it is ready to listen. */
export async function hear(lang: Lang, names: string[], onRecorded: () => void): Promise<Heard> {
  let late: ReturnType<typeof setTimeout> | undefined;
  const rec = await Promise.race([
    Native!.listenHandsFree!().catch((): Recording => ({ status: 'failed' })),
    new Promise<Recording>((r) => {
      late = setTimeout(() => {
        Native?.stopListening?.();
        r({ status: 'failed' });
      }, RECORD_WAIT_MS);
    }),
  ]);
  clearTimeout(late);
  const mic = rec.micName && rec.mic !== 'phone' ? rec.micName : rec.mic === 'phone' ? 'Phone mic' : '';
  if (rec.status !== 'ok' || !rec.path) return { status: rec.status, text: '', detail: mic };
  onRecorded();

  const local = await byAndroid(rec.path, lang, names);
  if (local.text) return { status: 'ok', text: local.text, detail: `${mic} · Android` };
  if (!rec.speech) return { status: 'no-speech', text: '', detail: `${mic} · silence` };
  const online = await byCloud(lang);
  if (online.text) return { status: 'ok', text: online.text, detail: `${mic} · Groq (Android: ${local.why})` };
  return { status: 'no-text', text: '', detail: `${mic} · Android: ${local.why} · Groq: ${online.why}` };
}

function byAndroid(path: string, lang: Lang, names: string[]): Promise<{ text: string; why: string }> {
  return new Promise((resolve) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { ExpoSpeechRecognitionModule: M } = require('expo-speech-recognition') as typeof import('expo-speech-recognition');
    const finals: string[] = [];
    let partial = '';
    let why = 'no words';
    // A session stopped a moment ago can still report its end; ignore that.
    let begun = false;
    abortText = () => M.abort();
    const finish = () => {
      abortText = null;
      clearTimeout(late);
      subs.forEach((s) => s.remove());
      resolve({ text: (finals.join(' ') || partial).trim(), why });
    };
    const late = setTimeout(() => {
      why = 'no answer';
      finish();
      M.abort();
    }, ANDROID_WAIT_MS);
    const subs = [
      M.addListener('audiostart', () => {
        begun = true;
      }),
      M.addListener('result', (e) => {
        const t = e.results[0]?.transcript ?? '';
        if (!t) return;
        if (e.isFinal) {
          finals.push(t);
          partial = '';
        } else partial = t;
      }),
      M.addListener('error', (e) => {
        if (e.error === 'aborted') return;
        begun = true;
        why = e.error;
      }),
      M.addListener('end', () => {
        if (begun) finish();
      }),
    ];
    try {
      M.start({
        lang: LISTEN_IN[lang],
        interimResults: true,
        continuous: false,
        contextualStrings: names,
        audioSource: { uri: `file://${path}`, audioChannels: 1, sampleRate: 16_000, chunkDelayMillis: 40 },
      });
    } catch {
      why = 'did not start';
      finish();
    }
  });
}

async function byCloud(lang: Lang): Promise<{ text: string; why: string }> {
  const audio = await Native?.readRecording?.().catch(() => null);
  if (!audio) return { text: '', why: 'no recording' };
  const res = await cloud<{ text: string }>({ do: 'hear', audio, lang }, CLOUD_WAIT_MS);
  return res.ok ? { text: res.data.text?.trim() ?? '', why: 'no words' } : { text: '', why: res.detail || res.why };
}
