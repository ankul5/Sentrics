// Matches a spoken name to a contact. Speech recognition spells names its own way
// ("Ankul" can arrive as "Ankool" or "अंकुल"), so there is an exact and a "sounds like" match.

const CONSONANTS: Record<string, string> = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n', च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n', त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm', य: 'y', र: 'r', ल: 'l', ळ: 'l', व: 'v',
  श: 'sh', ष: 'sh', स: 's', ह: 'h', क़: 'q', ख़: 'kh', ग़: 'g', ज़: 'z', ड़: 'd', ढ़: 'dh', फ़: 'f',
};
const VOWELS: Record<string, string> = {
  अ: 'a', आ: 'a', इ: 'i', ई: 'i', उ: 'u', ऊ: 'u', ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऑ: 'o', ऍ: 'e',
};
const SIGNS: Record<string, string> = {
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e',
};
const HALANT = '्';
const NUKTA = '़';

/** Hindi letters to English ones: "अंकुल" → "ankul". English text comes back unchanged. */
export function toLatin(text: string): string {
  // NFD would split the dotted letters differently per phone, so put the dot back by hand.
  const chars = [...text.normalize('NFC')];
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    let c = chars[i];
    if (chars[i + 1] === NUKTA) {
      c = (c + NUKTA).normalize('NFC');
      i++;
    }
    const base = CONSONANTS[c] ?? CONSONANTS[c.normalize('NFD')] ?? CONSONANTS[[...c][0]];
    if (base) {
      out += base;
      const next = chars[i + 1];
      if (next === HALANT) i++;
      // A consonant carries an "a" unless a vowel sign follows or the word ends.
      else if (next && !SIGNS[next] && /[\u0900-\u097F]/.test(next)) out += 'a';
    } else if (VOWELS[c]) out += VOWELS[c];
    else if (SIGNS[c]) out += SIGNS[c];
    else if (c === 'ं' || c === 'ँ') out += 'n';
    else if (c !== 'ः' && c !== NUKTA && c !== HALANT) out += c;
  }
  return out;
}

const words = (s: string) =>
  toLatin(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

/** How a word sounds, roughly: "Ankool" and "Ankul" both give "ankl". */
function sound(word: string): string {
  const w = word
    .replace(/ph/g, 'f')
    .replace(/[qc]k?/g, 'k')
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/y$/, 'i')
    .replace(/(?<=[a-z])h/g, '')
    .replace(/(.)\1+/g, '$1');
  return w[0] + w.slice(1).replace(/[aeiouy]/g, '');
}

export type NameMatch<T> = { people: T[]; sure: boolean };

/** Best matches only. `sure` is false when it only sounds alike, so Sentrics asks before calling. */
export function findNames<T extends { name: string }>(spoken: string, list: T[]): NameMatch<T> {
  const said = words(spoken);
  const none: NameMatch<T> = { people: [], sure: false };
  if (!said.length) return none;
  const named = list.map((item) => ({ item, name: words(item.name) }));
  const pick = (ok: (name: string[]) => boolean) => named.filter((n) => ok(n.name)).map((n) => n.item);

  const whole = pick((n) => n.join(' ') === said.join(' '));
  if (whole.length) return { people: whole, sure: true };
  const every = pick((n) => said.every((w) => n.includes(w)));
  if (every.length) return { people: every, sure: true };

  const starts = pick((n) => said.every((w) => w.length >= 3 && n.some((x) => x.startsWith(w))));
  if (starts.length) return { people: starts, sure: false };
  const alike = pick((n) => said.every((w) => sound(w).length >= 2 && n.some((x) => sound(x) === sound(w))));
  return { people: alike, sure: false };
}
