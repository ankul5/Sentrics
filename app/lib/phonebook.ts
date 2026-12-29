import * as Contacts from 'expo-contacts/legacy';

export type PhoneEntry = { name: string; phone: string };

/** Opens the system contact picker and returns the first number. */
export async function pickFromPhone(): Promise<PhoneEntry | null> {
  const c = await Contacts.presentContactPickerAsync();
  const phone = c?.phoneNumbers?.find((p) => p.number)?.number;
  if (!c || !phone) return null;
  return { name: c.name ?? phone, phone: phone.replace(/[^\d+]/g, '') };
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();

/** Finds phone contacts whose name matches a spoken name ("ankul", "mom"). */
export async function searchPhonebook(spoken: string): Promise<PhoneEntry[]> {
  const { status } = await Contacts.requestPermissionsAsync();
  if (status !== 'granted') return [];
  const q = norm(spoken);
  const { data } = await Contacts.getContactsAsync({
    name: spoken,
    fields: [Contacts.Fields.PhoneNumbers, Contacts.Fields.Name],
  });
  const out: PhoneEntry[] = [];
  for (const c of data) {
    const num = c.phoneNumbers?.find((p) => p.number)?.number;
    if (!num || !c.name) continue;
    const n = norm(c.name);
    if (n === q || n.startsWith(q) || n.split(' ').includes(q)) out.push({ name: c.name, phone: num.replace(/[^\d+]/g, '') });
  }
  return out.slice(0, 5);
}

/** Matches a spoken name against a short list (emergency contacts first). */
export function matchName<T extends { name: string }>(spoken: string, list: T[]): T[] {
  const q = norm(spoken);
  if (!q) return [];
  const exact = list.filter((c) => norm(c.name) === q);
  if (exact.length) return exact;
  return list.filter((c) => {
    const n = norm(c.name);
    return n.startsWith(q) || n.split(' ').some((w) => w === q || w.startsWith(q));
  });
}
