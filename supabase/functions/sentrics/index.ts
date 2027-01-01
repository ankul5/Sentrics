// Everything Sentrics needs the internet for, in one function:
//   ask    a question the phone couldn't answer itself (Cloudflare Workers AI, then Groq)
//   route  a place and the turns to it (Ola Maps)
//   hear   a spoken command to text, when Android's own fails (Groq Whisper)
// Keys are Supabase secrets, never in the app. A missing one only switches off its own part.
import { createClient } from 'npm:@supabase/supabase-js@2';

type Lang = 'en' | 'hi';
type Json = Record<string, unknown>;

/** An answer that isn't a success. `error` is what the app reacts to, `detail` is for whoever sets it up. */
class Problem extends Error {
  constructor(
    public status: number,
    public error: 'signed-out' | 'limit' | 'setup' | 'not-found' | 'failed',
    public detail: string,
  ) {
    super(detail);
  }
}

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const secret = (name: string): string => {
  const v = Deno.env.get(name)?.trim();
  if (!v) throw new Problem(503, 'setup', `${name} is missing in Supabase secrets`);
  return v;
};

/** Names the service in errors and logs, never the address: Ola's holds the key. */
async function fetchJson(service: string, url: string, init: RequestInit, waitMs: number): Promise<Json> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(waitMs) });
  } catch {
    throw new Problem(504, 'failed', `${service} did not answer`);
  }
  if (!res.ok) {
    console.error(service, 'answered', res.status);
    await res.body?.cancel();
    throw new Problem(502, 'failed', `${service} answered ${res.status}`);
  }
  try {
    return (await res.json()) as Json;
  } catch {
    throw new Problem(502, 'failed', `${service} sent something unreadable`);
  }
}

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') throw new Problem(405, 'failed', 'POST only');
    let body: Json;
    try {
      body = (await req.json()) as Json;
    } catch {
      throw new Problem(400, 'failed', 'bad request');
    }
    const kind = body.do;
    if (kind !== 'ask' && kind !== 'route' && kind !== 'hear') throw new Problem(400, 'failed', 'unknown request');
    await allow(req, kind);
    const lang: Lang = body.lang === 'hi' ? 'hi' : 'en';
    return reply(200, await (kind === 'ask' ? ask(body, lang) : kind === 'route' ? route(body, lang) : hear(body, lang)));
  } catch (e) {
    if (e instanceof Problem) return reply(e.status, { error: e.error, detail: e.detail });
    console.error('Unexpected', e instanceof Error ? e.name : 'error');
    return reply(500, { error: 'failed', detail: 'unexpected error' });
  }
});

/** Signed-in riders only, each with a daily limit (see the assistant_limits migration). */
async function allow(req: Request, kind: string) {
  const authorization = req.headers.get('Authorization') ?? '';
  const key = req.headers.get('apikey') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const db = createClient(Deno.env.get('SUPABASE_URL')!, key, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.auth.getUser(authorization.replace(/^Bearer /, ''));
  if (error || !data.user) throw new Problem(401, 'signed-out', 'sign in first');
  const taken = await db.rpc('assistant_take', { p_kind: kind });
  if (taken.error) {
    console.error('assistant_take', taken.error.code);
    throw new Problem(503, 'setup', 'run the assistant_limits migration');
  }
  if (taken.data !== true) throw new Problem(429, 'limit', 'daily limit reached');
}

// ---- Questions --------------------------------------------------------------

const MAX_QUESTION = 500;

function instructions(lang: Lang, context: Json): string {
  const now = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'full', timeStyle: 'short' });
  const facts = [`It is ${now} in India.`];
  if (context.riding === true) facts.push('The rider is riding right now.');
  if (typeof context.speedKmh === 'number') facts.push(`Their speed is ${Math.round(context.speedKmh)} km/h.`);
  if (typeof context.guidingTo === 'string') facts.push(`They are being guided to ${context.guidingTo.slice(0, 80)}.`);
  return `You are Sentrics, the voice in a motorcycle helmet in India. Your answer is read aloud to someone who may be riding.
${facts.join(' ')}

Answer in ${lang === 'hi' ? 'simple spoken Hindi, in Devanagari script' : 'plain English'}. One or two short sentences, 40 words at most. No lists, symbols, links or emoji.
You have no live information: no weather, news, scores, prices, traffic or distances. If asked, say you can't check that yet. If you aren't sure, say so.
Never encourage speeding, phone use or anything unsafe while riding. For an injury, tell them to stop somewhere safe and call 112.

If the rider is clearly asking you to do one of these things, answer with that one line and nothing else:
DO call: <name>
DO share: <name>   (send their location to someone)
DO navigate: <place>
DO speed:
DO helmet:   (helmet battery and temperature)
DO sos:   (they have crashed, are hurt or are in danger)
DO stop:   (stop directions)
Otherwise never write "DO".`;
}

type Message = { role: 'system' | 'user' | 'assistant'; content: string };

async function ask(body: Json, lang: Lang) {
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text || text.length > MAX_QUESTION) throw new Problem(400, 'failed', 'bad question');
  // Earlier questions, so "and what about tubeless?" makes sense.
  const before = (Array.isArray(body.before) ? body.before : [])
    .slice(-4)
    .filter((m): m is Message => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string')
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_QUESTION) }));
  const messages: Message[] = [
    { role: 'system', content: instructions(lang, (body.context ?? {}) as Json) },
    ...before,
    { role: 'user', content: text },
  ];

  const problems: Problem[] = [];
  for (const [by, model] of [['Cloudflare', cloudflare], ['Groq', groq]] as const) {
    try {
      const said = readable(await model(messages));
      if (said) return { ...said, by };
      problems.push(new Problem(502, 'failed', `${by} sent an empty answer`));
    } catch (e) {
      problems.push(e instanceof Problem ? e : new Problem(502, 'failed', `${by} failed`));
    }
  }
  // Not set up at all is worth saying apart from a bad moment.
  const kind = problems.every((p) => p.error === 'setup') ? 'setup' : 'failed';
  throw new Problem(kind === 'setup' ? 503 : 502, kind, problems.map((p) => p.detail).join('; '));
}

async function cloudflare(messages: Message[]): Promise<string> {
  const account = secret('CLOUDFLARE_ACCOUNT_ID');
  const res = await fetchJson(
    'Cloudflare',
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/ai/v1/chat/completions`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${secret('CLOUDFLARE_API_TOKEN')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: Deno.env.get('CLOUDFLARE_MODEL') || '@cf/google/gemma-4-26b-a4b-it',
        messages,
        max_completion_tokens: 220,
        temperature: 0.3,
        // It would otherwise think first, which is a long silence in a helmet.
        chat_template_kwargs: { enable_thinking: false },
      }),
    },
    7_000,
  );
  return content((res.result as Json | undefined) ?? res);
}

async function groq(messages: Message[]): Promise<string> {
  const res = await fetchJson(
    'Groq',
    'https://api.groq.com/openai/v1/chat/completions',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${secret('GROQ_API_KEY')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: Deno.env.get('GROQ_MODEL') || 'openai/gpt-oss-20b',
        messages,
        max_completion_tokens: 600,
        reasoning_effort: 'low',
        include_reasoning: false,
      }),
    },
    6_000,
  );
  return content(res);
}

function content(res: Json): string {
  const first = (res.choices as { message?: { content?: unknown } }[] | undefined)?.[0]?.message?.content;
  return typeof first === 'string' ? first : '';
}

const COMMAND = /^DO (call|share|navigate|speed|helmet|sos|stop)\b\s*:?\s*(.*)$/i;

/** A sentence that can be spoken, or something for the app to do. */
export function readable(raw: string): { reply: string } | { command: string; value: string } | null {
  const text = raw
    .replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '')
    .replace(/[*_`#]+/g, '')
    .trim();
  for (const line of text.split('\n')) {
    const m = COMMAND.exec(line.trim());
    if (m) return { command: m[1].toLowerCase(), value: m[2].replace(/[<>]/g, '').trim().slice(0, 80) };
  }
  const said = text
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!said) return null;
  if (said.length <= 400) return { reply: said };
  // Cut at the end of a sentence, never in the middle of one.
  const cut = said.slice(0, 400);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('। '), cut.lastIndexOf('? '));
  return { reply: end > 80 ? cut.slice(0, end + 1) : `${cut.trimEnd()}…` };
}

// ---- Speech to text ---------------------------------------------------------

/** The app records 10 seconds at most: about 430,000 characters as base64. */
const MAX_AUDIO = 600_000;

async function hear(body: Json, lang: Lang) {
  const key = secret('GROQ_API_KEY');
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    if (typeof body.audio !== 'string' || !body.audio || body.audio.length > MAX_AUDIO) throw new Error();
    bytes = Uint8Array.from(atob(body.audio), (c) => c.charCodeAt(0));
  } catch {
    throw new Problem(400, 'failed', 'bad recording');
  }
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: 'audio/wav' }), 'command.wav');
  form.append('model', 'whisper-large-v3-turbo');
  form.append('language', lang);
  form.append('temperature', '0');
  form.append('response_format', 'json');
  const res = await fetchJson(
    'Groq',
    'https://api.groq.com/openai/v1/audio/transcriptions',
    { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form },
    9_000,
  );
  return { text: typeof res.text === 'string' ? res.text.trim() : '' };
}

// ---- Places and turns: Ola Maps ---------------------------------------------
// The app only knows the Place and Route types below, so another map service can
// replace Ola by changing this section alone.

type Point = { lat: number; lng: number };
type Turn = 'left' | 'right' | 'straight' | 'uturn' | 'roundabout';
type Place = Point & { name: string; area: string; near: boolean };
type Route = {
  /** Points along the road: lat, lng, lat, lng… times 100,000. */
  line: number[];
  steps: (Point & { text: string; turn: Turn; metres: number })[];
  metres: number;
  seconds: number;
};

const OLA = 'https://api.olamaps.io';
/** "Nearest" further away than this isn't. */
const NEAR_KM = 40;

const point = (lat: unknown, lng: unknown): Point | null =>
  typeof lat === 'number' && typeof lng === 'number' && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;

async function route(body: Json, lang: Lang): Promise<{ place: Place | null; route: Route }> {
  const from = point(body.lat, body.lng);
  if (!from) throw new Problem(400, 'failed', 'no position');
  const to = body.to as Json | undefined;
  const known = to && point(to.lat, to.lng);
  if (known) return { place: null, route: await olaRoute(from, known, lang) };
  const wanted = typeof body.place === 'string' ? body.place.trim().slice(0, 120) : '';
  if (!wanted) throw new Problem(400, 'failed', 'no place');
  const place = await olaPlace(wanted, from);
  if (!place) throw new Problem(404, 'not-found', 'no such place');
  return { place, route: await olaRoute(from, place, lang) };
}

function ola(path: string, query: Record<string, string>, method: 'GET' | 'POST' = 'GET') {
  const params = new URLSearchParams({ ...query, api_key: secret('OLA_MAPS_KEY') });
  return fetchJson('Ola Maps', `${OLA}${path}?${params}`, { method, headers: { 'X-Request-Id': crypto.randomUUID() } }, 6_000);
}

export function km(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const s =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
}

/**
 * What riders look for on the road: how they say it, what to search for, and Ola's type.
 * Ola's types can't be trusted alone: it lists a food company as a hospital and gas agencies as petrol
 * pumps. Where `name` is set, the name has to fit too, and finding nothing beats a wrong place.
 */
type Kind = { said: RegExp; words: string; type: string; name?: RegExp; not?: RegExp };
const KINDS: Kind[] = [
  { said: /petrol|\bfuel\b|gas station|gas pump|पेट्रोल|पैट्रोल/, words: 'petrol pump', type: 'gas_station', name: /petrol|fuel|filling|indian ?oil|bharat|\bhpc?l?\b|hindustan|\bbpc?l?\b|\biocl?\b|nayara|essar|\bshell\b|reliance|jio-?bp|service station/i, not: /agency|charging|\blpg\b|indane|bharat ?gas|hp gas|electrical|depot|corporation|\boffice\b/i },
  { said: /charging|ev station|चार्जिंग/, words: 'EV charging station', type: 'gas_station', name: /charg|\bev\b|ather|\bgrid\b/i },
  { said: /hospital|clinic|doctor|अस्पताल|हॉस्पिटल/, words: 'hospital', type: 'hospital', name: /hospital|hosptial|nursing home|medical (?:college|cent)|trauma/i, not: /dental|dentist|\beye\b|nethra|netra|ayur|homo?eo|veterin|\bpets?\b|animal|skin|hair|cosmetic|fertility|\bivf\b|pharma|medicals?\b(?! (?:college|cent))|\bstores?\b|metro|bus stop|\bstop\b|\blab\b|patholog|canteen|parking|aushadh?i/i },
  { said: /medical|pharmacy|chemist|medicine|मेडिकल|दवा/, words: 'medical store', type: 'pharmacy', name: /medical|pharmac|chemist|medplus|apollo|drug|aushadh?i|medicine/i, not: /hospital(?!.*(?:medical|pharmac|aushadh?i))|pharmaceutical|assistance|agenc|studies|institute|distribut|research|college|veterin|\bpets?\b/i },
  { said: /puncture|puncher|\btyres?\b|\btires?\b|पंचर|पंक्चर|टायर/, words: 'puncture shop', type: 'car_repair', name: /pun[ck]|\bty(?:re|er)s?\b|\btires?\b/i },
  { said: /mechanic|garage|bike repair|service cent|मैकेनिक|मेकैनिक|गैराज/, words: 'bike repair', type: 'car_repair', name: /bike|garage|repair|motor ?cycle|wheeler|scooter|mechanic|\bauto|motors\b/i, not: /chair|furniture|mobile repair|laptop|car wash|parking|rental|\brent\b/i },
  { said: /\batm\b|एटीएम/, words: 'ATM', type: 'atm', name: /\batm\b|\bbank\b/i },
  { said: /police|पुलिस/, words: 'police station', type: 'police', name: /police|thana|chowki/i, not: /quarters?\b|wireless|director|commissioner|canteen|housing|colony|complaint/i },
  { said: /restaurant|\bfood\b|\bdhaba\b|\bkhana\b|रेस्टोरेंट|रेस्तरां|ढाबा|खाना/, words: 'restaurant', type: 'restaurant' },
  { said: /\btea\b|\bcoffee\b|\bcafe\b|\bchai\b|चाय|कैफे/, words: 'cafe', type: 'cafe' },
  { said: /parking|पार्किंग/, words: 'parking', type: 'parking' },
  { said: /\bhotels?\b|होटल/, words: 'hotel', type: 'lodging' },
  { said: /toilet|washroom|restroom|टॉयलेट|शौचालय/, words: 'public toilet', type: '' },
];
const NEAREST =
  /(?:^|\s)(?:nearest|closest|nearby|near me|near by|around here|(?:sabse (?:paas|pass)|paas|(?:sabse )?(?:nazdeek|najdeek|nazdeeki|najdiki))(?: (?:wala|wale|ka|ki|ke|mein))?|(?:सबसे )?(?:पास|नज़दीक|नजदीक|नज़दीकी|नजदीकी)(?: (?:वाला|वाले|का|की|के|में))?)(?=\s|$)/g;
const GENERIC = /^(?:a |an |the |any |some |koi |कोई )?[\p{L}\p{M} ]{2,30}$/u;

/** "nearest petrol pump" → look around. "Pune" or "HP petrol pump Baner" → look it up by name. */
export function wantedPlace(said: string): { near: boolean; words: string; kind?: Kind } {
  const text = said.toLowerCase();
  const words = text.replace(NEAREST, ' ').replace(/\s+/g, ' ').trim();
  const kind = KINDS.find((k) => k.said.test(words));
  const asked = words !== text.replace(/\s+/g, ' ').trim();
  // A bare "petrol pump" means the nearest one too.
  const bare = !!kind && GENERIC.test(words) && words.split(' ').length <= (/ (?:pump|station|store|shop|center|centre|पंप|स्टेशन|स्टोर)$/.test(words) ? 2 : 1);
  if (kind && (asked || bare)) return { near: true, words: kind.words, kind };
  return { near: asked, words: words || text };
}

/** Parts of an address that don't tell a rider where something is. */
const NOT_AREA = /^\W*(?:near|next|opp|opposite|opposit|behind|above|beside|ground|floor|shop|plot|flat|sr|survey|s\.? ?no|no|unit|block|india)\b|\bfloor\b|\d/i;

type Found = Point & { name: string; area: string; km: number };

function readPlaces(res: Json, from: Point): Found[] {
  const list = (Array.isArray(res.predictions) ? res.predictions : Array.isArray(res.geocodingResults) ? res.geocodingResults : []) as Json[];
  return list.flatMap((p) => {
    const at = (p.geometry as { location?: Json } | undefined)?.location;
    const where = point(at?.lat, at?.lng);
    if (!where) return [];
    const parts = p.structured_formatting as { main_text?: string; secondary_text?: string } | undefined;
    const full = String(p.formatted_address ?? p.description ?? '');
    const name = String(parts?.main_text || p.name || full.split(',')[0] || '').trim();
    const rest = parts?.secondary_text || (full.startsWith(name) ? full.slice(name.length) : full);
    // The part of town or the city is enough to hear whether it is the right one.
    const area = rest.split(',').map((x) => x.trim()).filter((x) => x.length > 2 && !NOT_AREA.test(x) && !name.toLowerCase().includes(x.toLowerCase()))[0] ?? '';
    return name ? [{ ...where, name, area, km: km(from, where) }] : [];
  });
}

/** Ola puts places it can't locate on the middle of their postcode, one on top of the other. */
export function located(list: Found[]): Found[] {
  const at = (p: Found) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;
  const count = new Map<string, number>();
  for (const p of list) count.set(at(p), (count.get(at(p)) ?? 0) + 1);
  return list.filter((p) => count.get(at(p))! < 3);
}

async function olaPlace(said: string, from: Point): Promise<Place | null> {
  const { near, words, kind } = wantedPlace(said);
  const location = `${from.lat},${from.lng}`;
  const problems: unknown[] = [];
  let answered = false;
  const look = async (path: string, query: Record<string, string>) => {
    try {
      const res = readPlaces(await ola(path, query), from);
      answered = true;
      return res;
    } catch (e) {
      if (e instanceof Problem && e.error === 'setup') throw e;
      problems.push(e);
      return [];
    }
  };

  if (near) {
    const fits = (p: Found) => p.km <= NEAR_KM && (!kind?.name || kind.name.test(p.name)) && !kind?.not?.test(p.name);
    const close = (l: Found[]) => located(l).filter(fits).sort((a, b) => a.km - b.km)[0];
    let best = kind?.type
      ? close(await look('/places/v1/nearbysearch', { layers: 'venue', types: kind.type, location, radius: '15000', rankBy: 'distance', withCentroid: 'true', limit: '50' }))
      : undefined;
    // These two aren't sorted by distance, so the nearest of both is the better answer.
    best ??= close(
      (await Promise.all([
        look('/places/v1/textsearch', { input: words, location, radius: '15000', size: '10' }),
        look('/places/v1/autocomplete', { input: words, location }),
      ])).flat(),
    );
    if (best) return { lat: best.lat, lng: best.lng, name: best.name, area: best.area, near: true };
  } else {
    const byName = await look('/places/v1/autocomplete', { input: words, location });
    const exact = byName.find((p) => p.name.toLowerCase() === words);
    const best =
      exact ??
      byName[0] ??
      (await look('/places/v1/textsearch', { input: words, location }))[0] ??
      (await look('/places/v1/geocode', { address: words }))[0];
    if (best) return { lat: best.lat, lng: best.lng, name: best.name, area: best.area, near: false };
  }
  if (!answered && problems.length) throw problems[0];
  return null;
}

async function olaRoute(from: Point, to: Point, lang: Lang): Promise<Route> {
  const query = {
    origin: `${from.lat},${from.lng}`,
    destination: `${to.lat},${to.lng}`,
    steps: 'true',
    overview: 'full',
    alternatives: 'false',
    language: lang,
  };
  const read = async (q: Record<string, string>) => readRoute(await ola('/routing/v1/directions', q, 'POST'), from, lang);
  let found: Route | null = null;
  try {
    found = await read({ ...query, mode: 'two_wheeler' });
  } catch (e) {
    if (e instanceof Problem && e.error === 'setup') throw e;
  }
  // In case two-wheeler routes or this language aren't offered here.
  found ??= await read({ ...query, language: 'en' });
  if (!found) throw new Problem(404, 'not-found', 'no route there');
  return found;
}

/** Google's packed format, which Ola uses too. */
export function unpack(packed: string, precision: number): number[] {
  const out: number[] = [];
  const now = [0, 0];
  let i = 0;
  while (i < packed.length) {
    for (const axis of [0, 1]) {
      let shift = 0;
      let value = 0;
      let c: number;
      do {
        if (i >= packed.length) return out;
        c = packed.charCodeAt(i++) - 63;
        value += (c & 31) * 2 ** shift;
        shift += 5;
      } while (c >= 32);
      now[axis] += value % 2 ? -(value + 1) / 2 : value / 2;
    }
    out.push(Math.round((now[0] / precision) * 1e5), Math.round((now[1] / precision) * 1e5));
  }
  return out;
}

/** Drops points a rider couldn't tell apart (within about 6 m), so long routes stay small. */
export function thin(line: number[]): number[] {
  const n = line.length / 2;
  if (n < 3) return line;
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const squeeze = Math.cos((line[0] / 1e5) * (Math.PI / 180));
  const todo: [number, number][] = [[0, n - 1]];
  while (todo.length) {
    const [a, b] = todo.pop()!;
    const [ay, ax] = [line[a * 2], line[a * 2 + 1] * squeeze];
    const dy = line[b * 2] - ay;
    const dx = line[b * 2 + 1] * squeeze - ax;
    const long = dx * dx + dy * dy;
    let far = 0;
    let at = 0;
    for (let i = a + 1; i < b; i++) {
      const y = line[i * 2] - ay;
      const x = line[i * 2 + 1] * squeeze - ax;
      const t = long ? Math.max(0, Math.min(1, (x * dx + y * dy) / long)) : 0;
      const d = (x - t * dx) ** 2 + (y - t * dy) ** 2;
      if (d > far) [far, at] = [d, i];
    }
    // One unit is about 1.1 m.
    if (far > 5.5 ** 2) {
      keep[at] = 1;
      todo.push([a, at], [at, b]);
    }
  }
  return line.filter((_, i) => keep[i >> 1]);
}

const PHRASE: Record<Lang, Record<Turn, string>> = {
  en: { left: 'Turn left', right: 'Turn right', straight: 'Go straight', uturn: 'Make a U-turn', roundabout: 'Take the roundabout' },
  hi: { left: 'बाएँ मुड़ें', right: 'दाएँ मुड़ें', straight: 'सीधे चलें', uturn: 'यू-टर्न लें', roundabout: 'गोल चक्कर लें' },
};

export function whichTurn(step: Json): Turn {
  const said = `${step.maneuver ?? ''} ${step.instructions ?? ''}`.toLowerCase();
  if (/u-?_?\s?turn/.test(said)) return 'uturn';
  if (/roundabout|rotary/.test(said)) return 'roundabout';
  const m = String(step.maneuver ?? '').toLowerCase();
  for (const words of [m, String(step.instructions ?? '').toLowerCase()]) {
    // "Turn right onto Left Bank Road" is a right turn: the first one counts.
    const side = /\b(left|right)\b/.exec(words.replace(/[_-]/g, ' '));
    if (side) return side[1] as Turn;
  }
  if (typeof step.bearing_before === 'number' && typeof step.bearing_after === 'number') {
    const swing = ((step.bearing_after - step.bearing_before + 540) % 360) - 180;
    if (Math.abs(swing) > 165) return 'uturn';
    if (Math.abs(swing) > 30) return swing > 0 ? 'right' : 'left';
  }
  return 'straight';
}

export function readRoute(res: Json, from: Point, lang: Lang): Route | null {
  const best = (res.routes as Json[] | undefined)?.[0];
  const legs = (best?.legs as Json[] | undefined) ?? [];
  if (!best || !legs.length) return null;

  const steps = legs.flatMap((l) => (l.steps as Json[] | undefined) ?? []).flatMap((st) => {
    const at = st.start_location as Json | undefined;
    const where = point(at?.lat, at?.lng);
    if (!where) return [];
    // The last one says "you have arrived". The app says that itself, at the right moment.
    if (/arriv/i.test(String(st.maneuver ?? ''))) return [];
    const turn = whichTurn(st);
    const said = String(st.instructions ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().replace(/[.।]$/, '');
    // Ola's Hindi for "Head north" makes no sense when spoken.
    const start = lang === 'hi' && st.maneuver === 'depart';
    const right = !start && (lang === 'hi' ? /[\u0900-\u097F]/.test(said) : /[a-z]/i.test(said));
    return [{ ...where, text: right ? said.slice(0, 140) : PHRASE[lang][turn], turn, metres: Number(st.distance) || 0 }];
  });

  // Points are packed to 5 or 6 decimals. The right one starts where the rider is.
  let line: number[] = [];
  if (typeof best.overview_polyline === 'string') {
    for (const precision of [1e5, 1e6]) {
      const tried = unpack(best.overview_polyline, precision);
      if (tried.length >= 4 && km(from, { lat: tried[0] / 1e5, lng: tried[1] / 1e5 }) < 5) {
        line = tried;
        break;
      }
    }
  }
  // Without the line there is no telling whether the rider is still on the road.
  if (!line.length || !steps.length) return null;
  const sum = (key: string) => legs.reduce((n, l) => n + (Number(l[key]) || 0), 0);
  const metres = sum('distance') || steps.reduce((n, x) => n + x.metres, 0);
  return { line: thin(line), steps, metres, seconds: sum('duration') || metres / 8 };
}
