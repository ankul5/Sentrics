import { Feather } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useGuide } from '@/data/GuideProvider';
import { rounded, type Turn } from '@/lib/guide';
import { color, font, motion, radius, size, space, tabular, touch } from '@/theme/tokens';
import { Txt } from './Txt';

const ARROW: Record<Turn, keyof typeof Feather.glyphMap> = {
  left: 'corner-up-left',
  right: 'corner-up-right',
  straight: 'arrow-up',
  uturn: 'rotate-ccw',
  roundabout: 'refresh-cw',
};

const far = (metres: number) => {
  const { value, unit } = rounded(metres);
  return `${value} ${unit}`;
};
const minutes = (s: number) => {
  const min = Math.max(1, Math.round(s / 60));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
};

/** The next turn, while Sentrics is giving directions. Nothing at other times. */
export function TurnCard() {
  const { view, stop } = useGuide();
  if (!view) return null;
  const { next, state } = view;
  const big = state === 'gps' ? 'Finding GPS…' : state === 'lost' ? 'Off the route' : far(next ? next.metres : view.left);
  const what = state === 'lost' ? 'Looking for a new way' : next ? next.text : `Straight on to ${view.place}`;

  return (
    <Animated.View entering={FadeInUp.duration(motion.slow)} exiting={FadeOutUp.duration(motion.fast)} style={s.card}>
      <View style={s.arrow}>
        <Feather name={state !== 'on' ? 'navigation' : next ? ARROW[next.turn] : 'map-pin'} size={28} color={color.onVolt} />
      </View>
      <View style={{ flex: 1 }} accessible accessibilityLabel={`${big}. ${what}. ${far(view.left)} to ${view.place}`}>
        <Txt style={[s.big, tabular]}>{big}</Txt>
        <Txt variant="label" numberOfLines={2}>
          {what}
        </Txt>
        <Txt variant="caption" numberOfLines={1} style={tabular}>
          {view.place} · {far(view.left)} · {minutes(view.secondsLeft)}
        </Txt>
      </View>
      <Pressable
        onPress={stop}
        accessibilityRole="button"
        accessibilityLabel="Stop directions"
        style={({ pressed }) => [s.stop, pressed && { backgroundColor: color.pressed }]}
      >
        <Feather name="x" size={20} color={color.text2} />
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: color.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
  },
  arrow: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
    backgroundColor: color.volt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  big: { fontFamily: font.numeral, fontSize: size.title, color: color.text },
  stop: { width: touch.min, height: touch.min, borderRadius: touch.min / 2, alignItems: 'center', justifyContent: 'center' },
});
