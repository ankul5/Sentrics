import * as Contacts from 'expo-contacts/legacy';
import { AppState } from 'react-native';

export type PhoneEntry = { name: string; phone: string };

/** Opens the system contact picker and returns the first number. */
export async function pickFromPhone(): Promise<PhoneEntry | null> {
  const c = await Contacts.presentContactPickerAsync();
  const phone = c?.phoneNumbers?.find((p) => p.number)?.number;
  if (!c || !phone) return null;
  return { name: c.name ?? phone, phone: phone.replace(/[^\d+]/g, '') };
}

const KEEP_MS = 5 * 60_000;
let kept: { at: number; people: PhoneEntry[] } | null = null;

/** Everyone in the phone's contacts who has a number. Matching a spoken name is in names.ts. */
export async function readPhonebook(): Promise<PhoneEntry[]> {
  if (kept && Date.now() - kept.at < KEEP_MS) return kept.people;
  // With the phone locked nobody can answer a question, so only ask with the app open.
  const { status } =
    AppState.currentState === 'active' ? await Contacts.requestPermissionsAsync() : await Contacts.getPermissionsAsync();
  if (status !== 'granted') return [];
  const { data } = await Contacts.getContactsAsync({ fields: [Contacts.Fields.PhoneNumbers, Contacts.Fields.Name] });
  const people: PhoneEntry[] = [];
  for (const c of data) {
    const num = c.phoneNumbers?.find((p) => p.number)?.number;
    if (num && c.name) people.push({ name: c.name, phone: num.replace(/[^\d+]/g, '') });
  }
  kept = { at: Date.now(), people };
  return people;
}
