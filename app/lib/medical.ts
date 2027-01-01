import type { Contact, Rider } from '@/data/ProfileProvider';

/** What a stranger sees on the lock screen. */
export function medicalCard(rider: Rider, notes: string, contact: Contact | undefined) {
  return {
    title: rider.name ? `Medical info: ${rider.name}` : 'Medical info',
    text: [
      rider.bloodGroup && `Blood group: ${rider.bloodGroup}`,
      notes.trim() && `Allergies and conditions: ${notes.trim()}`,
      contact && `Emergency contact: ${contact.name}, ${contact.phone}`,
      'In an emergency call 112.',
    ]
      .filter(Boolean)
      .join('\n'),
  };
}
