import { Feather } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Speech from 'expo-speech';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Mark } from '@/components/Brand';
import { Illustration } from '@/components/EmptyState';
import { Header } from '@/components/Screen';
import { StatusDot } from '@/components/HelmetStatus';
import { Txt } from '@/components/Txt';
import { useProfile } from '@/data/ProfileProvider';
import { useDevice } from '@/device/DeviceProvider';
import { buildMessage, placeCall, sendToAll } from '@/lib/alerts';
import { askCloud, openNavigation, parse, resolvePerson } from '@/lib/assistant';
import { CAN_LISTEN, listenOnce } from '@/lib/listen';
import { currentFix } from '@/lib/location';
import type { PhoneEntry } from '@/lib/phonebook';
import { useSafety } from '@/safety/SafetyProvider';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, font, icon, layoutFor, motion, radius, size, space, touch } from '@/theme/tokens';

type Line = { id: number; from: 'rider' | 'sentrics'; text: string; choices?: PhoneEntry[] };

let nextId = 1;
const MUTE_KEY = 'sentrics.voiceMuted';

export default function SentricsScreen() {
  const params = useLocalSearchParams<{ listen?: string }>();
  const router = useRouter();
  const profile = useProfile();
  const safety = useSafety();
  const device = useDevice();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { gutter, max } = layoutFor(width);
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState('');
  const [partial, setPartial] = useState('');
  const [listening, setListening] = useState(false);
  const [thinking, setThinking] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [keyboardMicHint, setKeyboardMicHint] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  // Muted: replies are text only. Kept between app starts.
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const applyMute = useCallback((on: boolean) => {
    mutedRef.current = on;
    setMuted(on);
    if (on) void Speech.stop();
  }, []);
  useEffect(() => {
    AsyncStorage.getItem(MUTE_KEY)
      .then((v) => v === '1' && applyMute(true))
      .catch(() => undefined);
  }, [applyMute]);
  const toggleMute = () => {
    const on = !mutedRef.current;
    applyMute(on);
    AsyncStorage.setItem(MUTE_KEY, on ? '1' : '0').catch(() => undefined);
  };

  const say = useCallback((text: string, choices?: PhoneEntry[]) => {
    setLines((l) => [...l, { id: nextId++, from: 'sentrics', text, choices }]);
    Speech.stop();
    if (!mutedRef.current) Speech.speak(text, { language: 'en-IN', rate: 1.0 });
  }, []);

  const call = useCallback(
    (p: PhoneEntry) => {
      say(`Calling ${p.name}.`);
      setTimeout(() => placeCall(p.phone), 1200);
    },
    [say],
  );

  const handle = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text) return;
      setLines((l) => [...l, { id: nextId++, from: 'rider', text }]);
      setThinking(true);
      try {
        const intent = parse(text);
        switch (intent.kind) {
          case 'call': {
            const found = await resolvePerson(intent.who, profile.contacts);
            if (found.length === 0) say(`I couldn't find ${intent.who} in your contacts.`);
            else if (found.length === 1) call(found[0]);
            else say(`I found ${found.length} people called ${intent.who}. Which one?`, found);
            break;
          }
          case 'share': {
            const found = await resolvePerson(intent.who, profile.contacts);
            if (!found.length) {
              say(`I couldn't find ${intent.who} in your contacts.`);
              break;
            }
            const p = found[0];
            const msg = buildMessage('sos', profile.rider, profile.bike, await currentFix(safety.fix)).replace(
              /^.*\n/,
              `${profile.rider.name || 'Your rider'} shared their location with you.\n`,
            );
            await sendToAll([p.phone], msg, (_n, d) =>
              say(
                d === 'sent'
                  ? `Sent your location to ${p.name}.`
                  : d === 'opened'
                    ? `Your location is ready to send to ${p.name}.`
                    : `The text to ${p.name} didn't go through.`,
              ),
            );
            break;
          }
          case 'navigate':
            say(`Opening directions to ${intent.place}.`);
            openNavigation(intent.place);
            break;
          case 'speed':
            say(
              safety.ride.active
                ? `You're doing ${Math.round(safety.speedKmh)} kilometres per hour. Your limit is ${profile.settings.speedLimit}.`
                : 'Start a ride and I will track your speed.',
            );
            break;
          case 'helmet':
            say(
              device.telemetry
                ? `Helmet battery is ${device.telemetry.battery} percent and the unit is at ${Math.round(device.telemetry.tempC)} degrees.`
                : 'Your helmet is not linked right now.',
            );
            break;
          case 'sos':
            say('Starting SOS. Say cancel or press the helmet cancel button to stop it.');
            safety.triggerSos();
            break;
          case 'cancel':
            if (safety.alert?.phase === 'countdown') {
              safety.cancelAlert();
              say('Cancelled. Nobody was messaged.');
            } else {
              safety.dismissWarning();
              say('Nothing to cancel.');
            }
            break;
          case 'ask': {
            const reply = await askCloud(intent.text, {
              speedKmh: Math.round(safety.speedKmh),
              riding: safety.ride.active,
              helmetBattery: device.telemetry?.battery ?? null,
            });
            say(
              reply ??
                'I can call someone, share your location, start navigation, or tell you your speed. Other questions need the internet.',
            );
          }
        }
      } finally {
        setThinking(false);
      }
    },
    [profile, safety, device.telemetry, say, call],
  );

  const startListening = useCallback(() => {
    if (!CAN_LISTEN || stopRef.current) return;
    Speech.stop();
    setListening(true);
    device.command('LISTEN:1');
    stopRef.current = listenOnce({
      onPartial: setPartial,
      onFinal: (t) => {
        setPartial('');
        void handle(t);
      },
      onEnd: () => {
        stopRef.current = null;
        setListening(false);
        setPartial('');
        device.command('LISTEN:0');
      },
      onError: (m) => say(m),
    });
  }, [handle, say, device]);

  const onMic = () => {
    if (listening) stopRef.current?.();
    else if (CAN_LISTEN) startListening();
    else {
      // No voice module in this build: the keyboard's own mic still works.
      setKeyboardMicHint(true);
      input.current?.focus();
    }
  };

  // Double-press on the helmet's cancel button opens this screen listening.
  useEffect(() => {
    if (params.listen !== '1') return;
    startListening();
    // Clear it, or the next double-press would look like no change.
    router.setParams({ listen: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.listen]);

  // Leaving this tab turns the mic off.
  useFocusEffect(useCallback(() => () => stopRef.current?.(), []));

  const first = profile.contacts[0]?.name;
  const suggestions: { text: string; icon: keyof typeof Feather.glyphMap }[] = [
    { text: first ? `Call ${first}` : 'Call Ankul', icon: 'phone' },
    { text: 'What’s my speed?', icon: 'activity' },
    { text: first ? `Share my location with ${first}` : 'Share my location with Mom', icon: 'map-pin' },
    { text: 'Navigate to the nearest petrol pump', icon: 'navigation' },
  ];

  const status = listening ? 'Listening' : thinking ? 'Thinking' : 'Ready';
  const col = { width: '100%' as const, maxWidth: max, alignSelf: 'center' as const };

  return (
    <View style={[s.screen, { paddingTop: insets.top }]}>
      <Header
        gutter={gutter}
        titleSlot={
          <View>
            <Txt variant="title">Sentrics</Txt>
            <View style={s.status}>
              <StatusDot state={listening ? 'busy' : 'on'} />
              <Txt variant="caption" accessibilityLiveRegion="polite">
                {status}
              </Txt>
            </View>
          </View>
        }
        right={
          <View style={{ flexDirection: 'row' }}>
            {lines.length ? (
              <Pressable
                onPress={() => {
                  void Speech.stop();
                  setLines([]);
                }}
                accessibilityRole="button"
                accessibilityLabel="Clear conversation"
                style={({ pressed }) => [s.iconBtn, pressed && { backgroundColor: color.pressed }]}
              >
                <Feather name="rotate-ccw" size={icon.md} color={color.text2} />
              </Pressable>
            ) : null}
            <Pressable
              onPress={toggleMute}
              accessibilityRole="switch"
              accessibilityLabel="Spoken replies"
              accessibilityState={{ checked: !muted }}
              style={({ pressed }) => [s.iconBtn, pressed && { backgroundColor: color.pressed }]}
            >
              <Feather name={muted ? 'volume-x' : 'volume-2'} size={icon.md} color={muted ? color.text3 : color.volt} />
            </Pressable>
          </View>
        }
      />

      <ScrollView
        ref={scroll}
        contentContainerStyle={[s.log, { paddingHorizontal: gutter }]}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[col, { gap: space.lg, flexGrow: 1 }]}>
          {lines.length === 0 ? (
            <Animated.View entering={FadeIn.duration(motion.slow)} style={s.empty}>
              <Illustration art="voice" size={112} />
              <View style={{ alignItems: 'center', gap: space.xs }}>
                <Txt variant="h1" style={{ textAlign: 'center' }}>
                  How can I help?
                </Txt>
                <Txt variant="small" style={{ textAlign: 'center', maxWidth: 300 }}>
                  {CAN_LISTEN
                    ? 'Tap the mic, or double-press your helmet’s cancel button and speak.'
                    : 'Tap the mic to speak with your keyboard, or type below.'}
                </Txt>
              </View>
              <View style={{ gap: space.sm, alignSelf: 'stretch' }}>
                {suggestions.map((q, i) => (
                  <Animated.View key={q.text} entering={FadeInDown.duration(motion.slow).delay(120 + i * motion.stagger)}>
                    <Pressable
                      onPress={() => void handle(q.text)}
                      accessibilityRole="button"
                      style={({ pressed }) => [s.suggestion, pressed && { backgroundColor: color.pressed }]}
                    >
                      <Feather name={q.icon} size={icon.sm + 2} color={color.volt} />
                      <Txt variant="body" style={{ flex: 1 }}>
                        {q.text}
                      </Txt>
                      <Feather name="arrow-up-right" size={icon.sm} color={color.text3} />
                    </Pressable>
                  </Animated.View>
                ))}
              </View>
            </Animated.View>
          ) : (
            lines.map((l) =>
              l.from === 'rider' ? (
                <Animated.View key={l.id} entering={FadeInDown.duration(motion.base)} style={s.riderBubble}>
                  <Txt variant="body">{l.text}</Txt>
                </Animated.View>
              ) : (
                <Animated.View key={l.id} entering={FadeInDown.duration(motion.base)} style={s.reply}>
                  <View style={s.replyMark}>
                    <Mark size={16} cut={color.surface} />
                  </View>
                  <View style={{ flex: 1, gap: space.sm }}>
                    <Txt variant="body">{l.text}</Txt>
                    {l.choices?.map((c) => (
                      <Pressable
                        key={c.phone}
                        onPress={() => call(c)}
                        accessibilityRole="button"
                        accessibilityLabel={`Call ${c.name}`}
                        style={({ pressed }) => [s.choice, pressed && { backgroundColor: color.pressed }]}
                      >
                        <Feather name="phone" size={icon.sm} color={color.volt} />
                        <View style={{ flex: 1 }}>
                          <Txt variant="label">{c.name}</Txt>
                          <Txt variant="caption">{c.phone}</Txt>
                        </View>
                      </Pressable>
                    ))}
                  </View>
                </Animated.View>
              ),
            )
          )}
          {partial ? (
            <View style={[s.riderBubble, { opacity: 0.6 }]}>
              <Txt variant="body">{partial}</Txt>
            </View>
          ) : null}
          {thinking ? <Typing /> : null}
        </View>
      </ScrollView>

      <View style={[s.dock, { paddingHorizontal: gutter }]}>
        {keyboardMicHint && !draft ? (
          <Txt variant="caption" accessibilityLiveRegion="polite" style={[col, { paddingBottom: space.sm }]}>
            Tap the mic on your keyboard and speak, then press send.
          </Txt>
        ) : null}
        <View style={[col, s.dockRow]}>
          <TextInput
            ref={input}
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={() => {
              void handle(draft);
              setDraft('');
            }}
            placeholder="Ask Sentrics"
            placeholderTextColor={color.text3}
            selectionColor={color.volt}
            cursorColor={color.volt}
            returnKeyType="send"
            accessibilityLabel="Message Sentrics"
            maxFontSizeMultiplier={1.4}
            style={s.input}
          />
          {draft.trim() ? (
            <Pressable
              onPress={() => {
                void handle(draft);
                setDraft('');
              }}
              accessibilityRole="button"
              accessibilityLabel="Send"
              style={s.send}
            >
              <Feather name="arrow-up" size={icon.lg} color={color.onVolt} />
            </Pressable>
          ) : (
            <MicButton listening={listening} onPress={onMic} />
          )}
        </View>
      </View>
    </View>
  );
}

/** Three dots while Sentrics works something out. */
function Typing() {
  return (
    <Animated.View entering={FadeIn.duration(motion.fast)} style={s.reply} accessibilityLabel="Sentrics is thinking">
      <View style={s.replyMark}>
        <Mark size={16} cut={color.surface} />
      </View>
      <View style={s.typing}>
        {[0, 1, 2].map((i) => (
          <Dot key={i} delay={i * 140} />
        ))}
      </View>
    </Animated.View>
  );
}

function Dot({ delay }: { delay: number }) {
  const reduce = useReducedMotion();
  const v = useSharedValue(0.35);
  useEffect(() => {
    if (reduce) return;
    v.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 320 }), withTiming(0.35, { duration: 320 })), -1));
  }, [delay, reduce, v]);
  const st = useAnimatedStyle(() => ({ opacity: v.value }));
  return <Animated.View style={[s.dot, st]} />;
}

function MicButton({ listening, onPress }: { listening: boolean; onPress: () => void }) {
  const reduce = useReducedMotion();
  const ring = useSharedValue(0);
  useEffect(() => {
    ring.value = listening && !reduce ? withRepeat(withTiming(1, { duration: 1100 }), -1, false) : withTiming(0, { duration: 150 });
  }, [listening, reduce, ring]);
  const ringStyle = useAnimatedStyle(() => ({
    opacity: listening ? 0.5 * (1 - ring.value) : 0,
    transform: [{ scale: 1 + ring.value * 0.45 }],
  }));

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={listening ? 'Stop listening' : 'Talk to Sentrics'}
      style={s.micWrap}
    >
      <Animated.View style={[s.mic, s.micRing, ringStyle]} />
      <View style={[s.mic, listening && { backgroundColor: color.text }]}>
        <Feather name={listening ? 'square' : 'mic'} size={icon.lg} color={color.onVolt} />
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -2 },
  iconBtn: { width: touch.min, height: touch.min, borderRadius: touch.min / 2, alignItems: 'center', justifyContent: 'center' },
  log: { paddingTop: space.md, paddingBottom: space.xl, flexGrow: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xl, paddingVertical: space.xl },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: touch.primary,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    backgroundColor: color.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
  },
  riderBubble: {
    alignSelf: 'flex-end',
    maxWidth: '82%',
    backgroundColor: color.raised,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.lg,
    borderBottomRightRadius: radius.sm / 2,
  },
  reply: { flexDirection: 'row', gap: space.md, maxWidth: '94%' },
  replyMark: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: color.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: touch.min + 4,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    backgroundColor: color.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
  },
  typing: { flexDirection: 'row', gap: 6, alignItems: 'center', height: 30 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: color.text2 },
  dock: {
    paddingVertical: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.line,
    backgroundColor: color.bg,
  },
  dockRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  input: {
    flex: 1,
    minHeight: 52,
    borderRadius: radius.pill,
    backgroundColor: color.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.lineStrong,
    paddingHorizontal: space.xl - 4,
    color: color.text,
    fontFamily: font.body,
    fontSize: size.body,
  },
  send: { width: 52, height: 52, borderRadius: 26, backgroundColor: color.volt, alignItems: 'center', justifyContent: 'center' },
  micWrap: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  mic: { width: 52, height: 52, borderRadius: 26, backgroundColor: color.volt, alignItems: 'center', justifyContent: 'center' },
  micRing: { position: 'absolute', backgroundColor: color.volt },
});
