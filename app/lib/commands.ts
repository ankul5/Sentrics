// What the rider asked for. Works on the phone with no internet, in English,
// Hindi and the usual mix of both. No app imports here, so it can be tested alone.
import { findNames } from './names';

export type Intent =
  | { kind: 'call'; who: string }
  | { kind: 'share'; who: string }
  /** spoken: Sentrics reads the turns itself, even with the app open. */
  | { kind: 'navigate'; place: string; spoken: boolean }
  | { kind: 'progress' }
  | { kind: 'stopGuide' }
  | { kind: 'speed' }
  | { kind: 'helmet' }
  | { kind: 'sos' }
  | { kind: 'cancel' }
  | { kind: 'ask'; text: string };

/** Lower case, no punctuation, no "hey Sentrics" or "please". */
function tidy(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\b(?:[a-z]\.){2,}/g, (m) => m.replace(/\./g, '')) // S.O.S. → sos
    .replace(/[.,!?;:।"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:hey |ok |okay |hi )?(?:sentrics|sentrix|sentric|centrics|centric|सेंट्रिक्स) ?/, '')
    .replace(/^(?:please|can you|could you|will you|i want to|i need to|zara|कृपया|ज़रा|जरा) (?:please )?/, '')
    .replace(/ (?:please|for me|right now|now|प्लीज़|प्लीज)$/, '')
    .trim();
}

const cleanWho = (s: string) =>
  s
    .replace(/^(?:to|my|mere|meri|mera|मेरे|मेरी|मेरा) /, '')
    .replace(/ (?:on (?:the |her |his )?(?:phone|mobile))$/, '')
    .trim();
const cleanPlace = (s: string) => s.replace(/^(?:to |the |a |an )+/, '').trim();

const DO = '(?:karo|kar do|kar dijiye|kar|karna|lagao|laga do|milao|mila do|करो|कर दो|कर दीजिए|कर|करना|लगाओ|लगा दो|मिलाओ|मिला दो)';
const CALL = '(?:call|phone|fon|कॉल|काॅल|फोन|फ़ोन)';
const SEND = '(?:bhejo|bhej do|bhejna|send karo|send kar do|share karo|share kar do|भेजो|भेज दो|भेजना|शेयर करो|शेयर कर दो|सेंड करो|सेंड कर दो)';
const PLACE = '(?:location|लोकेशन)';
const MY = '(?:(?:mera|meri|mere|apna|apni|my|मेरा|मेरी|मेरे|अपना|अपनी) )?(?:(?:live|लाइव) )?';

const rx = (s: string) => new RegExp(`^${s}$`);

const CALLS = [
  rx(`${CALL} ${DO} (.+) (?:ko|को)`),
  rx(`(?:call|phone|ring|dial)(?: up)?(?: (.+))?`),
  rx(`(?:make|place) a (?:phone )?call to (.+)`),
  rx(`give (.+) a (?:call|ring)`),
  rx(`(.+) (?:ko|को) ${CALL}(?: ${DO})?`),
];
const SHARES = [
  rx(`(?:send|share|text) (?:my )?(?:live |current )?location(?: (?:to|with) (.+))?`),
  rx(`(?:send|share|text) (.+?) my (?:live |current )?location`),
  rx(`(?:tell|let) (.+?) (?:know )?where i am`),
  rx(`(.+) (?:ko|को) ${MY}${PLACE} ${SEND}`),
  rx(`${MY}${PLACE} (.+) (?:ko|को) ${SEND}`),
  rx(`${MY}${PLACE} ${SEND}(?: (.+) (?:ko|को))?`),
];
const GUIDES = [
  rx(`guide(?: me)?(?: to)? (.+)`),
  rx(`(?:speak|say|read)(?: me)?(?: the)? directions? to (.+)`),
  rx(`(.+?) (?:ka|का) (?:rasta|raasta|रास्ता) (?:bolo|bol ke batao|bolte raho|बोलो|बोलकर बताओ|बोलते रहो)`),
];
const NAV = '(?:navigation|navigating|navigate|directions?|guidance|guiding(?: me)?|rasta|raasta|नेविगेशन|नैविगेशन|रास्ता)';
const STOP_GUIDE = [
  rx(`(?:stop|end|cancel|close|exit|quit|turn off)(?: the)? ${NAV}`),
  rx(`${NAV} (?:band|bandh|बंद|बन्द)(?: (?:karo|kar do|कर दो|करो))?`),
];
const PROGRESS = [
  rx(`(?:what(?:'s| is) )?(?:the |my )?next turn`),
  rx(`how (?:far|long|much further|much longer|much more)(?: (?:is it|is left|to go|left|now|more|until (?:we|i) (?:arrive|get there)|till (?:we|i) (?:arrive|get there)))*`),
  rx(`when (?:will|do) (?:i|we) (?:arrive|reach|get there)`),
  rx(`(?:aur |abhi )?kitn[ai] (?:door|dur|time|der|aur)(?: (?:hai|baki|baaki|bacha|lagega|lagegi|aur))*`),
  rx(`(?:और |अभी )?कितन[ाी] (?:दूर|समय|टाइम|देर|और)(?: (?:है|बाकी|बाक़ी|बचा|लगेगा|लगेगी|और))*`),
  rx(`(?:agla|अगला) (?:mod|turn|मोड़|मोड़|टर्न)(?: .+)?`),
];
const PLACES = [
  rx(`(?:navigate|take me|directions?|route|drive|go)(?: to)? (.+)`),
  rx(`(?:give|show|tell) me (?:the )?(?:directions?|way|route) to (.+)`),
  rx(`(?:how (?:do|can) i (?:get|go|reach)|how to (?:get|go|reach)|way)(?: to)? (.+)`),
  rx(`(?:find|show|where is|where's)(?: me)? (?:the |a )?((?:nearest|closest|nearby) .+)`),
  rx(`((?:nearest|closest) .+)`),
  rx(`(?:mujhe |मुझे )?(.+?)(?: (?:tak|तक))? (?:le chalo|le jao|jana hai|jaana hai|ले चलो|ले जाओ|जाना है)`),
  rx(`(.+?) (?:ka|का) (?:rasta|raasta|रास्ता)(?: (?:batao|bata do|dikhao|dikha do|बताओ|बता दो|दिखाओ|दिखा दो))?`),
  rx(`((?:sabse (?:paas|pass|nazdeek)|nazdeeki|सबसे (?:पास|नज़दीक|नजदीक)|नज़दीकी|नजदीकी) .+?)(?: (?:kahan|kaha|कहाँ|कहां)(?: (?:hai|है))?)?`),
];

const SOS = /^(?:(?:send |start )?(?:an )?(?:sos|s o s)|(?:this is an |it's an )?emergency|help|help me|i need help|bachao|madad(?: karo)?|मदद(?: करो)?|बचाओ|एसओएस)(?: (?:sos|help|help me|bachao|madad|मदद|बचाओ))*$/;
const CANCEL =
  /^(?:cancel|stop|never ?mind|i'?m (?:ok|okay|fine|alright)|i am (?:ok|okay|fine|alright)|ruko|band karo|rehne do|main theek|रुको|बंद करो|रद्द|रहने दो|कैंसल|कैंसिल|मैं ठीक)(?: |$)/;
const SPEED = [
  /^(?:my |current )?speed$/,
  /\b(?:my|our|current) speed\b(?! (?:limit|camera))/,
  /^what(?:'s| is) the speed$/,
  /\bhow fast (?:am i|are we)\b/,
  /\b(?:kitni speed|speed kitni|kitna tez|kitni tez)\b/,
  /(?:कितनी स्पीड|स्पीड कितनी|मेरी स्पीड|मेरी रफ्तार|कितना तेज|कितनी तेज)/,
];
const HELMET = [
  /^(?:battery|helmet|helmet status|status)$/,
  /\bhelmet(?:'s)? (?:battery|charge|temperature|temp|status)\b(?! (?:life|replacement))/,
  /\b(?:battery|charge|temperature) (?:of|in|on) (?:my|the) helmet\b/,
  /^(?:how much|what's the|what is the|check(?: the| my)?) (?:battery|charge)(?: (?:level|left|is left))?$/,
  /^battery (?:level|left|kitni(?: hai)?|kitna(?: hai)?)$/,
  /\bis (?:my|the) helmet (?:connected|linked|on|ok|okay|working)\b/,
  /\bhelmet (?:ki|ka) (?:battery|charge|temperature)\b/,
  /(?:हेलमेट|हैलमेट) (?:की|का) (?:बैटरी|बैट्री|चार्ज|तापमान|टेंपरेचर)/,
  /^(?:बैटरी|बैट्री) कितनी(?: है)?$/,
];

function first(patterns: RegExp[], t: string): string | null {
  for (const p of patterns) {
    const m = p.exec(t);
    if (m) return m.slice(1).find((x) => x !== undefined) ?? '';
  }
  return null;
}

export function parse(text: string): Intent {
  const t = tidy(text);
  if (SOS.test(t)) return { kind: 'sos' };
  // Before cancel, so "stop navigation" never stops an SOS.
  if (first(STOP_GUIDE, t) !== null) return { kind: 'stopGuide' };
  if (CANCEL.test(t)) return { kind: 'cancel' };
  if (SPEED.some((p) => p.test(t))) return { kind: 'speed' };
  if (HELMET.some((p) => p.test(t))) return { kind: 'helmet' };
  const share = first(SHARES, t);
  if (share !== null) return { kind: 'share', who: cleanWho(share) };
  const call = first(CALLS, t);
  if (call !== null) return { kind: 'call', who: cleanWho(call) };
  if (first(PROGRESS, t) !== null) return { kind: 'progress' };
  const spoken = first(GUIDES, t);
  if (spoken) return { kind: 'navigate', place: cleanPlace(spoken), spoken: true };
  const place = first(PLACES, t);
  if (place) return { kind: 'navigate', place: cleanPlace(place), spoken: false };
  return { kind: 'ask', text };
}

export function yesOrNo(text: string): boolean | null {
  const t = tidy(text);
  if (/^(?:no|nope|nahi|nahin|mat|don't|wrong|नहीं|नही|मत)(?: |$)/.test(t) || CANCEL.test(t)) return false;
  if (/^(?:yes|yeah|yep|yup|ok|okay|sure|correct|right|haan|han|ha|ji|theek hai|हां|हाँ|हा|जी|ठीक है)(?: |$)/.test(t)) return true;
  return null;
}

const ORDER = [
  /\b(?:first|1st|pehla|pehle|pahla)\b|पहला|पहले|पहली/,
  /\b(?:second|2nd|doosra|dusra|dusre)\b|दूसरा|दूसरे|दूसरी/,
  /\b(?:third|3rd|teesra|tisra)\b|तीसरा|तीसरे|तीसरी/,
  /\b(?:fourth|4th|chautha)\b|चौथा|चौथे|चौथी/,
  /\b(?:fifth|5th|paanchva)\b|पांचवा|पाँचवा/,
];
const COUNT = [/^(?:number )?(?:1|one|ek|एक)$/, /^(?:number )?(?:2|two|to|too|do|दो)$/, /^(?:number )?(?:3|three|teen|तीन)$/, /^(?:number )?(?:4|four|for|char|चार)$/, /^(?:number )?(?:5|five|paanch|पांच|पाँच)$/];

/** The answer to "which one?": "the second one", "two", or a name. */
export function choose<T extends { name: string }>(text: string, people: T[]): T | null {
  const t = tidy(text);
  for (const list of [ORDER, COUNT]) {
    const i = list.findIndex((p) => p.test(t));
    if (i >= 0) return people[i] ?? null;
  }
  const said = parse(text);
  const { people: found } = findNames(said.kind === 'call' || said.kind === 'share' ? said.who : t, people);
  return found.length === 1 ? found[0] : null;
}
