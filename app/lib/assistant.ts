// What Sentrics does with a command. Understanding it is in commands.ts and works
// offline. Anything else goes to the sentrics Edge Function, which asks a free AI.
import { AppState, Linking } from 'react-native';
import type { Contact } from '@/data/ProfileProvider';
import { cloud, type CloudReply } from './cloud';
import { findNames, type NameMatch } from './names';
import { readPhonebook, type PhoneEntry } from './phonebook';

const ENOUGH = 5;

/** Emergency contacts first, then the phone's address book. */
export async function resolvePerson(spoken: string, saved: Contact[]): Promise<NameMatch<PhoneEntry>> {
  const list = saved.map((c) => ({ name: c.name, phone: c.phone }));
  const near = findNames(spoken, list);
  if (near.sure) return near;
  const book = findNames(spoken, await readPhonebook().catch(() => []));
  const best = book.sure || !near.people.length ? book : near;
  // The same person is often saved twice, once by the SIM and once by Google.
  const seen = new Set<string>();
  const people = best.people.filter((p) => {
    const key = p.phone.replace(/\D/g, '').slice(-10);
    return !seen.has(key) && !!seen.add(key);
  });
  return { people: people.slice(0, ENOUGH), sure: best.sure };
}

/** Google Maps needs the phone unlocked. Returns false when it can't be opened. */
export function openNavigation(place: string): boolean {
  if (AppState.currentState !== 'active') return false;
  void Linking.openURL(`google.navigation:q=${encodeURIComponent(place)}&mode=l`).catch(() =>
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}&travelmode=two-wheeler`),
  );
  return true;
}

export type Before = { role: 'user' | 'assistant'; content: string };
/** Something to say, or a command it recognised in words the phone didn't. */
export type Answer = ({ reply: string; command?: undefined } | { command: string; value: string }) & { by: string };

/** The question goes out as it was said. Contacts, phone numbers and position never do. */
export const askCloud = (text: string, lang: string, context: Record<string, unknown>, before: Before[]): Promise<CloudReply<Answer>> =>
  cloud<Answer>({ do: 'ask', text: text.slice(0, 500), lang, context, before }, 16_000);
