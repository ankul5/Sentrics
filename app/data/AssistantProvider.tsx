// Sentrics the assistant: listens, does what was asked, and answers. It lives above
// the screens so a double-press on the helmet works with the phone locked, and the
// Sentrics tab still shows what happened.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, PermissionsAndroid } from 'react-native';
import { useGuide } from '@/data/GuideProvider';
import { useProfile } from '@/data/ProfileProvider';
import { useDevice } from '@/device/DeviceProvider';
import { useAuth } from '@/hooks/useAuth';
import { buildMessage, CAN_AUTO_SMS, placeCall, sendToAll } from '@/lib/alerts';
import { askCloud, openNavigation, resolvePerson, type Before } from '@/lib/assistant';
import { choose, parse, yesOrNo, type Intent } from '@/lib/commands';
import { CAN_HANDS_FREE, hear, stopHearing } from '@/lib/hear';
import { CAN_LISTEN, listenOnce } from '@/lib/listen';
import { currentFix } from '@/lib/location';
import { Native } from '@/lib/native';
import type { PhoneEntry } from '@/lib/phonebook';
import { SAY, type Lang } from '@/lib/replies';
import { hush, prepareVoice, speak } from '@/lib/speak';
import { useSafety } from '@/safety/SafetyProvider';

type Act = 'call' | 'share';
export type Line = {
  id: number;
  from: 'rider' | 'sentrics';
  text: string;
  /** People to pick from, and what to do with the one picked. */
  choices?: PhoneEntry[];
  act?: Act;
  /** Small print: which mic heard it, who answered, or what still needs setting up. */
  detail?: string;
};
/** What Sentrics asked and is waiting to hear back about. */
type Question = { act: Act; people: PhoneEntry[]; confirm: boolean } | { act: 'sos' };
export type AssistantStatus = 'ready' | 'listening' | 'thinking';

type AssistantValue = {
  lines: Line[];
  partial: string;
  status: AssistantStatus;
  muted: boolean;
  lang: Lang;
  toggleMute: () => void;
  toggleLang: () => void;
  clear: () => void;
  /** Typed, or tapped as a suggestion. */
  send: (text: string) => void;
  /** The mic button on the Sentrics screen. */
  listen: () => void;
  /** Double-press on the helmet: through the earbuds, phone locked or not. */
  handsFree: () => void;
  stop: () => void;
  /** Leaving the screen: turns off the screen's mic, but not a hands-free conversation. */
  leave: () => void;
  pick: (p: PhoneEntry, act: Act) => void;
};

const AssistantContext = createContext<AssistantValue | null>(null);
const MUTE_KEY = 'sentrics.voiceMuted';
const LANG_KEY = 'sentrics.voiceLanguage';
const KEEP_LINES = 60;
/** Questions Sentrics may ask back in one hands-free conversation. */
const MAX_TURNS = 4;
/** Sentrics has no saved home or office to go to. */
const PERSONAL = /^(?:my |mere |मेरे )?(?:home|house|ghar|office|work|घर|ऑफिस|दफ्तर)$/;

let nextId = 1;

export function AssistantProvider({ children }: { children: ReactNode }) {
  const profile = useProfile();
  const safety = useSafety();
  const device = useDevice();
  const guide = useGuide();

  const [lines, setLines] = useState<Line[]>([]);
  const [partial, setPartial] = useState('');
  const [status, setStatusState] = useState<AssistantStatus>('ready');
  const [muted, setMuted] = useState(false);
  const [lang, setLang] = useState<Lang>('en');

  const live = useRef({ profile, safety, device, guide, muted, lang });
  live.current = { profile, safety, device, guide, muted, lang };
  const statusRef = useRef<AssistantStatus>('ready');
  const setStatus = useCallback((s: AssistantStatus) => {
    statusRef.current = s;
    // Directions wait until the conversation is over.
    live.current.guide.hold(s !== 'ready');
    setStatusState(s);
  }, []);
  /** Goes up whenever something new starts or everything stops, so older work knows to give up. */
  const turn = useRef(0);
  const question = useRef<Question | null>(null);
  /** The last questions and answers, so a follow-up makes sense. */
  const before = useRef<Before[]>([]);
  const stopMic = useRef<(() => void) | null>(null);
  /** This conversation came from the helmet. */
  const free = useRef(false);

  useEffect(() => {
    prepareVoice();
    AsyncStorage.multiGet([MUTE_KEY, LANG_KEY])
      .then((saved) => {
        if (saved[0][1] === '1') setMuted(true);
        if (saved[1][1] === 'hi') setLang('hi');
      })
      .catch(() => undefined);
  }, []);

  const add = useCallback((line: Omit<Line, 'id'>) => {
    setLines((l) => [...l.slice(1 - KEEP_LINES), { ...line, id: nextId++ }]);
  }, []);

  const say = useCallback(
    async (text: string, more?: Pick<Line, 'choices' | 'act' | 'detail'>) => {
      add({ from: 'sentrics', text, ...more });
      hush();
      // In a pocket the voice is the only answer the rider gets, muted or not.
      const pocket = free.current && AppState.currentState !== 'active';
      if (!live.current.muted || pocket) await speak(text, /[\u0900-\u097F]/.test(text) ? 'hi' : live.current.lang);
    },
    [add],
  );

  /** Turns the mic off and drops whatever was going on. */
  const stop = useCallback(() => {
    turn.current++;
    question.current = null;
    stopMic.current?.();
    stopMic.current = null;
    stopHearing();
    hush();
    if (free.current) {
      free.current = false;
      live.current.device.command('LISTEN:0');
      Native?.releaseEar?.();
    }
    setPartial('');
    setStatus('ready');
  }, [setStatus]);

  const doCall = useCallback(
    async (p: PhoneEntry) => {
      const mine = turn.current;
      const t = SAY[live.current.lang];
      if (CAN_AUTO_SMS && AppState.currentState !== 'active') {
        const ok = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.CALL_PHONE);
        if (!ok) return say(t.callBlocked);
      }
      // Saying the name first leaves time to press cancel if it is the wrong person.
      await Promise.all([say(t.calling(p.name)), new Promise((r) => setTimeout(r, 1_200))]);
      if (mine !== turn.current) return;
      Native?.releaseEar?.();
      placeCall(p.phone);
    },
    [say],
  );

  const doShare = useCallback(
    async (p: PhoneEntry) => {
      const mine = turn.current;
      const { profile: me, safety: now, lang: l } = live.current;
      const t = SAY[l];
      const [fix] = await Promise.all([currentFix(now.fix), say(t.sending(p.name))]);
      if (mine !== turn.current) return;
      // The text can take a while with a weak signal. Let music play meanwhile.
      Native?.releaseEar?.();
      const msg = buildMessage('sos', me.rider, me.bike, fix).replace(
        /^.*\n/,
        `${me.rider.name || 'Your rider'} shared their location with you.\n`,
      );
      let answer = t.notSent(p.name);
      await sendToAll([p.phone], msg, (_n, d) => {
        answer = d === 'sent' ? t.sent(p.name) : d === 'opened' ? t.ready(p.name) : t.notSent(p.name);
      });
      await say(answer);
    },
    [say],
  );

  const act = useCallback((a: Act, p: PhoneEntry) => (a === 'call' ? doCall(p) : doShare(p)), [doCall, doShare]);

  /** Finds the person, asking back when it isn't certain who was meant. */
  const forPerson = useCallback(
    async (a: Act, who: string, certain = true) => {
      const mine = turn.current;
      const t = SAY[live.current.lang];
      if (!who) {
        question.current = { act: a, people: [], confirm: false };
        return say(a === 'call' ? t.whoCall : t.whoShare);
      }
      const { people, sure } = await resolvePerson(who, live.current.profile.contacts);
      if (mine !== turn.current) return;
      if (!people.length) return say(t.notFound(who));
      if (people.length === 1 && sure && certain) return act(a, people[0]);
      question.current = { act: a, people, confirm: people.length === 1 };
      return say(people.length === 1 ? t.mean(people[0].name) : t.which(people.map((p) => p.name)), {
        choices: people,
        act: a,
      });
    },
    [say, act],
  );

  const goTo = useCallback(
    async (place: string, spoken: boolean) => {
      const mine = turn.current;
      const { lang: l, guide: g } = live.current;
      const t = SAY[l];
      if (PERSONAL.test(place)) return say(t.noHome);
      if (!spoken && openNavigation(place)) {
        // Two voices giving directions would be worse than none.
        g.stop();
        return say(t.maps(place));
      }
      const [found] = await Promise.all([g.plan(place, l), say(t.finding(place))]);
      if (mine !== turn.current) return;
      if (!found.ok) {
        const why = {
          'no-gps': t.noGps,
          'not-found': t.noPlace(place),
          offline: t.noNet,
          limit: t.limit,
          setup: t.noMaps,
          'signed-out': t.mapsFailed,
          failed: t.mapsFailed,
        };
        return say(why[found.why], { detail: found.detail || undefined });
      }
      const { place: to, route } = found.plan;
      // Saying where first leaves time to press cancel if it is the wrong place.
      await say(t.going(to.name, to.area, to.near, route.metres, route.seconds));
      if (mine === turn.current) g.begin(found.plan);
    },
    [say],
  );

  /** Does what was asked. Afterwards `question.current` is set if an answer is needed. */
  const handle = useCallback(
    async (text: string) => {
      const mine = turn.current;
      const t = SAY[live.current.lang];
      const asked = question.current;
      question.current = null;
      const intent = parse(text);

      if (asked?.act === 'sos') {
        const yes = yesOrNo(text);
        if (yes) {
          live.current.safety.triggerSos();
          return say(t.sos);
        }
        if (yes === false) return say(t.leftIt);
      } else if (asked && intent.kind !== 'sos') {
        if (yesOrNo(text) === false) return say(t.leftIt);
        if (!asked.people.length) {
          if (intent.kind === 'ask') {
            const named = parse(`call ${text}`);
            return forPerson(asked.act, named.kind === 'call' ? named.who : text);
          }
        } else {
          const one = asked.confirm && yesOrNo(text) ? asked.people[0] : choose(text, asked.people);
          if (one) return act(asked.act, one);
          if (intent.kind === 'ask') {
            question.current = asked;
            return say(t.noText);
          }
        }
      }

      return run(intent, text);

      async function run(wanted: Intent, said: string): Promise<void> {
        const { safety: now, device: helmet, profile: me, guide: g } = live.current;
        switch (wanted.kind) {
          case 'call':
          case 'share':
            return forPerson(wanted.kind, wanted.who);
          case 'navigate':
            return goTo(wanted.place, wanted.spoken);
          case 'stopGuide':
            if (!g.view) return say(t.noGuide);
            g.stop();
            return say(t.guideStopped);
          case 'progress':
            if (g.view) return say(t.progress(g.view.place, g.view.left, g.view.secondsLeft, g.view.next));
            return run({ kind: 'ask', text: said }, said);
          case 'speed':
            return say(now.tracking ? t.speed(Math.round(now.speedKmh), me.settings.speedLimit) : t.noSpeed);
          case 'helmet':
            return say(helmet.telemetry ? t.helmet(helmet.telemetry.battery, helmet.telemetry.tempC) : t.noHelmet);
          case 'sos':
            now.triggerSos();
            return say(t.sos);
          case 'cancel':
            if (now.alert?.phase === 'countdown') {
              now.cancelAlert();
              return say(t.cancelled);
            }
            if (g.view) {
              g.stop();
              return say(t.guideStopped);
            }
            now.dismissWarning();
            return say(t.nothing);
          case 'ask': {
            const res = await askCloud(
              said,
              live.current.lang,
              { riding: now.ride.active, speedKmh: now.tracking ? Math.round(now.speedKmh) : null, guidingTo: g.view?.place ?? null },
              before.current,
            );
            if (mine !== turn.current) return;
            if (!res.ok) return say(res.why === 'limit' ? t.limit : t.cant, { detail: res.detail || undefined });
            const answer = res.data;
            if (answer.command === undefined) {
              before.current = [
                ...before.current.slice(-2),
                { role: 'user', content: said },
                { role: 'assistant', content: answer.reply },
              ];
              return say(answer.reply, { detail: `AI · ${answer.by}` });
            }
            switch (answer.command) {
              // An AI heard this, not a rule, so ask before anyone is called or texted.
              case 'call':
              case 'share':
                return forPerson(answer.command, answer.value, false);
              case 'navigate':
                return answer.value ? goTo(answer.value.toLowerCase(), false) : say(t.cant);
              case 'sos':
                question.current = { act: 'sos' };
                return say(t.askSos);
              case 'speed':
              case 'helmet':
                return run({ kind: answer.command }, said);
              case 'stop':
                return run({ kind: 'stopGuide' }, said);
            }
            return say(t.cant);
          }
        }
      }
    },
    [say, act, forPerson, goTo],
  );

  const send = useCallback(
    (raw: string) => {
      const text = raw.trim();
      if (!text) return;
      const asked = question.current;
      stop();
      question.current = asked;
      const mine = turn.current;
      add({ from: 'rider', text });
      setStatus('thinking');
      void handle(text)
        .catch(() => undefined)
        .finally(() => {
          if (mine === turn.current) setStatus('ready');
        });
    },
    [add, handle, stop, setStatus],
  );

  const names = () => live.current.profile.contacts.map((c) => c.name);

  const listen = useCallback(() => {
    if (!CAN_LISTEN) return;
    const asked = question.current;
    stop();
    question.current = asked;
    const mine = turn.current;
    setStatus('listening');
    live.current.device.command('LISTEN:1');
    let heard = '';
    stopMic.current = listenOnce(live.current.lang, names(), {
      onPartial: setPartial,
      onFinal: (t) => {
        heard = t;
      },
      onEnd: () => {
        live.current.device.command('LISTEN:0');
        if (mine !== turn.current) return;
        stopMic.current = null;
        setPartial('');
        setStatus('ready');
        send(heard);
      },
      onError: (m) => add({ from: 'sentrics', text: m }),
    });
  }, [add, send, stop, setStatus]);

  const handsFree = useCallback(() => {
    if (!CAN_HANDS_FREE) return;
    const phase = live.current.safety.alert?.phase;
    if (phase === 'countdown' || phase === 'sending') return;
    stop();
    const mine = turn.current;
    const current = () => mine === turn.current;
    free.current = true;

    const talk = async () => {
      for (let i = 0; i < MAX_TURNS; i++) {
        const { lang: l, device: helmet } = live.current;
        const t = SAY[l];
        setStatus('listening');
        helmet.command('LISTEN:1');
        const h = await hear(l, names(), () => {
          if (!current()) return;
          helmet.command('LISTEN:0');
          setStatus('thinking');
        });
        if (!current()) return;
        helmet.command('LISTEN:0');
        setStatus('thinking');
        if (h.status !== 'ok') {
          const why: Partial<Record<typeof h.status, string>> = {
            'no-speech': t.noSpeech,
            'no-text': t.noText,
            permission: t.micOff,
            silenced: t.micLocked,
            'in-call': t.onCall,
          };
          if (h.detail) add({ from: 'rider', text: '…', detail: h.detail });
          await say(why[h.status] ?? t.micFailed);
          return;
        }
        add({ from: 'rider', text: h.text, detail: h.detail });
        await handle(h.text);
        // Sentrics asked something back: listen for the answer.
        if (!current() || !question.current) return;
      }
    };
    void talk()
      .catch(() => undefined)
      .finally(() => {
        // Lets music play again.
        if (current()) stop();
      });
  }, [add, handle, say, stop, setStatus]);

  // The helmet: a double-press starts with a single press, which stops what was going on.
  useEffect(
    () =>
      device.subscribe((e) => {
        if (e.type === 'cancel') stop();
        else if (e.type === 'assistant') handsFree();
      }),
    [device, stop, handsFree],
  );

  // An alarm needs the speaker and maybe the phone line. Let go of the mic.
  const counting = safety.alert?.phase === 'countdown';
  useEffect(() => {
    if (counting && statusRef.current === 'listening') stop();
  }, [counting, stop]);

  const toggleMute = useCallback(() => {
    const on = !live.current.muted;
    if (on) hush();
    setMuted(on);
    AsyncStorage.setItem(MUTE_KEY, on ? '1' : '0').catch(() => undefined);
  }, []);

  const toggleLang = useCallback(() => {
    const next: Lang = live.current.lang === 'en' ? 'hi' : 'en';
    stop();
    setLang(next);
    AsyncStorage.setItem(LANG_KEY, next).catch(() => undefined);
  }, [stop]);

  const clear = useCallback(() => {
    stop();
    before.current = [];
    setLines([]);
  }, [stop]);

  // The conversation belongs to whoever is signed in.
  const uid = useAuth().session?.user.id;
  useEffect(() => clear, [uid, clear]);

  const leave = useCallback(() => {
    if (!free.current && stopMic.current) stop();
  }, [stop]);

  const pick = useCallback(
    (p: PhoneEntry, a: Act) => {
      stop();
      void act(a, p);
    },
    [act, stop],
  );

  const value = useMemo<AssistantValue>(
    () => ({ lines, partial, status, muted, lang, toggleMute, toggleLang, clear, send, listen, handsFree, stop, leave, pick }),
    [lines, partial, status, muted, lang, toggleMute, toggleLang, clear, send, listen, handsFree, stop, leave, pick],
  );
  return <AssistantContext.Provider value={value}>{children}</AssistantContext.Provider>;
}

export function useAssistant() {
  const ctx = useContext(AssistantContext);
  if (!ctx) throw new Error('useAssistant must be used inside AssistantProvider');
  return ctx;
}
