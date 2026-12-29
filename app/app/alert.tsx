import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { Button } from '@/components/Button';
import { Mark } from '@/components/Brand';
import { Txt } from '@/components/Txt';
import { useProfile } from '@/data/ProfileProvider';
import { CAN_AUTO_SMS, type Delivery } from '@/lib/alerts';
import { useSafety } from '@/safety/SafetyProvider';
import { color, font, icon, radius, size, space, tabular } from '@/theme/tokens';

const deliveryText: Record<Delivery, string> = {
  pending: 'Waiting',
  sent: 'Sent',
  failed: 'Not sent',
  opened: 'Ready in Messages',
};

export default function AlertScreen() {
  const router = useRouter();
  const { alert, cancelAlert, dismissAlert } = useSafety();
  const { contacts } = useProfile();
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, []);

  // Hardware back must not dismiss a countdown silently.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => alert?.phase === 'countdown');
    return () => sub.remove();
  }, [alert?.phase]);

  useEffect(() => {
    if (!alert) router.back();
    else if (alert.phase === 'cancelled') {
      const t = setTimeout(() => {
        dismissAlert();
      }, 1200);
      return () => clearTimeout(t);
    }
  }, [alert, router, dismissAlert]);

  if (!alert) return null;

  const counting = alert.phase === 'countdown';
  const left = Math.max(0, Math.ceil((alert.endsAt - now) / 1000));
  const crash = alert.kind === 'crash';

  if (alert.phase === 'cancelled') {
    return (
      <SafeAreaView style={[s.screen, { backgroundColor: color.bg, justifyContent: 'center', alignItems: 'center' }]}>
        <View style={s.okIcon}>
          <Feather name="check" size={36} color={color.onVolt} />
        </View>
        <View style={{ gap: space.xs, alignItems: 'center' }}>
          <Txt variant="h1">Cancelled</Txt>
          <Txt variant="body" style={{ color: color.text2 }}>
            Nobody was messaged.
          </Txt>
        </View>
      </SafeAreaView>
    );
  }

  if (counting) {
    const total = crash ? 15 : 5;
    return (
      <View style={{ flex: 1, backgroundColor: color.danger }}>
        <Pulse />
        <SafeAreaView style={s.screen}>
          <View style={{ gap: space.sm }}>
            <View style={s.kind}>
              <Feather name={crash ? 'zap' : 'alert-octagon'} size={icon.sm} color={color.onDanger} />
              <Txt variant="caption" style={{ color: color.onDanger }}>
                {crash ? 'Crash detected' : 'SOS'}
              </Txt>
            </View>
            <Txt variant="h1" style={{ color: color.onDanger, maxWidth: 340 }}>
              {crash ? 'Are you OK?' : 'Alerting your contacts'}
            </Txt>
            <Txt variant="body" style={{ color: color.onDangerSoft, maxWidth: 340 }}>
              {crash
                ? 'Your helmet felt a hard fall. If you are fine, cancel now.'
                : 'They get your location when the timer reaches zero.'}
            </Txt>
          </View>

          <Countdown left={left} total={total} />

          <View style={{ gap: space.md }}>
            <Txt variant="small" style={{ color: color.onDangerSoft, textAlign: 'center' }}>
              {contacts.length
                ? `Messaging ${contacts.map((c) => c.name).join(', ')}`
                : 'No emergency contacts saved. Nobody can be messaged.'}
            </Txt>
            <Pressable
              onPress={cancelAlert}
              accessibilityRole="button"
              accessibilityLabel="I am OK, cancel"
              style={({ pressed }) => [s.cancel, pressed && { opacity: 0.85 }]}
            >
              <Text style={s.cancelText}>I’m OK, cancel</Text>
            </Pressable>
            <Txt variant="caption" style={{ color: color.onDangerSoft, textAlign: 'center' }}>
              Or press the cancel button on your helmet.
            </Txt>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  const reached = Object.values(alert.deliveries).some((d) => d === 'sent' || d === 'opened');
  const title =
    alert.phase === 'sending'
      ? 'Sending alert'
      : !reached
        ? 'No text was sent'
        : alert.kind === 'overspeed'
          ? 'Speeding alert sent'
          : 'Your contacts were texted';

  const sending = alert.phase === 'sending';
  return (
    <SafeAreaView style={[s.screen, { backgroundColor: color.bg }]}>
      <View style={{ gap: space.md }}>
        <View style={[s.resultIcon, alert.kind === 'overspeed' && { backgroundColor: color.warn }]}>
          {sending ? <Mark size={30} shell={color.onDanger} visor={color.plateInk} cut={color.danger} /> : <Feather name="send" size={26} color={alert.kind === 'overspeed' ? color.onWarn : color.onDanger} />}
        </View>
        <Txt variant="h1">{title}</Txt>
        {!CAN_AUTO_SMS ? (
          <Txt variant="small">
            Expo Go can’t send texts by itself, so Messages opened with everything filled in. The installed app sends them
            straight away.
          </Txt>
        ) : null}
        {alert.note ? <Txt variant="body" style={{ color: color.warn }}>{alert.note}</Txt> : null}
      </View>

      <View style={s.list}>
        {Object.entries(alert.deliveries).map(([phone, d], i) => {
          const who = contacts.find((c) => c.phone === phone)?.name ?? phone;
          const ok = d === 'sent' || d === 'opened';
          const tint = ok ? color.volt : d === 'failed' ? color.danger : color.text3;
          return (
            <View key={phone} style={[s.row, i > 0 && s.rowBorder]}>
              <View style={[s.state, { borderColor: tint }]}>
                <Feather name={ok ? 'check' : d === 'failed' ? 'x' : 'clock'} size={14} color={tint} />
              </View>
              <Txt variant="label" style={{ flex: 1 }}>
                {who}
              </Txt>
              <Txt variant="small" style={{ color: tint }}>
                {deliveryText[d]}
              </Txt>
            </View>
          );
        })}
        {alert.calling ? (
          <View style={[s.row, s.rowBorder]}>
            <View style={[s.state, { borderColor: color.volt, backgroundColor: color.volt }]}>
              <Feather name="phone-call" size={13} color={color.onVolt} />
            </View>
            <Txt variant="label" style={{ flex: 1 }}>
              Calling {alert.calling}
            </Txt>
          </View>
        ) : null}
      </View>

      <Button label="Close" variant="secondary" large onPress={dismissAlert} disabled={sending} />
    </SafeAreaView>
  );
}

/** Seconds left inside a ring that empties as time runs out. */
function Countdown({ left, total }: { left: number; total: number }) {
  const sz = 240;
  const sw = 10;
  const r = sz / 2 - sw;
  const c = 2 * Math.PI * r;
  const frac = Math.max(0, Math.min(1, left / total));
  return (
    <View style={{ alignSelf: 'center', width: sz, height: sz, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={sz} height={sz} style={StyleSheet.absoluteFill}>
        <Circle cx={sz / 2} cy={sz / 2} r={r} stroke="rgba(255,255,255,0.22)" strokeWidth={sw} fill="none" />
        <Circle
          cx={sz / 2}
          cy={sz / 2}
          r={r}
          stroke={color.onDanger}
          strokeWidth={sw}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={c * (1 - frac)}
          transform={`rotate(-90 ${sz / 2} ${sz / 2})`}
        />
      </Svg>
      <Text
        style={[s.count, tabular]}
        maxFontSizeMultiplier={1}
        accessibilityLiveRegion="assertive"
        accessibilityLabel={`Sending in ${left} seconds`}
      >
        {left}
      </Text>
    </View>
  );
}

/** The red field breathes once a second while counting down. */
function Pulse() {
  const reduce = useReducedMotion();
  const o = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    o.value = withRepeat(withSequence(withTiming(1, { duration: 500 }), withTiming(0, { duration: 500 })), -1);
  }, [reduce, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value * 0.55 }));
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color.dangerDeep }, style]} />;
}

const s = StyleSheet.create({
  screen: { flex: 1, padding: space.xl, justifyContent: 'space-between', gap: space.xl },
  kind: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(0,0,0,0.22)',
  },
  count: {
    fontFamily: font.numeral,
    fontSize: 112,
    lineHeight: 120,
    color: color.onDanger,
    includeFontPadding: false,
    letterSpacing: -4,
  },
  cancel: {
    minHeight: 72,
    borderRadius: radius.pill,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { fontFamily: font.headBold, fontSize: size.title, color: color.danger },
  okIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: color.volt, alignItems: 'center', justifyContent: 'center' },
  resultIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: color.danger, alignItems: 'center', justifyContent: 'center' },
  list: {
    backgroundColor: color.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
    paddingHorizontal: space.lg,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56 },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line },
  state: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
