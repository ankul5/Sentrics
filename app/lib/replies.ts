// Everything Sentrics says, in English and Hindi. Short, because it is heard while riding.
import { rounded, type Cue } from './guide';

export type Lang = 'en' | 'hi';

/** For speech recognition. */
export const LISTEN_IN: Record<Lang, string> = { en: 'en-IN', hi: 'hi-IN' };

const list = (names: string[], or: string) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ${or} ${names[names.length - 1]}`;

const distance = (m: number) => {
  const { value, unit } = rounded(m);
  return unit === 'm' ? `${value} metres` : `${value} kilometre${value === 1 ? '' : 's'}`;
};
const time = (s: number) => {
  const min = Math.max(1, Math.round(s / 60));
  const h = Math.floor(min / 60);
  const minutes = `${min % 60} minute${min % 60 === 1 ? '' : 's'}`;
  if (!h) return minutes;
  return `${h} hour${h === 1 ? '' : 's'}${min % 60 ? ` ${minutes}` : ''}`;
};
/** "Turn left" inside a sentence. */
const small = (t: string) => (/^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);

const distanceHi = (m: number) => {
  const { value, unit } = rounded(m);
  return `${value} ${unit === 'm' ? 'मीटर' : 'किलोमीटर'}`;
};
const timeHi = (s: number) => {
  const min = Math.max(1, Math.round(s / 60));
  const h = Math.floor(min / 60);
  return h ? `${h} घंटे${min % 60 ? ` ${min % 60} मिनट` : ''}` : `${min} मिनट`;
};

const en = {
  calling: (n: string) => `Calling ${n}.`,
  callBlocked: 'I can’t make calls yet. Open Sentrics and allow Phone in Safety settings.',
  whoCall: 'Who should I call?',
  whoShare: 'Who should I send your location to?',
  notFound: (n: string) => `I couldn’t find ${n} in your contacts.`,
  which: (n: string[]) => `I found ${list(n, 'and')}. Which one?`,
  mean: (n: string) => `Did you mean ${n}?`,
  leftIt: 'OK, I’ve left it.',
  sending: (n: string) => `Sending your location to ${n}.`,
  sent: (n: string) => `Sent your location to ${n}.`,
  ready: (n: string) => `Your location is ready to send to ${n}.`,
  notSent: (n: string) => `The text to ${n} didn’t go through.`,
  maps: (p: string) => `Opening directions to ${p}.`,
  finding: (p: string) => `Finding the way to ${p}.`,
  going: (name: string, area: string, near: boolean, m: number, s: number) =>
    `${near ? 'The nearest is ' : 'Going to '}${name}${area ? `, ${area}` : ''}. ${distance(m)}, about ${time(s)}.`,
  noPlace: (p: string) => `I couldn’t find a way to ${p}.`,
  noGps: 'I can’t find your position yet. Try again in the open.',
  noNet: 'I couldn’t get the route. The internet isn’t answering.',
  mapsFailed: 'The maps service isn’t working right now. Please try again.',
  noMaps: 'Spoken directions aren’t set up yet. Stop safely and open Sentrics for Google Maps.',
  limit: 'That’s all for today. The daily limit is reached.',
  noHome: 'I don’t know where that is. Say the name of the area.',
  guideStopped: 'Directions stopped.',
  noGuide: 'I’m not giving directions right now.',
  progress: (p: string, m: number, s: number, next: { text: string; metres: number } | null) =>
    `${distance(m)} to ${p}, about ${time(s)}.${next ? ` In ${distance(next.metres)}, ${small(next.text)}.` : ''}`,
  newRoute: 'New route.',
  noNewRoute: 'You’re off the route, and I can’t get a new one. I’ll keep trying.',
  cue: (c: Cue, place: string): string => {
    switch (c.kind) {
      case 'start':
        return `${c.text}.`;
      case 'soon':
        return `In ${distance(c.metres)}, ${small(c.text)}.`;
      case 'now':
        return c.then ? `${c.text}, then ${small(c.then)}.` : `${c.text}.`;
      case 'ahead':
        return `Continue for ${distance(c.metres)}.`;
      case 'arriving':
        return `${place} is ${distance(c.metres)} ahead.`;
      case 'arrived':
        return `You’ve arrived at ${place}.`;
    }
  },
  askSos: 'Should I start an SOS? Say yes, or hold the SOS button.',
  speed: (v: number, limit: number) => `You’re doing ${v} kilometres per hour. Your limit is ${limit}.`,
  noSpeed: 'Link your helmet or start a ride, and I will track your speed.',
  helmet: (b: number, t: number | null) =>
    t == null ? `Helmet battery is ${b} percent.` : `Helmet battery is ${b} percent and the unit is at ${Math.round(t)} degrees.`,
  noHelmet: 'Your helmet is not linked right now.',
  sos: 'Starting SOS. Press cancel on the helmet to stop it.',
  cancelled: 'Cancelled. Nobody was messaged.',
  nothing: 'Nothing to cancel.',
  cant: 'I can call someone, share your location, open directions, or tell you your speed. I couldn’t answer that right now.',
  noSpeech: 'I didn’t hear anything.',
  noText: 'I couldn’t make that out. Please try again.',
  micOff: 'I can’t use the microphone. Allow it for Sentrics in Settings.',
  micLocked: 'Android is blocking the microphone. Open Sentrics once, then lock the phone again.',
  onCall: 'You’re already on a call.',
  micFailed: 'The microphone didn’t start. Please try again.',
};

const hi: typeof en = {
  calling: (n) => `${n} को कॉल कर रहा हूँ।`,
  callBlocked: 'अभी कॉल नहीं कर सकता। Sentrics खोलकर सेटिंग्स में फ़ोन की अनुमति दें।',
  whoCall: 'किसे कॉल करूँ?',
  whoShare: 'आपकी लोकेशन किसे भेजूँ?',
  notFound: (n) => `${n} आपके कॉन्टैक्ट्स में नहीं मिला।`,
  which: (n) => `${list(n, 'और')} मिले। किसे चुनूँ?`,
  mean: (n) => `क्या आपका मतलब ${n} है?`,
  leftIt: 'ठीक है, रहने देता हूँ।',
  sending: (n) => `${n} को आपकी लोकेशन भेज रहा हूँ।`,
  sent: (n) => `${n} को आपकी लोकेशन भेज दी।`,
  ready: (n) => `${n} के लिए आपकी लोकेशन तैयार है।`,
  notSent: (n) => `${n} को मैसेज नहीं जा सका।`,
  maps: (p) => `${p} का रास्ता खोल रहा हूँ।`,
  finding: (p) => `${p} का रास्ता ढूँढ रहा हूँ।`,
  going: (name, area, near, m, s) =>
    `${near ? 'सबसे पास ' : ''}${name}${area ? `, ${area}` : ''}। ${distanceHi(m)}, करीब ${timeHi(s)}।`,
  noPlace: (p) => `${p} का रास्ता नहीं मिला।`,
  noGps: 'आपकी लोकेशन अभी नहीं मिल रही। खुली जगह में फिर कोशिश करें।',
  noNet: 'रास्ता नहीं मिल सका। इंटरनेट जवाब नहीं दे रहा।',
  mapsFailed: 'मैप सेवा अभी काम नहीं कर रही। फिर से कोशिश करें।',
  noMaps: 'बोलकर रास्ता बताना अभी चालू नहीं है। सुरक्षित जगह रुककर Sentrics खोलें।',
  limit: 'आज की सीमा पूरी हो गई है।',
  noHome: 'मुझे वह जगह नहीं पता। इलाके का नाम बोलिए।',
  guideStopped: 'रास्ता बताना बंद कर दिया।',
  noGuide: 'अभी कोई रास्ता नहीं बता रहा हूँ।',
  progress: (p, m, s, next) =>
    `${p} ${distanceHi(m)} दूर है, करीब ${timeHi(s)}।${next ? ` ${distanceHi(next.metres)} बाद, ${next.text}।` : ''}`,
  newRoute: 'नया रास्ता।',
  noNewRoute: 'आप रास्ते से हट गए हैं और नया रास्ता नहीं मिल रहा। मैं कोशिश करता रहूँगा।',
  cue: (c, place) => {
    switch (c.kind) {
      case 'start':
        return `${c.text}।`;
      case 'soon':
        return `${distanceHi(c.metres)} बाद, ${c.text}।`;
      case 'now':
        return c.then ? `${c.text}, फिर ${c.then}।` : `${c.text}।`;
      case 'ahead':
        return `${distanceHi(c.metres)} सीधे चलते रहें।`;
      case 'arriving':
        return `${place} ${distanceHi(c.metres)} आगे है।`;
      case 'arrived':
        return `आप ${place} पहुँच गए हैं।`;
    }
  },
  askSos: 'क्या SOS शुरू करूँ? हाँ बोलिए, या SOS बटन दबाकर रखें।',
  speed: (v, limit) => `आपकी स्पीड ${v} किलोमीटर प्रति घंटा है। आपकी सीमा ${limit} है।`,
  noSpeed: 'हेलमेट जोड़ें या राइड शुरू करें, तब मैं स्पीड बता सकूँगा।',
  helmet: (b, t) =>
    t == null ? `हेलमेट की बैटरी ${b} प्रतिशत है।` : `हेलमेट की बैटरी ${b} प्रतिशत है और तापमान ${Math.round(t)} डिग्री है।`,
  noHelmet: 'हेलमेट अभी जुड़ा नहीं है।',
  sos: 'SOS शुरू हो रहा है। रोकने के लिए हेलमेट का कैंसल बटन दबाएँ।',
  cancelled: 'रद्द कर दिया। किसी को मैसेज नहीं गया।',
  nothing: 'रद्द करने के लिए कुछ नहीं है।',
  cant: 'मैं कॉल कर सकता हूँ, लोकेशन भेज सकता हूँ, रास्ता खोल सकता हूँ और स्पीड बता सकता हूँ। इस सवाल का जवाब अभी नहीं दे सका।',
  noSpeech: 'मुझे कुछ सुनाई नहीं दिया।',
  noText: 'समझ नहीं आया। फिर से बोलिए।',
  micOff: 'माइक की अनुमति नहीं है। सेटिंग्स में Sentrics को माइक की अनुमति दें।',
  micLocked: 'Android माइक रोक रहा है। एक बार Sentrics खोलें, फिर फ़ोन लॉक करें।',
  onCall: 'आप पहले से कॉल पर हैं।',
  micFailed: 'माइक शुरू नहीं हुआ। फिर से कोशिश करें।',
};

export const SAY: Record<Lang, typeof en> = { en, hi };
