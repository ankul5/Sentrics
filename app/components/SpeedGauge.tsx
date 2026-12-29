import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Line } from 'react-native-svg';
import { color, font, size as fs, tabular } from '@/theme/tokens';
import { Txt } from './Txt';

const ACircle = Animated.createAnimatedComponent(Circle);

// A 240° dial, open at the bottom, like a motorcycle speedometer.
const SWEEP = 240;
const START = 150; // degrees, measured clockwise from 3 o'clock

type Props = { kmh: number; limit: number; riding: boolean; size: number };

export function SpeedGauge({ kmh, limit, riding, size }: Props) {
  const reduce = useReducedMotion();
  const max = Math.max(120, Math.ceil((limit * 1.6) / 20) * 20);
  const stroke = Math.round(size * 0.045);
  const r = size / 2 - stroke - 6;
  const c = 2 * Math.PI * r;
  const arc = (SWEEP / 360) * c;
  const over = riding && kmh > limit;

  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(riding ? Math.min(kmh / max, 1) : 0, {
      duration: reduce ? 0 : 520,
      easing: Easing.out(Easing.cubic),
    });
  }, [kmh, max, riding, reduce, p]);

  const progressProps = useAnimatedProps(() => ({ strokeDashoffset: arc * (1 - p.value) }));

  const cx = size / 2;
  const angle = (v: number) => ((START + (v / max) * SWEEP) * Math.PI) / 180;
  const ticks = [];
  for (let v = 0; v <= max; v += 10) {
    const major = v % 20 === 0;
    const a = angle(v);
    const r1 = r - stroke - (major ? 12 : 7);
    const r2 = r - stroke - 3;
    ticks.push(
      <Line
        key={v}
        x1={cx + r1 * Math.cos(a)}
        y1={cx + r1 * Math.sin(a)}
        x2={cx + r2 * Math.cos(a)}
        y2={cx + r2 * Math.sin(a)}
        stroke={major ? color.text3 : color.lineStrong}
        strokeWidth={major ? 2 : 1.5}
        strokeLinecap="round"
      />,
    );
  }
  const la = angle(Math.min(limit, max));
  const shown = riding ? Math.round(kmh) : 0;

  return (
    <View
      style={{ width: size, height: size * 0.86, alignSelf: 'center' }}
      accessible
      accessibilityRole="text"
      accessibilityLabel={
        riding ? `${shown} kilometres per hour. Limit ${limit}.${over ? ' Over the limit.' : ''}` : `Not riding. Limit ${limit}.`
      }
    >
      <Svg width={size} height={size}>
        <Circle
          cx={cx}
          cy={cx}
          r={r}
          fill="none"
          stroke={color.raised}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${arc} ${c}`}
          transform={`rotate(${START} ${cx} ${cx})`}
        />
        <ACircle
          cx={cx}
          cy={cx}
          r={r}
          fill="none"
          stroke={over ? color.danger : color.volt}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${arc} ${c}`}
          animatedProps={progressProps}
          transform={`rotate(${START} ${cx} ${cx})`}
        />
        {ticks}
        {/* Limit marker: a notch across the track. */}
        <Line
          x1={cx + (r - stroke / 2 - 6) * Math.cos(la)}
          y1={cx + (r - stroke / 2 - 6) * Math.sin(la)}
          x2={cx + (r + stroke / 2 + 6) * Math.cos(la)}
          y2={cx + (r + stroke / 2 + 6) * Math.sin(la)}
          stroke={color.text}
          strokeWidth={3}
          strokeLinecap="round"
        />
      </Svg>

      <View style={[StyleSheet.absoluteFill, s.center, { height: size }]} pointerEvents="none">
        <Text
          maxFontSizeMultiplier={1}
          style={[
            s.numeral,
            tabular,
            { fontSize: size * 0.3, lineHeight: size * 0.32 },
            over && { color: color.danger },
            !riding && { color: color.text3 },
          ]}
        >
          {shown}
        </Text>
        <Txt variant="caption" style={[s.unit, over && { color: color.danger }]}>
          km/h
        </Txt>
        <View style={[s.limit, over && { backgroundColor: color.dangerDim }]}>
          <Txt variant="caption" style={[{ color: over ? color.danger : color.text2 }, tabular]}>
            {over ? `Over ${limit}` : `Limit ${limit}`}
          </Txt>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  numeral: { fontFamily: font.numeral, color: color.text, includeFontPadding: false, letterSpacing: -2 },
  unit: { fontSize: fs.small, marginTop: -2, letterSpacing: 0.4 },
  limit: {
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: color.raised,
  },
});
