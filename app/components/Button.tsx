import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { color, font, icon as iconSize, motion, radius, size, touch } from '@/theme/tokens';

type Variant = 'primary' | 'secondary' | 'ghost';

type Props = {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  icon?: keyof typeof Feather.glyphMap;
  busy?: boolean;
  disabled?: boolean;
  large?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
};

const look: Record<Variant, { bg: string; fg: string; border: string }> = {
  primary: { bg: color.volt, fg: color.onVolt, border: color.volt },
  secondary: { bg: color.raised, fg: color.text, border: color.lineStrong },
  ghost: { bg: 'transparent', fg: color.text, border: 'transparent' },
};

const APressable = Animated.createAnimatedComponent(Pressable);

/** Press feedback is a slight scale-down plus dimming: it never moves the layout. */
export function Button({ label, onPress, variant = 'primary', icon, busy, disabled, large, style, accessibilityHint }: Props) {
  const l = look[variant];
  const off = !!(disabled || busy);
  const pressed = useSharedValue(0);
  const anim = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - pressed.value * 0.025 }],
    opacity: off ? 0.45 : 1 - pressed.value * 0.12,
  }));

  return (
    <APressable
      onPress={() => {
        void Haptics.selectionAsync();
        onPress?.();
      }}
      onPressIn={() => (pressed.value = withTiming(1, { duration: motion.fast }))}
      onPressOut={() => (pressed.value = withTiming(0, { duration: motion.base }))}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: off, busy: !!busy }}
      style={[
        s.base,
        { minHeight: large ? touch.primary : touch.min, backgroundColor: l.bg, borderColor: l.border },
        anim,
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={l.fg} />
      ) : (
        <View style={s.row}>
          {icon ? <Feather name={icon} size={iconSize.md} color={l.fg} /> : null}
          <Text maxFontSizeMultiplier={1.4} style={[s.label, large && s.labelLarge, { color: l.fg }]}>
            {label}
          </Text>
        </View>
      )}
    </APressable>
  );
}

const s = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { fontFamily: font.bodySemi, fontSize: size.body },
  labelLarge: { fontSize: size.lead },
});
