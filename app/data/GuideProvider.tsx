// Spoken directions. It follows the GPS and speaks each turn through the earbuds, with
// the phone locked too, and finds a new way when the rider leaves the route.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { cloud, type CloudProblem } from '@/lib/cloud';
import { createGuide, type Guide, type Progress, type Route } from '@/lib/guide';
import { currentFix } from '@/lib/location';
import { SAY, type Lang } from '@/lib/replies';
import { overMusic } from '@/lib/speak';
import { useSafety } from '@/safety/SafetyProvider';

type Place = { lat: number; lng: number; name: string; area: string; near: boolean };
export type Plan = { place: Place; route: Route; lang: Lang };
export type PlanResult = { ok: true; plan: Plan } | { ok: false; why: CloudProblem | 'no-gps'; detail: string };

export type GuideView = Pick<Progress, 'next' | 'left' | 'secondsLeft'> & {
  place: string;
  /** gps: position lost. lost: off the route, looking for a new one. */
  state: 'on' | 'gps' | 'lost';
};

type GuideValue = {
  view: GuideView | null;
  /** Finds the place and the way there. Nothing starts yet. */
  plan: (place: string, lang: Lang) => Promise<PlanResult>;
  begin: (plan: Plan) => void;
  stop: () => void;
  /** Quiet while the rider and Sentrics are talking. */
  hold: (on: boolean) => void;
};

const GuideContext = createContext<GuideValue | null>(null);

const TICK_MS = 1_000;
const GPS_GONE_MS = 15_000;
const CLOUD_WAIT_MS = 22_000;
const RETRY_MS = 30_000;
/** Time to get onto a new route before asking for the next one. */
const SETTLE_MS = 20_000;

type Active = {
  to: Place;
  lang: Lang;
  guide: Guide;
  /** Time of the last position that was used. */
  at: number;
  rerouting: boolean;
  nextTry: number;
  /** Said once that no new route could be found. */
  warned: boolean;
  /** Spoken before the next direction. */
  first: string;
};

export function GuideProvider({ children }: { children: ReactNode }) {
  const safety = useSafety();
  const uid = useAuth().session?.user.id;
  const [view, setView] = useState<GuideView | null>(null);
  const live = useRef(safety);
  live.current = safety;
  const active = useRef<Active | null>(null);
  const held = useRef(false);
  const speaking = useRef(false);
  const { setGuiding } = safety;

  const stop = useCallback(() => {
    active.current = null;
    setGuiding(false);
    setView(null);
  }, [setGuiding]);

  const plan = useCallback(async (wanted: string, lang: Lang): Promise<PlanResult> => {
    const fix = await currentFix(live.current.fix);
    if (!fix) return { ok: false, why: 'no-gps', detail: '' };
    const res = await cloud<{ place: Place | null; route: Route }>(
      { do: 'route', place: wanted, lat: fix.lat, lng: fix.lng, lang },
      CLOUD_WAIT_MS,
    );
    if (!res.ok) return res;
    const { place, route } = res.data;
    if (!place || !(route?.line?.length >= 4) || !route.steps?.length) return { ok: false, why: 'failed', detail: 'bad route' };
    return { ok: true, plan: { place, route, lang } };
  }, []);

  const begin = useCallback(
    ({ place, route, lang }: Plan) => {
      active.current = {
        to: place,
        lang,
        guide: createGuide(route),
        at: 0,
        rerouting: false,
        nextTry: 0,
        warned: false,
        first: '',
      };
      setGuiding(true);
      setView({ place: place.name, next: null, left: route.metres, secondsLeft: route.seconds, state: 'on' });
    },
    [setGuiding],
  );

  /** True once it is being said. Then `after` runs when it is finished. */
  const say = useCallback((text: string, lang: Lang, after?: () => void): boolean => {
    const phase = live.current.alert?.phase;
    if (held.current || speaking.current || phase === 'countdown' || phase === 'sending') return false;
    const talk = overMusic();
    if (!talk) return false;
    speaking.current = true;
    void talk(text, lang)
      .catch(() => undefined)
      .finally(() => {
        speaking.current = false;
        after?.();
      });
    return true;
  }, []);

  const reroute = useCallback(
    async (a: Active) => {
      const fix = live.current.fix;
      if (!fix || a.rerouting || Date.now() < a.nextTry) return;
      a.rerouting = true;
      const res = await cloud<{ route: Route }>(
        { do: 'route', to: { lat: a.to.lat, lng: a.to.lng }, lat: fix.lat, lng: fix.lng, lang: a.lang },
        CLOUD_WAIT_MS,
      );
      a.rerouting = false;
      if (active.current !== a) return;
      if (res.ok && res.data.route?.line?.length >= 4 && res.data.route.steps?.length) {
        a.guide = createGuide(res.data.route);
        a.at = 0;
        a.first = SAY[a.lang].newRoute;
        a.warned = false;
        a.nextTry = Date.now() + SETTLE_MS;
        return;
      }
      a.nextTry = Date.now() + RETRY_MS;
      if (!a.warned) a.warned = say(SAY[a.lang].noNewRoute, a.lang);
    },
    [say],
  );

  const guiding = view !== null;
  useEffect(() => {
    if (!guiding) return;
    const tick = () => {
      const a = active.current;
      if (!a) return;
      const { fix, speedKmh } = live.current;
      if (!fix || Date.now() - fix.at > GPS_GONE_MS) {
        setView((v) => (v && v.state !== 'gps' ? { ...v, state: 'gps' } : v));
        return;
      }
      const fresh = fix.at !== a.at;
      a.at = fix.at;
      const p = a.guide.move({ lat: fix.lat, lng: fix.lng, speed: speedKmh / 3.6, accuracy: fix.accuracy, fresh });
      setView({ place: a.to.name, next: p.next, left: p.left, secondsLeft: p.secondsLeft, state: p.lost ? 'lost' : 'on' });
      if (p.lost) return void reroute(a);
      const { cue } = p;
      if (!cue) return;
      const words = SAY[a.lang].cue(cue, a.to.name);
      const done = cue.kind === 'arrived' ? () => active.current === a && stop() : undefined;
      if (say(a.first ? `${a.first} ${words}` : words, a.lang, done)) {
        a.first = '';
        a.guide.said(cue);
      }
    };
    tick();
    const t = setInterval(tick, TICK_MS);
    return () => clearInterval(t);
  }, [guiding, reroute, say, stop]);

  // Directions belong to whoever is signed in.
  useEffect(() => stop, [uid, stop]);

  const hold = useCallback((on: boolean) => {
    held.current = on;
  }, []);

  const value = useMemo(() => ({ view, plan, begin, stop, hold }), [view, plan, begin, stop, hold]);
  return <GuideContext.Provider value={value}>{children}</GuideContext.Provider>;
}

export function useGuide() {
  const ctx = useContext(GuideContext);
  if (!ctx) throw new Error('useGuide must be used inside GuideProvider');
  return ctx;
}
