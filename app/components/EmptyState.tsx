import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { color, space } from '@/theme/tokens';
import { Button } from './Button';
import { Txt } from './Txt';

type Art = 'contacts' | 'map' | 'voice' | 'helmet';

/** Illustration, one-line title, one sentence, and at most one action. */
export function EmptyState({
  art,
  title,
  body,
  action,
  onAction,
  compact,
}: {
  art: Art;
  title: string;
  body: string;
  action?: string;
  onAction?: () => void;
  compact?: boolean;
}) {
  return (
    <Animated.View entering={FadeIn.duration(320)} style={[s.wrap, compact && s.compact]}>
      <Illustration art={art} size={compact ? 88 : 120} />
      <View style={s.text}>
        <Txt variant="title" style={s.center}>
          {title}
        </Txt>
        <Txt variant="small" style={[s.center, { maxWidth: 300 }]}>
          {body}
        </Txt>
      </View>
      {action && onAction ? <Button label={action} onPress={onAction} variant="secondary" icon="plus" /> : null}
    </Animated.View>
  );
}

// Line drawings on a soft disc. Stroke and fill come from tokens so they sit in the theme.
export function Illustration({ art, size = 120 }: { art: Art; size?: number }) {
  const stroke = color.text3;
  const sw = 3;
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Circle cx={60} cy={60} r={56} fill={color.surface} />
      <Circle cx={60} cy={60} r={56} fill="none" stroke={color.line} strokeWidth={1.5} />
      {art === 'contacts' ? (
        <>
          <Circle cx={47} cy={50} r={11} fill="none" stroke={stroke} strokeWidth={sw} />
          <Path d="M27 84c2-12 10-18 20-18s18 6 20 18" fill="none" stroke={stroke} strokeWidth={sw} strokeLinecap="round" />
          <Circle cx={76} cy={54} r={9} fill={color.voltDim} stroke={color.volt} strokeWidth={sw} />
          <Path d="M64 84c1.5-9 6.5-14 12-14s10.5 5 12 14" fill="none" stroke={color.volt} strokeWidth={sw} strokeLinecap="round" />
          <Path d="M84 30a14 14 0 0 1 8 8M86 23a22 22 0 0 1 13 13" stroke={color.volt} strokeWidth={sw} strokeLinecap="round" fill="none" />
        </>
      ) : null}
      {art === 'map' ? (
        <>
          <Path d="M30 92 L50 30 M90 92 L70 30" stroke={stroke} strokeWidth={sw} strokeLinecap="round" />
          <Path d="M60 88v-8M60 70v-8M60 52v-6M60 40v-4" stroke={stroke} strokeWidth={sw} strokeLinecap="round" />
          <Path
            d="M60 24c-8 0-14 6-14 14 0 10 14 24 14 24s14-14 14-24c0-8-6-14-14-14z"
            fill={color.voltDim}
            stroke={color.volt}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          <Circle cx={60} cy={38} r={4.5} fill={color.volt} />
        </>
      ) : null}
      {art === 'voice' ? (
        <>
          {[20, 34, 52, 34, 20].map((h, i) => (
            <Rect
              key={i}
              x={34 + i * 11}
              y={60 - h / 2}
              width={6}
              height={h}
              rx={3}
              fill={i === 2 ? color.volt : stroke}
            />
          ))}
        </>
      ) : null}
      {art === 'helmet' ? (
        <>
          <Path
            d="M30 78c-1.5-17 8-33 27-33.5 15.5-.4 25 9.5 26 22v6c0 5-3.5 8.5-8.5 8.5H35c-3 0-5-1.5-5-3z"
            fill="none"
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          <Path d="M54 60h28" stroke={color.volt} strokeWidth={8} strokeLinecap="round" />
          <Path d="M88 34a10 10 0 0 1 0 14M94 28a18 18 0 0 1 0 26" stroke={color.volt} strokeWidth={sw} strokeLinecap="round" fill="none" />
        </>
      ) : null}
    </Svg>
  );
}

const s = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.lg, paddingVertical: space.xxl, paddingHorizontal: space.lg },
  compact: { paddingVertical: space.xl, gap: space.md },
  text: { alignItems: 'center', gap: space.xs },
  center: { textAlign: 'center' },
});
