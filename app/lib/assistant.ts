// Sentrics's command handling. Common riding commands are understood on the
// phone, with no internet. Anything else goes to the sentrics-ai Edge Function
// (Claude Haiku) when it is deployed and the phone is online.
import { Linking } from 'react-native';
import type { Contact } from '@/data/ProfileProvider';
import { matchName, searchPhonebook, type PhoneEntry } from './phonebook';
import { supabase } from './supabase';

export type Intent =
  | { kind: 'call'; who: string }
  | { kind: 'share'; who: string }
  | { kind: 'navigate'; place: string }
  | { kind: 'speed' }
  | { kind: 'helmet' }
  | { kind: 'sos' }
  | { kind: 'cancel' }
  | { kind: 'ask'; text: string };

export function parse(text: string): Intent {
  const t = text.toLowerCase().replace(/^(hey |ok )?(sentrics|sentrix|sentric|centrics)[, ]*/, '').trim();
  let m: RegExpExecArray | null;
  if ((m = /^(?:please )?(?:call|phone|ring|dial)\s+(.+)$/.exec(t))) return { kind: 'call', who: m[1] };
  if ((m = /(?:send|share)\s+(?:my\s+)?(?:live\s+)?location\s+(?:to|with)\s+(.+)$/.exec(t))) return { kind: 'share', who: m[1] };
  if ((m = /^(?:navigate|take me|directions|go)\s+(?:to\s+)?(.+)$/.exec(t))) return { kind: 'navigate', place: m[1] };
  if (/\b(speed|how fast)\b/.test(t)) return { kind: 'speed' };
  if (/\b(battery|helmet|temperature)\b/.test(t)) return { kind: 'helmet' };
  if (/^(sos|help me|emergency|send sos)\b/.test(t)) return { kind: 'sos' };
  if (/^(cancel|stop|i'?m ok|i am ok)\b/.test(t)) return { kind: 'cancel' };
  return { kind: 'ask', text };
}

/** Emergency contacts first, then the phone's address book. */
export async function resolvePerson(spoken: string, saved: Contact[]): Promise<PhoneEntry[]> {
  const fromSaved = matchName(spoken, saved);
  if (fromSaved.length) return fromSaved.map((c) => ({ name: c.name, phone: c.phone }));
  try {
    return await searchPhonebook(spoken);
  } catch {
    return [];
  }
}

export function openNavigation(place: string) {
  void Linking.openURL(`google.navigation:q=${encodeURIComponent(place)}&mode=l`).catch(() =>
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}&travelmode=two-wheeler`),
  );
}

export async function askCloud(text: string, context: Record<string, unknown>): Promise<string | null> {
  try {
    const { data, error } = await supabase.functions.invoke<{ reply: string }>('sentrics-ai', {
      body: { text, context },
    });
    if (error || !data?.reply) return null;
    return data.reply;
  } catch {
    return null;
  }
}
